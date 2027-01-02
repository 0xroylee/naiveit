import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Box3, Raycaster, Vector3, type Mesh, type Object3D } from 'three'
import { exportMesh } from 'sculta-3d'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadPart } from '../../studio/src/character'
import { loadModels } from '../src/world/bus'
import { loadRiders, type Change } from '../src/cast/riders'

let cast: Awaited<ReturnType<typeof loadRiders>>
let crowd: typeof cast
let world: Awaited<ReturnType<typeof loadModels>>

beforeAll(async () => {
  // Bun lacks Vite's raw imports and browser workers. Feed the same trusted
  // sources to Sculta in memory. Browser replay tests the actual worker.
  const cache = new Map<string, Promise<Uint8Array>>()
  async function compile(id: string) {
    let bytes = cache.get(id)
    if (!bytes) {
      const folder = id.includes('/') ? '../art' : '../../studio/art'
      const source = Bun.file(import.meta.dir + '/' + folder + '/' + id + '.sculta')
      bytes = source.text().then((script) => exportMesh(script, 'glb', { scene: true, strict: true }))
      cache.set(id, bytes)
    }
    return (await bytes).slice().buffer
  }
  const original = globalThis.fetch
  const base = process.env.BASE_URL
  const progress = globalThis.ProgressEvent
  try {
    process.env.BASE_URL = 'http://cast.test/'
    globalThis.ProgressEvent ??= class extends Event {} as typeof ProgressEvent
    globalThis.fetch = (async (request: Request) => {
      const { pathname } = new URL(request.url)
      return new Response(await compile(pathname.slice('/models/'.length, -4)))
    }) as typeof fetch
    cast = await loadRiders(loadPart, true)
    crowd = await loadRiders(loadPart)
    const loader = new GLTFLoader()
    world = await loadModels(async (id) => loader.parseAsync(await compile(id), ''))
  } finally {
    globalThis.fetch = original
    if (base === undefined) delete process.env.BASE_URL
    else process.env.BASE_URL = base
    if (!progress) Reflect.deleteProperty(globalThis, 'ProgressEvent')
  }
})
afterAll(() => {
  cast?.dispose()
  crowd?.dispose()
  world?.disposeTextures()
})

function visible() {
  cast.group.updateMatrixWorld(true)
  return cast.group.children.filter((node) => node.visible)
}

function bounds(model: Object3D) {
  const box = new Box3()
  model.traverseVisible((node) => {
    if ((node as Mesh).isMesh) box.expandByObject(node, true)
  })
  return box
}

test('the full bus has eight riders on benches and 24 on the roof with no floating feet or extra seats', () => {
  for (const matra of [0, 0.5, 1]) {
    cast.seek({ ms: matra * 300, matra, riders: 42 })
    const bodies = visible()
    expect(bodies.length).toBe(32)
    expect(bodies.filter((b) => b.position.y === 2.31)).toHaveLength(24)
    const boxes = bodies.map(bounds)
    for (const [i, box] of boxes.entries()) {
      expect(box.min.x).toBeGreaterThan(-1.4)
      expect(box.max.x).toBeLessThan(1.4)
      const roof = bodies[i].position.y === 2.31
      expect(box.min.z).toBeGreaterThan(roof ? 0.76 : 0.09)
      expect(box.max.z).toBeLessThan(roof ? 3.85 : 4.16)
      if (!roof) expect(box.max.y).toBeLessThan(1.93)
      const floor = roof ? 2.31 : 0.88
      expect(box.min.y).toBeCloseTo(floor, 4)
      for (const foot of ['treadL', 'treadR']) {
        expect(bounds(bodies[i].getObjectByName(foot)!).min.y).toBeCloseTo(floor, 4)
      }
      expect(boxes.slice(0, i).some((other) => box.intersectsBox(other))).toBe(false)
    }
  }
})

