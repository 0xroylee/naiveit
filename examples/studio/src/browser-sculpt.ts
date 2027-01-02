import wasmUrl from 'sculta-3d/sculta.wasm?url'
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createCarver } from './carve'
import type { SculptNode } from './sculpt'
import { isStyle, type Style, styles } from './styles'

type Surface = NonNullable<SculptNode['mesh']>
const { cos, sin, PI } = Math

// The editor normally coalesces rapid cap changes. Queue the source files
// instead so all parts of the assembly reach the same WebAssembly worker.
export function sourceParts(extra: Record<string, string> = {}) {
  const sources = import.meta.glob<string>('../art/*.sculta', {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  const carver = createCarver(
    () => new Worker(new URL('./carve-worker.ts', import.meta.url), { type: 'module' }),
    new URL(wasmUrl, document.baseURI).href,
  )
  const loader = new GLTFLoader()
  // Each cast member needs its own mutable joints, paint and cloth. Only
  // the compiled bytes are shared, never a parsed scene.
  const compiled = new Map<string, Promise<Uint8Array>>()
  let queue = Promise.resolve()
  function load(id: string) {
    let job = compiled.get(id)
    if (!job) {
      const path = '../art/' + id + '.sculta'
      job = queue.then(() => carver.carve(extra[path] ?? sources[path]))
      compiled.set(id, job)
      queue = job.then(
        () => undefined,
        () => undefined,
      )
    }
    return job.then((bytes) => loader.parseAsync(bytes.slice().buffer, ''))
  }
  return { load, dispose: carver.dispose }
}

export function surface(mesh: Mesh) {
  const { geometry } = mesh
  const material = mesh.material as MeshStandardMaterial
  if (!material.isMeshStandardMaterial) throw Error('Unsupported material on ' + mesh.name)
  const points = geometry.getAttribute('position')
  const paint = material.vertexColors && geometry.getAttribute('color')
  const { r, g, b } = material.color
  const positions: number[] = []
  const colors: number[] = []
  for (let i = 0; i < points.count; i++) {
    positions.push(points.getX(i), points.getY(i), points.getZ(i))
    if (paint) colors.push(r * paint.getX(i), g * paint.getY(i), b * paint.getZ(i))
    else colors.push(r, g, b)
  }
  const indices = geometry.index
    ? Array.from(geometry.index.array)
    : Array.from({ length: points.count }, (_, i) => i)
  return { positions, indices, colors, material: material.name, roughness: material.roughness }
}

// A repeating pigment and relief tile shared by the entire puppet. Bake both
// into the GLB so a game can use ordinary glTF materials without our shaders.
export function pigment(style: Style) {
  const size = 512
  const height = new Float32Array(size * size)
  let seed = 941
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  const fibres = Array.from({ length: size }, noise)
  // Scatter short fibres or sparse scuffs across the tile. Wrap each stroke,
  // including its edges, so neither pigment nor relief stops at the repeat.
  if (style === 'felt' || style === 'vintage-toy') {
    const felt = style === 'felt'
    for (let i = 0; i < (felt ? 85000 : 300); i++) {
      const x = size * (0.5 + noise())
      const y = size * (0.5 + noise())
      const angle = 2 * PI * noise()
      const length = Math.round((felt ? 9 : 10) + 10 * noise())
      const value = felt ? noise() : -0.65 + noise() * 0.45
      for (let j = 0; j < length; j++) {
        const u = (size + Math.round(x + j * cos(angle))) % size
        const v = (size + Math.round(y + j * sin(angle))) % size
        height[u + v * size] += value * sin((PI * (j + 0.5)) / length)
      }
    }
  }
  function tile(pixel: (x: number, y: number) => number[]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        image.data.set(pixel(x, y), 4 * (x + y * size))
      }
    ctx.putImageData(image, 0, 0)
    const texture = new CanvasTexture(canvas)
    texture.wrapS = texture.wrapT = RepeatWrapping
    return texture
  }
  const map = tile((x, y) => {
    const u = (2 * PI * x) / size,
      v = (2 * PI * y) / size + 2
    const fleck = noise() + noise()
    let tone
    if (style === 'felt') {
      const nap = height[x + y * size] + 0.16 * fleck
      height[x + y * size] = 0.5 * nap
      tone = 237 + 62 * nap + 8 * sin(4 * u + cos(v)) * sin(6 * v)
    } else if (style === 'vintage-toy') {
      const scuff = height[x + y * size]
      height[x + y * size] = 0.6 * scuff + 0.035 * fleck
      tone = 250 + 125 * scuff + 12 * fleck + 4 * sin(2 * u - v)
    } else if (style === 'clay') {
      // A thumb impression fades out before the next one begins.
      const r = Math.hypot(1.25 * sin(u / 2), sin(v / 2))
      const whorl = cos(111 * r + 4 * sin(u + v) + 0.6 * sin(3 * v)) * Math.max(0, 1 - 1.5 * r)
      height[x + y * size] = 0.34 * whorl + 0.11 * fleck + 0.4 * sin(2 * u + cos(v)) * sin(3 * v)
      tone = 241 + 19 * whorl + 24 * fleck + 6 * sin(u + 2 * v)
    } else {
      const warp = u + 0.05 * sin(v + 2 * sin(u)) + 0.012 * sin(3 * v + 5 * u)
      const grain = 19 * warp + 0.7 * sin(6 * u + v)
      const pore = Math.max(0, cos(grain)) ** 8
      const fibre = fibres[Math.floor(size * (1 + warp / (2 * PI))) % size]
      height[x + y * size] = -0.15 * pore + 0.09 * fibre + 0.04 * fleck
      tone = 234 - 25 * pore + 33 * fibre + 29 * fleck + 6 * sin(grain * 2 + v)
    }
    return [tone, tone, tone, 255]
  })
  map.colorSpace = SRGBColorSpace
  const at = (x: number, y: number) => height[((x + size) % size) + size * ((y + size) % size)]
  const normalMap = tile((x, y) => [
    128 + 70 * (at(x - 1, y) - at(x + 1, y)),
    128 + 70 * (at(x, y + 1) - at(x, y - 1)),
    255,
    255,
  ])
  return { map, normalMap }
}

// Follow an inset ring on tailored lofts. Work in part coordinates so the
// thread moves with the sleeve, bag or tilted cap even when the rig turns.
function hem(name: string, points: Vector3[], felt: boolean) {
  const cap = name === 'crown'
  const trouserOrShoe = felt && /^(shin|shoe)[LR]$/.test(name)
  if (!cap && !trouserOrShoe && !/^(cuff[LR]|lid|coat|courierCoat)$/.test(name)) return
  const up = new Vector3(0, 1, 0)
  if (cap) up.applyAxisAngle(new Vector3(0, 0, 1), PI / 20)
  const level = (p: Vector3) => Math.round(p.dot(up) * 1e5)
  const levels = [...new Set(points.map(level))]
  levels.sort((a, b) => a - b)
  const ring = points.filter((p) => level(p) === levels[cap ? 2 : 1])
  if (ring.length >= 6) return { ring, up, felt }
}

function stitch(body: BufferGeometry, seam: ReturnType<typeof hem>) {
  if (!seam) return body
  const { ring, up, felt } = seam
  const radius = felt ? 0.002 : 0.00145
  const centre = ring.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(ring.length)
  const angle = (p: Vector3) => Math.atan2(p.z - centre.z, p.x - centre.x)
  ring.sort((a, b) => angle(a) - angle(b))
  const pieces = [body]
  const thread = new SphereGeometry(1, 7, 4)
  const paint = new Float32Array(thread.attributes.position.count * 3)
  for (let i = 0; i < paint.length; i += 3) paint.set([1, 0.76, 0.4], i)
  thread.setAttribute('color', new Float32BufferAttribute(paint, 3))
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length]
    const along = b.clone().sub(a)
    const count = Math.max(1, Math.round(along.length() / 0.014))
    const length = along.length() / count
    const direction = along
      .normalize()
      .addScaledVector(up, felt ? 0.48 + 0.09 * sin(i * 8) : 0.14 * sin(i * 8))
      .normalize()
    const lift = up.clone().cross(direction).normalize()
    for (let j = 0; j < count; j++) {
      const pos = a
        .clone()
        .lerp(b, (j + 0.5) / count)
        .addScaledVector(lift, felt ? 0.001 : 0.0014)
      const dash = thread.clone().scale(radius, length * (felt ? 0.45 : 0.32), radius)
      dash.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction))
      pieces.push(dash.translate(pos.x, pos.y, pos.z))
    }
  }
  return mergeGeometries(pieces)
}

