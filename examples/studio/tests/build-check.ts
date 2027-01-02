import { expect, spyOn, test } from 'bun:test'
import { Box3, Mesh, Matrix4, type Object3D, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindBuild, coatOutline, type BuildSizes } from '../src/build'
import { loadBiped, type Action } from '../src/character'
import recipe from '../src/recipe.json'

const sizes = { armScale: 1, legScale: 1, headScale: 1, shoulderScale: 1 }
const loader = new GLTFLoader()
async function glb(name: string) {
  const file = new URL('../public/models/' + name + '.glb', import.meta.url)
  return loader.parseAsync(await Bun.file(file).arrayBuffer(), '')
}
async function studio() {
  const load = spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation((url) =>
    glb(String(url).split('/').pop()!.replace('.glb', '')),
  )
  try {
    return await loadBiped({ propActions: true })
  } finally {
    load.mockRestore()
  }
}

test('zero and disposal restore every original transform and shared geometry', async () => {
  const actor = await studio()
  const model = actor.model
  const coat = model.getObjectByName('courierCoat') as Mesh
  const binding = bindBuild(model)
  const checks: (() => void)[] = []
  model.traverse((node) => {
    const geometry = node instanceof Mesh ? node.geometry : null
    const position = node.position.clone(),
      quaternion = node.quaternion.clone(),
      scale = node.scale.clone()
    checks.push(() => {
      if (node instanceof Mesh) expect(node.geometry).toBe(geometry)
      expect(
        node.position.equals(position) && node.quaternion.equals(quaternion) && node.scale.equals(scale),
      ).toBe(true)
    })
  })
  const values = binding.apply(1, sizes)
  expect(binding.apply(1, { ...sizes })).toBe(values)
  const dispose = spyOn(coat.geometry, 'dispose')
  binding.apply(0, sizes)
  for (const check of checks) check()
  binding.apply(1, sizes)
  binding.dispose()
  expect(dispose).toHaveBeenCalledTimes(1)
  for (const check of checks) check()
  actor.dispose()
})

test('changing build and back does not accumulate vertex edits', async () => {
  const { scene } = await glb('courier')
  const binding = bindBuild(scene)
  binding.apply(1, sizes)
  const positions = new Map<Mesh, Float32Array>()
  scene.traverse((mesh) => {
    if (mesh instanceof Mesh) positions.set(mesh, Float32Array.from(mesh.geometry.attributes.position.array))
  })
  binding.apply(0.5, sizes)
  binding.apply(1, sizes)
  for (const [mesh, points] of positions) expect(mesh.geometry.attributes.position.array).toEqual(points)
  binding.dispose()
})

test('the courier coat matches the sculpt rings and keeps its free wrist reach', async () => {
  const { scene } = await glb('courier')
  const outline = coatOutline(scene.getObjectByName('coat') as Mesh)
  const rings = [
    [0.554, 0.132, 0.089, 0.089],
    [0.565, 0.134, 0.091, 0.091],
    [0.601, 0.132, 0.085, 0.087],
    [0.7, 0.121, 0.07, 0.082],
    [0.796, 0.126, 0.077, 0.081],
    [0.91, 0.149, 0.088, 0.09],
    [0.964, 0.164, 0.084, 0.09],
    [0.985, 0.164, 0.081, 0.087],
    [1.005, 0.145, 0.067, 0.073],
    [1.029, 0.067, 0.055, 0.057],
    [1.043, 0.057, 0.054, 0.054],
  ]

  for (const [h, x, front, back] of rings) {
    expect(Math.abs(outline.width(h) - x)).toBeLessThan(0.001)
    expect(Math.abs(outline.front(h) - front)).toBeLessThan(0.001)
    expect(Math.abs(outline.back(h) - back)).toBeLessThan(0.001)
  }
  const binding = bindBuild(scene)
  expect(binding.apply(0, sizes).splay).toBe(0.115)
  for (const corner of corners) expect(binding.apply(0, corner).splay).toBe(0.115)
  for (const [build, splay] of [
    [0.25, 0.115],
    [0.5, 0.1337],
    [0.75, 0.2049],
    [1, 0.2787],
  ])
    expect(Math.abs(binding.apply(build, sizes).splay - splay)).toBeLessThan(0.01)
  const { trickSpread, trickExtra, trickLift } = binding.apply(1, sizes)
  for (const [value, target] of [
    [trickSpread, 0.0267],
    [trickExtra, 0.027],
    [trickLift, 0.0078],
  ])
    expect(Math.abs(value - target)).toBeLessThan(target * 0.1)
  binding.dispose()
})