test('the first two window passengers are visible through glazing from both bends', () => {
  const bus = world.models.bus
  bus.updateMatrixWorld()
  const glass = bus.getObjectByName('windows') as Mesh
  for (const matra of [0, 0.5]) {
    cast.seek({ ms: matra * 300, matra, riders: 5 })
    const rear = visible().filter((body) => body.position.y < 2)
    expect(rear).toHaveLength(2)
    for (const body of rear) {
      for (const x of [-0.45, 0.45]) {
        const camera = new Vector3(x, 8, 10)
        const eye = body.getObjectByName('eyeL')!.getWorldPosition(new Vector3())
        const ray = new Raycaster(camera, eye.clone().sub(camera).normalize(), 0, eye.distanceTo(camera))
        const hits = ray.intersectObject(bus)
        expect(hits.length).toBeGreaterThan(0)
        expect(hits.every(({ object }) => object === glass)).toBe(true)
      }
    }
  }
  expect(glass.material).toMatchObject({ transparent: true, depthWrite: false })
})

test('the clappers and drum move only with their players aboard and disappear below their levels', () => {
  for (const [name, threshold] of [
    ['khartal', 3],
    ['dholak', 8],
  ] as const) {
    function player(matra: number, riders: number) {
      cast.seek({ ms: matra * 300, matra, riders })
      return visible().find((m) => m.getObjectByName(name))
    }
    function handOffset(beat: number) {
      const actor = player(beat, threshold)!
      return actor
        .getObjectByName('torso')!
        .worldToLocal(actor.getObjectByName('gripL')!.getWorldPosition(new Vector3()))
    }
    expect(handOffset(0.5).distanceTo(handOffset(0))).toBeGreaterThan(0.03)
    expect(player(1, threshold - 1)).toBeUndefined()
  }
})

test('seeking back through a missed horn restores the interrupted leap and both falling puppets', () => {
  const position = { x: -2.5, y: 0, z: -1 }
  const jump: Change = { ms: 0, before: 1, after: 2, lane: 'left', durationMs: 300, position }
  const miss: Change = { ...jump, ms: 150, before: 2, after: 0, lane: 'horn' }
  cast.seek({ ms: -10, matra: -1 / 30, riders: 1, waiting: [{ index: 1, lane: 'left', position }] })
  expect(visible().some((body) => body.position.x === position.x)).toBe(true)
  cast.seek({ ms: 300, matra: 1, riders: 2, changes: [jump] })
  expect(
    visible()
      .map((body) => body.position.y)
      .toSorted(),
  ).toEqual([0.88, 2.31])
  function frame(ms: number) {
    cast.seek({ ms, matra: ms / 300, riders: ms < 150 ? 2 : 0, changes: [jump, miss] })
    return visible().map((body) => body.position.toArray())
  }
  expect(frame(149).some(([, y]) => y > 0 && y < 1.1)).toBe(true)
  const falling = frame(375)
  expect(falling.length).toBe(2)
  expect(falling.some(([x]) => x < -1.4)).toBe(true)
  expect(falling.some(([x]) => x > 1.4)).toBe(true)
  expect(frame(750)).toEqual([])
  expect(frame(375)).toEqual(falling)
  expect(frame(0)).toContainEqual([-2.5, 0, -1])
})

function vertices(model: Object3D) {
  let total = 0
  model.traverseVisible((node) => {
    const mesh = node as Mesh
    if (mesh.isMesh)
      total += mesh.geometry.attributes.position.count * ('count' in mesh ? Number(mesh.count) : 1)
  })
  return total
}

test('standing beside a full bus preserves all visible geometry in the batch', () => {
  const frame = {
    ms: 600,
    matra: 2,
    riders: 32,
    waiting: [{ index: 32, lane: 'left' as const, position: { x: -5, y: 0, z: -8 } }],
  }
  cast.seek(frame)
  crowd.seek(frame)
  // Standalone Bun installs may load separate Three prototypes. Vite dedupes them.
  if (crowd.counts.ordinary) expect(crowd.counts.ordinary).toBe(33)
  else expect(crowd.counts).toEqual({ roof: 24, cabin: 8, waiting: 1, ordinary: 0 })
  expect(vertices(crowd.group)).toBe(vertices(cast.group))
})