// Measure how sharply each face turns away from the smooth surface.
// Ease the projecting corners inward and rub through the enamel there.
function rimWear(geometry: BufferGeometry, points: Vector3[], corners: number[]) {
  const wear = new Float32Array(points.length)
  const axis = new Vector3()
  const normal = new Vector3()
  for (let i = 0; i < corners.length; i += 3) {
    const a = points[corners[i]]
    axis
      .subVectors(points[corners[i + 1]], a)
      .cross(normal.subVectors(points[corners[i + 2]], a))
      .normalize()
    if (!axis.lengthSq()) continue
    for (let k = i; k < i + 3; k++) {
      const j = corners[k]
      normal.fromBufferAttribute(geometry.attributes.normal, j)
      wear[j] = Math.max(wear[j], Math.min(1, 9 * (0.99 - axis.dot(normal))))
    }
  }
  return wear
}

export function carve(name: string, guide: Surface, style: Style) {
  const clay = style === 'clay'
  const felt = style === 'felt'
  const toy = style === 'vintage-toy'
  // Weld split faces before sculpting. Preserve the mean brush colour where
  // neighbouring triangles supplied different shades at a shared corner.
  const points: Vector3[] = [],
    colors: Color[] = [],
    counts: number[] = []
  const ids = new Map<string, number>()
  const corners = guide.indices.map((i) => {
    const p = new Vector3().fromArray(guide.positions, 3 * i)
    const key = p
      .toArray()
      .map((n) => Math.round(n * 1e6))
      .join(',')
    let id = ids.get(key)
    if (id === undefined) {
      id = points.push(p) - 1
      ids.set(key, id)
      colors.push(new Color(0))
      counts.push(0)
    }
    colors[id].add(new Color().fromArray(guide.colors, 3 * i))
    counts[id]++
    return id
  })
  colors.forEach((c, i) => c.multiplyScalar(1 / counts[i]))
  const seam = toy ? undefined : hem(name, points, felt)
  const geometry = new BufferGeometry()
  const positions = () =>
    new Float32BufferAttribute(
      points.flatMap((p) => p.toArray()),
      3,
    )
  geometry.setAttribute('position', positions())
  geometry.setIndex(corners)
  geometry.computeBoundingBox()
  geometry.computeVertexNormals()
  const span = geometry.boundingBox!.getSize(new Vector3())
  const detail = /^(iris|white|pupil|glint|arch|mouth|lip|tread|sole|toe)/.test(name)
  const depth = Math.min(span.x, span.y, span.z)
  if (!detail && depth > 0.025) {
    // One shared midpoint per edge, gently curved toward the endpoint
    // tangent planes. Limit the offset to keep thin joins seated.
    if (Math.max(span.x, span.y, span.z) > 0.1) {
      const edges = new Map<number, number>()
      const n = points.length
      const normal = points.map((_, i) => new Vector3().fromBufferAttribute(geometry.attributes.normal, i))
      function midpoint(a: number, b: number) {
        const key = Math.min(a, b) * n + Math.max(a, b)
        const known = edges.get(key)
        if (known !== undefined) return known
        const p = points[a].clone().lerp(points[b], 0.5)
        const correction = new Vector3()
        for (const i of [a, b]) correction.addScaledVector(normal[i], normal[i].dot(points[i].clone().sub(p)))
        p.add(correction.multiplyScalar(style === 'carved-wood' ? 0.19 : 0.32).clampLength(0, 0.002))
        const id = points.push(p) - 1
        colors.push(colors[a].clone().lerp(colors[b], 0.5))
        edges.set(key, id)
        return id
      }
      const faces = corners.splice(0)
      for (let i = 0; i < faces.length; i += 3) {
        const [a, b, c] = faces.slice(i, i + 3)
        const ab = midpoint(a, b),
          bc = midpoint(b, c),
          ca = midpoint(c, a)
        corners.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
      }
      geometry.setIndex(corners)
      geometry.setAttribute('position', positions())
      geometry.computeVertexNormals()
    }
    const wear = toy ? rimWear(geometry, points, corners) : undefined
    const primer = new Color(0.85, 0.52, 0.23)
    points.forEach((p, i) => {
      const { x, y, z } = p
      const press = sin(59 * x + 31 * z) * sin(48 * y - 22 * x) + 0.34 * sin(103 * z + 89 * y)
      const cut = sin(119 * x - 57 * z) * cos(86 * y + 29 * z)
      const norm = new Vector3().fromBufferAttribute(geometry.attributes.normal, i)
      if (wear) {
        p.addScaledVector(norm, -0.0016 * wear[i])
        colors[i].multiplyScalar(1.04 + 0.05 * press).lerp(primer, wear[i] * (0.34 + 0.34 * cut))
      } else if (felt) {
        p.addScaledVector(norm, 0.00085 + 0.00055 * cut)
        colors[i].multiplyScalar(1.18 + 0.15 * press).addScalar(0.019)
      } else {
        p.addScaledVector(norm, clay ? 0.00185 * press : 0.00088 * cut)
        colors[i].multiplyScalar(1 + 0.115 * press + 0.055 * cut)
      }
    })
    geometry.setAttribute('position', positions())
    geometry.computeVertexNormals()
  }

  // Split only the texture seams, keeping the carved normals continuous.
  const normals = geometry.attributes.normal
  const xyz: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    axes: number[] = [],
    faces: number[] = []
  const seams = new Map<number, number>()
  const angle = 0.29 * sin([...name].reduce((sum, c) => sum + c.charCodeAt(0), 0))
  const tint =
    toy || felt ? new Color(1, 1, 1) : clay ? new Color(1.08, 1.03, 1.02) : new Color(1.21, 1.15, 1.09)
  const repeat = felt && !detail ? 0.26 : 0.16
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = corners.slice(i, i + 3).map((j) => points[j])
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const axis = Math.abs(normal.y) > 0.75 ? 1 : Math.abs(normal.x) > Math.abs(normal.z) ? 0 : 2
    for (const j of corners.slice(i, i + 3)) {
      const key = j * 3 + axis
      let id = seams.get(key)
      if (id === undefined) {
        id = xyz.length / 3
        seams.set(key, id)
        const p = points[j]
        xyz.push(p.x, p.y, p.z)
        const color = colors[j].clone().multiply(tint)
        rgb.push(Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b))
        axes.push(normals.getX(j), normals.getY(j), normals.getZ(j))
        const s = axis === 0 ? p.z : p.x,
          t = axis === 1 ? p.z : p.y
        uv.push((s * cos(angle) - t * sin(angle)) / repeat, (s * sin(angle) + t * cos(angle)) / repeat)
      }
      faces.push(id)
    }
  }
  geometry.setIndex(faces)
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(axes, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return stitch(geometry, seam)
}