test('changing outfit and finish in either order leaves the same painted coat', async () => {
  const actor = await studio()
  const coat = actor.model.getObjectByName('courierCoat') as Mesh
  const options = { ...recipe, build: 1, finish: 'weathered' as const }
  actor.pose(0, 'rest', options)
  const snapshot = () =>
    ['position', 'uv', 'color'].map((key) => Float32Array.from(coat.geometry.attributes[key].array))
  const first = snapshot()
  actor.pose(0, 'rest', { ...options, finish: 'polished' })
  actor.pose(0, 'rest', { ...options, build: 0 })
  actor.pose(0, 'rest', options)
  expect(snapshot()).toEqual(first)
  const portrait = actor.head.children.find((node) => node.name === 'head')!
  const rest = portrait.position.clone()
  actor.pose(0, 'rest', { ...options, head: 'bartender-face', outfit: 'station-uniform' })
  expect(portrait.position.equals(rest)).toBe(true)
  actor.pose(0, 'rest', options)
  expect(snapshot()).toEqual(first)
  actor.dispose()
})

const durations: Record<Action, number> = {
  rest: 1200,
  walk: 1200,
  bow: 3000,
  offer: 3000,
  performance: 6000,
  toss: 3600,
  mishap: 3600,
}
const actions = Object.keys(durations) as Action[]
test('build only reshapes body parts and preserves uneven pivot scales through a blink', async () => {
  const actor = await studio()
  const body = /^(torso|coat|pelvis|(shoulder|elbow|hip|knee|hand|foot)[LR])$/
  const poses = actions.map((action) => ({ action, time: 0 }))
  poses.push({ action: 'performance', time: 1615 })
  for (const { action, time } of poses) {
    actor.pose(time, action, { ...recipe, ...sizes, build: 0 })
    const checks: (() => void)[] = []
    actor.model.traverse((node) => {
      const scale = node.scale.clone()
      if (node instanceof Mesh) {
        const geometry = node.geometry
        const position = node.position.clone()
        const quaternion = node.quaternion.clone()
        const parent = node.parent!
        const strap = parent.parent?.name === 'satchelMount' && /^(strap|slider)/.test(node.name)
        checks.push(() => {
          if (node.geometry !== geometry) {
            expect(body.test(parent.name) || strap, node.name).toBe(true)
            return
          }
          expect(
            node.position.equals(position) && node.quaternion.equals(quaternion) && node.scale.equals(scale),
            node.name,
          ).toBe(true)
        })
      } else {
        checks.push(() => {
          const { x, y, z } = node.scale
          const uniform = Math.abs(x) === Math.abs(y) && Math.abs(y) === Math.abs(z)
          expect(uniform || node.scale.equals(scale), node.name).toBe(true)
        })
      }
    })
    for (const build of [0.5, 1]) {
      actor.pose(time, action, { ...recipe, ...sizes, build })
      for (const check of checks) check()
    }
  }
  actor.dispose()
})

function coatSurface(torso: Object3D, coat: Mesh) {
  const heights: number[] = []
  for (let h = 0.556 - 0.69; h <= 1.05 - 0.69; h += 0.004) heights.push(h)
  const angles = 120
  const ray = new Raycaster()
  // Restrict each horizontal ray to triangles spanning its height.
  const section = new Mesh(coat.geometry.clone(), coat.material)
  section.matrixWorld.copy(coat.matrixWorld)
  const points = section.geometry.attributes.position
  const radial = heights.map((h) => {
    const indices: number[] = []
    for (let i = 0; i < points.count; i += 3) {
      const a = points.getY(i),
        b = points.getY(i + 1),
        c = points.getY(i + 2)
      if (Math.min(a, b, c) <= h && Math.max(a, b, c) >= h) indices.push(i, i + 1, i + 2)
    }
    section.geometry.setIndex(indices)

    const row = new Float32Array(angles)
    for (let a = 0; a < angles; a++) {
      const theta = (a / angles) * 2 * Math.PI
      const out = new Vector3(Math.sin(theta), 0, Math.cos(theta))
      const origin = torso.localToWorld(new Vector3(out.x, h, out.z))
      const direction = out.clone().negate().transformDirection(torso.matrixWorld)
      ray.set(origin, direction)
      const hit = ray.intersectObject(section)[0]
      row[a] = hit ? 1 - hit.distance : 0
    }
    return row
  })
  section.geometry.dispose()
  function coatRadius(h: number, theta: number) {
    const i = (h - heights[0]) / 0.004
    if (i < 0 || i > heights.length - 1) return 0
    const a = ((theta / (2 * Math.PI)) * angles + angles) % angles
    const i0 = Math.floor(i)
    const i1 = Math.min(heights.length - 1, i0 + 1)
    const a0 = Math.floor(a) % angles
    const a1 = (a0 + 1) % angles
    const fi = i - i0
    const fa = a - Math.floor(a)
    const at = (row: Float32Array) => row[a0] * (1 - fa) + row[a1] * fa
    return at(radial[i0]) * (1 - fi) + at(radial[i1]) * fi
  }

  return coatRadius
}

