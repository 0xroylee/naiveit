import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  type Scene,
  Sphere,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Models } from './bus'
import { type Road, spacing, stride } from './road'

function hills(scene: Scene) {
  const peaks: BufferGeometry[] = []
  function peak(x: number, z: number, bottom: number, r: number, h: number, color: number) {
    const shape = new ConeGeometry(r, h, 7).toNonIndexed()
    shape.translate(x, bottom + h / 2, z)
    shape.computeVertexNormals()
    const paint = new Color(color)
    const rgb = new Float32Array(shape.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) paint.toArray(rgb, i)
    shape.setAttribute('color', new BufferAttribute(rgb, 3))
    peaks.push(shape)
  }
  for (let i = -9; i <= 9; i++) {
    const height = 28 + 11 * Math.sin(i * 4.3)
    peak(i * 19, -131, -12, 31, height, 0xcdbdf5)
    peak(i * 19, -131, -12 + height * 0.76, 7.7, height * 0.24 + 0.2, 0xfff1cf)
    peak(i * 15 + 5, -108, -12, 23, 21 + 9 * Math.cos(i * 5), 0x2f8f5b)
  }
  scene.add(new Mesh(mergeGeometries(peaks), new MeshLambertMaterial({ vertexColors: true })))
  for (const shape of peaks) shape.dispose()
}

// One continuous ribbon. The verge and edge stripes share vertices in Z,
// so the paint stays attached even on the tightest bend.
function surface(scene: Scene) {
  const colors: number[] = []
  const indices: number[] = []
  const samples = 121
  const offsets: number[] = []
  function strip(from: number, to: number, y: number, hex: number) {
    const paint = new Color(hex)
    const start = offsets.length
    for (let i = 0; i < samples; i++) {
      const j = offsets.length
      if (j !== start) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
      offsets.push(from, to)
      colors.push(...paint.toArray(), ...paint.toArray())
    }
    return y
  }
  const heights = [strip(-160, 160, -0.12, 0x7ccb62), strip(-6, 6, 0, 0x1e2b4f)]
  for (const sign of [-1, 1]) {
    const x = sign * 5.65
    heights.push(strip(x - 0.09, x + 0.09, 0.018, 0xfff1cf))
  }
  const shape = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(offsets.length * 3), 3)
  shape.setAttribute('position', positions)
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  shape.setIndex(indices)
  const mesh = new Mesh(shape, new MeshLambertMaterial({ vertexColors: true }))
  mesh.frustumCulled = false
  scene.add(mesh)
  const flat = new Float32Array(offsets.length * 3)
  for (let j = 0; j < offsets.length; j++) flat[3 * j + 1] = 1
  shape.setAttribute('normal', new BufferAttribute(flat, 3))
  return (road: Road) => {
    for (let i = 0; i < samples; i++) {
      const s = i - 10
      const x = road.center(s)
      for (let band = 0; band < heights.length; band++) {
        const j = 2 * (band * samples + i)
        positions.setXYZ(j, x + offsets[j], heights[band], -s)
        positions.setXYZ(j + 1, x + offsets[j + 1], heights[band], -s)
      }
    }
    positions.needsUpdate = true
  }
}

export function scenery(scene: Scene, camera: PerspectiveCamera, models: Models) {
  hills(scene)
  const updateSurface = surface(scene)
  const dash = new Mesh(
    new PlaneGeometry(0.106, 2).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ color: 0x8fd0ee }),
  )
  // On phones most of the verges lie beyond the frame. Three culls a row
  // as a whole, so pack only its visible carvings into the instance buffer.
  const frustum = new Frustum()
  const projection = new Matrix4()
  const bounds = new Sphere()
  const pose = new Object3D()
  function row(model: Object3D, count: number, offset: number, side: number, y: number, phase = 0) {
    // A baked replacement can have several primitives and nested transforms.
    // Cull the complete carving once, then place all its parts in the same slot.
    model.updateMatrixWorld()
    const parts: { instances: InstancedMesh; local?: Matrix4 }[] = []
    const matrix = new Matrix4()
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const instances = new InstancedMesh(part.geometry, part.material, count)
      instances.frustumCulled = false
      instances.name = model.name || 'lane paint'
      scene.add(instances)
      parts.push({ instances, local: part === model ? undefined : part.matrixWorld })
    })
    const sphere = new Sphere()
    if (model instanceof Mesh) {
      model.geometry.computeBoundingSphere()
      sphere.copy(model.geometry.boundingSphere!)
    } else {
      new Box3().setFromObject(model).getBoundingSphere(sphere)
    }
    return (road: Road) => {
      let visible = 0
      for (let i = 0; i < count; i++) {
        const travel = i * (96 / count) + phase - road.beat * stride
        const s = ((((travel + 10) % 96) + 96) % 96) - 10
        const { x, z, heading } = road.at(s, side * offset)
        pose.position.set(x, y, z)
        pose.rotation.y = heading
        if (model === models.stall) pose.rotation.y -= side * 0.93
        const size = model === models.tree || model === models.rock ? 1 + 0.21 * Math.sin(i * 17) : 1
        pose.scale.setScalar(size)
        pose.updateMatrix()
        bounds.copy(sphere).applyMatrix4(pose.matrix)
        if (!frustum.intersectsSphere(bounds)) continue
        for (const { instances, local } of parts) {
          instances.setMatrixAt(visible, local ? matrix.multiplyMatrices(pose.matrix, local) : pose.matrix)
        }
        visible++
      }
      for (const { instances } of parts) {
        instances.count = visible
        instances.instanceMatrix.needsUpdate = true
      }
    }
  }
  const rows = [-1, 1].flatMap((side) => [
    row(dash, 24, spacing / 2, side, 0.021),
    row(models.post, 12, 6.35, side, 0.02),
    row(models.kerb, 40, 6.15, side, -0.045),
    row(models.tree, 6, 10.1, side, -0.1, 5 * side),
    row(models.tree, 9, 18.5, side, -0.1, 3 * side),
    row(models.rock, 6, 8.7, side, -0.1, side),
    row(models.stall, 2, 9.3, side, -0.1, side < 0 ? 20 : 12),
  ])
  return (road: Road) => {
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    updateSurface(road)
    for (const update of rows) update(road)
  }
}