export async function browserSculpt(nodes: SculptNode[], style: string) {
  if (!isStyle(style)) throw Error('Choose a sculpting style from ' + styles.join(', '))
  // Leave room for the saved paint finish to change even the roughest felt.
  const roughness = { 'carved-wood': 0.82, clay: 0.67, felt: 0.945, 'vintage-toy': 0.31 }
  const textures = pigment(style)
  const materials = new Map<string, MeshStandardMaterial>()
  const objects: Object3D[] = []
  for (const { mesh, name, matrix, parent } of nodes) {
    let object: Object3D
    if (mesh) {
      const key = mesh.material + ':' + mesh.roughness
      let material = materials.get(key)
      if (!material) {
        material = new MeshStandardMaterial({
          ...textures,
          vertexColors: true,
          roughness: Math.min(1, roughness[style] + 0.35 * (mesh.roughness - 0.85)),
        })
        material.name = mesh.material
        materials.set(key, material)
      }
      object = new Mesh(carve(name, mesh, style), material)
    } else object = new Group()
    object.name = name
    object.matrix.fromArray(matrix).decompose(object.position, object.quaternion, object.scale)
    if (parent >= 0) objects[parent].add(object)
    objects.push(object)
  }
  const bytes = await new GLTFExporter().parseAsync(objects[0], { binary: true, trs: true })
  if (!(bytes instanceof ArrayBuffer)) throw Error('Expected a binary puppet')
  return bytes
}