const corners: BuildSizes[] = [
  { ...sizes, armScale: 0.9, shoulderScale: 1.1 },
  { ...sizes, armScale: 0.9, shoulderScale: 0.9 },
  { armScale: 1.1, shoulderScale: 0.9, legScale: 1.1, headScale: 1.1 },
  { armScale: 1.1, shoulderScale: 1.1, legScale: 0.9, headScale: 0.9 },
]

test('a wider coat cannot change the neutral pose at any size corner', async () => {
  const { scene } = await glb('courier')
  const coat = scene.getObjectByName('coat') as Mesh
  coat.geometry.scale(1.6, 1, 1.6)
  const binding = bindBuild(scene)
  const dimensions = [sizes, ...corners]
  const ends = [0.9, 1.1]
  for (const armScale of ends)
    for (const legScale of ends)
      for (const headScale of ends)
        for (const shoulderScale of ends) dimensions.push({ armScale, legScale, headScale, shoulderScale })
  for (const size of dimensions) {
    expect(binding.apply(0, size)).toEqual({
      build: 0,
      width: 1,
      front: 1,
      back: 1,
      armLength: 1,
      legLength: 1,
      armGirth: size.armScale,
      legGirth: size.legScale,
      hand: 1,
      foot: 1,
      footHeight: 1,
      head: 1,
      neckDrop: 0,
      stanceShift: 0,
      splay: 0.115,
      carryExtra: 0,
      offerExtra: 0,
      carryLift: 0,
      trickSpread: 0,
      trickExtra: 0,
      trickLift: 0,
      gripInset: 0,
      offerArc: 0,
      elbowOut: 0,
      detail: 1,
    })
  }
  binding.dispose()
})

for (const outfit of ['courier', 'station-uniform'])
  test(outfit + ' has no jump at the start of the Build slider', async () => {
    const { scene } = await glb(outfit)
    const binding = bindBuild(scene)
    const zero = binding.apply(0, sizes)
    const next = binding.apply(0.001, sizes)
    for (const key of Object.keys(zero) as (keyof typeof zero)[])
      expect(Math.abs(next[key] - zero[key]), key).toBeLessThanOrEqual(0.005)
    binding.dispose()
  })

async function clearances(outfit: string, build: number, dimensions: BuildSizes, corner: boolean) {
  const actor = await studio()
  const { model } = actor
  const options = { ...recipe, ...dimensions, outfit, build, parcel: true }
  actor.pose(0, 'rest', options)
  const torso = model.getObjectByName('torso')!
  const meshes = new Map<string, Mesh>()
  model.traverseVisible((node) => {
    if (node instanceof Mesh) meshes.set(node.name, node)
  })
  const coat = meshes.get(outfit === 'courier-coat' ? 'courierCoat' : 'coat')!
  const coatRadius = coatSurface(torso, coat)
  const local = new Vector3(),
    inverse = new Matrix4(),
    matrix = new Matrix4()
  const parcel = model.getObjectByName('contactL')!.parent!
  const box: Mesh[] = []
  parcel.traverseVisible((node) => {
    if (node instanceof Mesh) box.push(node)
  })
  expect(box.length).toBeGreaterThan(0)
  function clearance(parts: Mesh[], below = Infinity) {
    let min = Infinity
    for (const mesh of parts) {
      const p = mesh.geometry.attributes.position
      matrix.multiplyMatrices(inverse, mesh.matrixWorld)
      for (let i = 0; i < p.count; i++) {
        local.fromBufferAttribute(p, i).applyMatrix4(matrix)
        if (local.y >= below) continue
        const radius = coatRadius(local.y, Math.atan2(local.x, local.z))
        if (radius) min = Math.min(min, (Math.hypot(local.x, local.z) - radius) * 1000)
      }
    }
    return min
  }
  function innerEdge(parts: Mesh[], sign: number) {
    let min = Infinity
    for (const mesh of parts) {
      const p = mesh.geometry.attributes.position
      for (let i = 0; i < p.count; i++)
        min = Math.min(min, sign * local.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).x)
    }
    return min * 1000
  }
  const sides = ['L', 'R'].map((side) => {
    const parts = (...names: string[]) => names.map((name) => meshes.get(name + side)!).filter(Boolean)
    return {
      sign: side === 'L' ? 1 : -1,
      sole: model.getObjectByName('sole' + side)!,
      forearm: parts('lower', 'cuff', 'cuffPin', 'stripe'),
      upper: parts('upper', 'seam'),
      legs: parts('thigh', 'shin'),
      shoes: parts('shoe', 'tread'),
    }
  })
  for (const action of actions) {
    const trick = action === 'toss' || action === 'mishap'
    for (const carrying of trick ? [true] : [true, false]) {
      let forearm = Infinity,
        upper = Infinity,
        mail = Infinity,
        thigh = Infinity,
        shoe = Infinity,
        floor = Infinity
      for (let frame = 0; frame <= durations[action] * 0.06; frame++) {
        actor.pose((frame * 1000) / 60, action, { ...options, parcel: carrying })
        inverse.copy(torso.matrixWorld).invert()
        let legs = 0,
          feet = 0
        for (const side of sides) {
          legs += innerEdge(side.legs, side.sign)
          feet += innerEdge(side.shoes, side.sign)
          floor = Math.min(floor, side.sole.matrixWorld.elements[13] * 1000)
          forearm = Math.min(forearm, clearance(side.forearm))
          // The sleeve head sits inside the jacket above 860 mm.
          upper = Math.min(upper, clearance(side.upper, 0.86 - 0.69))
        }
        thigh = Math.min(thigh, legs)
        shoe = Math.min(shoe, feet)
        if (carrying) mail = Math.min(mail, clearance(box))
      }
      const label = action + (carrying ? ' carrying' : ' free')
      const limit = corner ? (trick ? 0 : -1.5) : 3
      const station = outfit === 'station-uniform' && build === 1 && !carrying && action !== 'offer'
      expect([forearm, upper, thigh, shoe].every(Number.isFinite), label).toBe(true)
      if (carrying) expect(Number.isFinite(mail), label).toBe(true)
      expect(floor, label).toBeGreaterThanOrEqual(-0.5)
      expect(thigh, label).toBeGreaterThanOrEqual(corner ? -1.5 : 10)
      expect(shoe, label).toBeGreaterThanOrEqual(corner ? -1.5 : 10)
      if (carrying) expect(mail, label).toBeGreaterThanOrEqual(corner ? -1.5 : 5)
      expect(forearm, label + ' forearm').toBeGreaterThanOrEqual(limit)
      expect(upper, label + ' upper').toBeGreaterThanOrEqual(station ? 5 : limit)
    }
  }
  actor.dispose()
}

