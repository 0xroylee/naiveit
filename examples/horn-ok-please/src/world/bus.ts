import { type BufferGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three'
import type { Load } from '../models'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { wood } from '../wood'
import { paintCast } from '../../../../packages/puppet/src/paint.js'

export const deck = { y: 2.31, halfWidth: 1.4, front: 0.76, rear: 3.85 } as const
const models = ['bus', 'tree', 'stall', 'rock', 'kerb', 'post', 'cow', 'goat'] as const
type Name = (typeof models)[number]
export type Models = Record<Name, Mesh | Group>

// Drop-in GLBs use metres, +Y up and -Z forward. No named nodes are required.
// Keep baked paint on the entire model, including any untextured trim. The
// caller owns embedded textures, while paintCast manages its own shared grain.
function hasPaint(scene: Group, textures: Set<Texture>) {
  let painted = false
  scene.traverse((part) => {
    if (!(part instanceof Mesh)) return
    if (part.geometry.hasAttribute('color')) painted = true
    for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) {
          textures.add(value)
          painted = true
        }
      }
    }
  })
  return painted
}

// Keep repeated scenery to one draw per model. Only the coach needs a
// separate transparent pass, after the riders and the cabin have drawn.
async function carving(load: Load, name: Name, textures: Set<Texture>, finish: ReturnType<typeof wood>) {
  const { scene } = await load(`world/${name}`)
  if (hasPaint(scene, textures)) {
    scene.name = name
    return scene
  }
  paintCast(scene, { finish: 'tempera', grain: 0.8, brush: 0.9, wear: 0 })
  scene.updateMatrixWorld()
  const parts: BufferGeometry[] = []
  const materials = new Set<MeshStandardMaterial>()
  const glass: BufferGeometry[] = []
  scene.traverse((part) => {
    if (!(part instanceof Mesh)) return
    const material = part.material as MeshStandardMaterial
    materials.add(material)
    const pane = name === 'bus' && material.name === 'glass'
    if (!pane) finish.sculpt(part)
    const geometry = part.geometry.applyMatrix4(part.matrixWorld)
    if (pane) glass.push(geometry)
    else parts.push(geometry)
  })
  const body = new Mesh(mergeGeometries(parts), finish.material)
  body.name = name
  for (const material of materials) material.dispose()
  for (const geometry of parts) geometry.dispose()
  if (!glass.length) return body

  const coach = new Group()
  coach.name = name
  const windows = new Mesh(
    mergeGeometries(glass),
    new MeshStandardMaterial({
      color: 0x86dafa,
      transparent: true,
      opacity: 0.17,
      roughness: 0.14,
      depthWrite: false,
    }),
  )
  windows.name = 'windows'
  for (const geometry of glass) geometry.dispose()
  coach.add(body, windows)
  return coach
}

export async function loadModels(load: Load) {
  const textures = new Set<Texture>()
  const finish = wood()
  const carvings = await Promise.all(models.map((name) => carving(load, name, textures, finish)))
  function disposeTextures() {
    for (const texture of textures) {
      texture.dispose()
      if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
    }
    textures.clear()
    finish.dispose()
  }
  return {
    models: Object.fromEntries(carvings.map((model) => [model.name, model])) as Models,
    disposeTextures,
  }
}
