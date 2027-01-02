import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  RingGeometry,
  type Scene,
  Shape,
  ShapeGeometry,
} from 'three'
import { disposePuppet } from '../../../../packages/puppet/src/dispose.js'
import type { Models } from './bus'
import { capacity, type Lane, lanes, preview, type Road } from './road'

export type Cue = { lane: Lane; msAhead: number; animal?: 'cow' | 'goat' }
export const radius = 1.14
// Let the shoulder figures stand outside the discs. Horn signs share their
// lane with an animal, so sit just left of the ring's centre.
const side = { left: -1, horn: 0, right: 1 }
export function sign(road: Road, { lane, msAhead }: Cue) {
  const { x, z } = road.place(lane, msAhead)
  return lane === 'horn' ? { x: x - 0.69, y: 1.45, z } : { x: x + side[lane] * 0.23, y: 1.26, z }
}

export const ringRadius = (lead: number) => 1.23 + 0.47 * Math.min(1, Math.max(0, lead / preview))

// Foot position for the waiting cast and the start of a boarding leap.
export function passenger(road: Road, cue: Cue) {
  const { x, y, z, heading } = road.place(cue.lane, cue.msAhead)
  const lateral = cue.lane === 'horn' ? 1.05 : side[cue.lane] * 1.81
  return { x: x + lateral, y, z: z + 0.26, heading }
}

const paint = (color: number) => new MeshBasicMaterial({ color })

export function markers(scene: Scene, camera: PerspectiveCamera, models: Models) {
  const group = new Group()
  scene.add(group)
  const ink = paint(0x1e2b4f)
  const cream = paint(0xfff1cf)
  const sky = paint(0x8fd0ee)
  const colors = { left: paint(0xff8164), horn: paint(0xffc62e), right: paint(0x7ccb62) }
  const disk = new CircleGeometry(1, 48)
  const line = new RingGeometry(0.875, 1, 64)
  const target = new RingGeometry(1.115, 1.22, 64)
  const targets = lanes.map(() => {
    const mesh = new Mesh(target, sky)
    mesh.rotation.x = -Math.PI / 2
    group.add(mesh)
    return mesh
  })

  const chevron = new Shape()
  chevron.moveTo(-0.46, 0.43)
  chevron.lineTo(-0.21, 0.68)
  chevron.lineTo(0.48, 0)
  chevron.lineTo(-0.21, -0.68)
  chevron.lineTo(-0.46, -0.43)
  chevron.lineTo(-0.02, 0)
  const bell = new Shape()
  bell.moveTo(-0.73, 0.17)
  bell.lineTo(-0.37, 0.17)
  bell.lineTo(0.31, 0.59)
  bell.lineTo(0.31, -0.59)
  bell.lineTo(-0.37, -0.17)
  bell.lineTo(-0.73, -0.17)
  const sound = [-1, 1].map((direction) => {
    const dash = new Shape()
    dash.moveTo(0.45, direction * 0.15)
    dash.lineTo(0.54, direction * 0.03)
    dash.lineTo(0.8, direction * 0.23)
    dash.lineTo(0.7, direction * 0.37)
    return dash
  })
  const horn = new ShapeGeometry([bell, ...sound])
  const arrow = new ShapeGeometry(chevron)
  const slots = Array.from({ length: capacity }, () => {
    const root = new Group()
    const face = new Group()
    const outline = new Mesh(disk, ink)
    outline.scale.setScalar(radius)
    const fill = new Mesh(disk, colors.horn)
    fill.position.z = 0.017
    const symbol = new Mesh(arrow, ink)
    symbol.position.z = 0.035
    face.add(outline, fill, symbol)
    const ring = new Mesh(line, cream)
    ring.rotation.x = -Math.PI / 2
    const cow = models.cow.clone()
    const goat = models.goat.clone()
    cow.scale.setScalar(0.71)
    goat.scale.setScalar(0.82)
    root.add(ring, face, cow, goat)
    group.add(root)
    return (road: Road, cue?: Cue) => {
      root.visible = !!cue
      if (!cue) return
      const { lane, msAhead } = cue
      const { x, z } = road.place(lane, msAhead)
      face.position.copy(sign(road, cue))
      face.quaternion.copy(camera.quaternion)
      fill.material = colors[lane]
      symbol.geometry = lane === 'horn' ? horn : arrow
      symbol.scale.x = lane === 'left' ? -1 : 1
      ring.position.set(x, 0.055, z)
      ring.scale.setScalar(ringRadius(msAhead / road.beatMs))
      ring.material = msAhead <= 0 ? colors.horn : cream
      cow.visible = lane === 'horn' && cue.animal !== 'goat'
      goat.visible = lane === 'horn' && cue.animal === 'goat'
      const animal = goat.visible ? goat : cow
      const p = passenger(road, cue)
      animal.position.set(p.x, p.y, p.z)
      animal.rotation.y = p.heading
    }
  })
  function update(road: Road, cues: readonly Cue[]) {
    lanes.forEach((lane, index) => {
      const { x, z } = road.place(lane, 0)
      targets[index].position.set(x, 0.033, z)
    })
    slots.forEach((draw, i) => draw(road, cues[i]))
  }
  // Some symbols and colours may be offstage on the last frame.
  function dispose() {
    group.removeFromParent()
    for (const resource of [ink, cream, sky, ...Object.values(colors), disk, line, target, horn, arrow]) {
      resource.dispose()
    }
    disposePuppet(models.cow)
    disposePuppet(models.goat)
  }
  return { update, dispose }
}