for (const outfit of ['courier-coat', 'station-uniform'])
  for (const build of [0.5, 1])
    test(
      outfit + ' clears the limbs and parcel through every action at build ' + build,
      () => clearances(outfit, build, sizes, false),
      60000,
    )
for (const corner of corners)
  test(
    'the stout courier clears the coat with arm ' + corner.armScale + ' and shoulder ' + corner.shoulderScale,
    () => clearances('courier-coat', 1, corner, true),
    60000,
  )

function visible(model: Object3D, name: string) {
  const matches: Mesh[] = []
  model.traverseVisible((node) => {
    if (node instanceof Mesh && node.name === name) matches.push(node)
  })
  expect(matches).toHaveLength(1)
  return matches[0]
}
const hem = (model: Object3D) => new Box3().setFromObject(visible(model, 'hem'), true)

test('a seated clone keeps its own hem above the shoes while the original walks or changes outfit', async () => {
  const actor = await studio()
  const options = {
    ...recipe,
    ...sizes,
    cap: false,
    satchel: false,
    parcel: false,
    head: 'woman-face',
    hair: 'low-bun',
  }
  for (const outfit of ['kurta', 'sari']) {
    for (const build of [0, 1]) {
      const settings = { ...options, outfit, build }
      actor.pose(0, 'rest', settings)
      actor.model.updateMatrixWorld(true)
      const standing = hem(actor.model)
      const seated = actor.model.clone()
      const cloth = actor.bindDrapeClone(seated)!
      for (const side of ['L', 'R']) {
        seated.getObjectByName('hip' + side)!.rotation.set(-Math.PI / 2, 0, 0)
        seated.getObjectByName('knee' + side)!.rotation.set(Math.PI / 2, 0, 0)
        seated.getObjectByName('foot' + side)!.rotation.set(0, 0, 0)
      }
      seated.updateMatrixWorld(true)
      cloth.fit()
      const lap = hem(seated)
      expect(lap.getCenter(new Vector3()).z).toBeGreaterThan(standing.getCenter(new Vector3()).z + 0.05)
      expect(hem(actor.model)).toEqual(standing)
      for (const model of [actor.model, seated]) {
        for (const side of ['L', 'R']) {
          const shoe = new Box3().setFromObject(visible(model, 'shoe' + side), true)
          expect(hem(model).min.y).toBeGreaterThan(shoe.max.y)
        }
      }
      actor.pose(0, 'walk', settings)
      expect(hem(actor.model).max.y).toBeGreaterThan(standing.max.y)
      actor.pose(0, 'rest', {
        ...recipe,
        ...sizes,
        outfit: 'courier-coat',
        head: 'courier-face',
        hair: 'side-part',
      })
      expect(hem(seated)).toEqual(lap)
      expect(visible(actor.model, 'courierCoat')).toBeDefined()
      cloth.dispose()
    }
  }
  actor.dispose()
})
