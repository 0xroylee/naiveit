import { assertBuild } from './build'
import { Group, Mesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindBiped, type Action } from './biped'
import { bindDrape } from './drape'
import { fitHead } from './head'
import { isPaintFinish, paintCast, type PaintFinish } from './paint'
import library from './manifest.json'
import recipe from './recipe.json'

export const sizes = ['headScale', 'shoulderScale', 'armScale', 'legScale'] as const
export const extras = ['cap', 'satchel', 'parcel'] as const
export const wardrobe = {
  head: {
    'courier-face': 'Courier',
    'attendant-face': 'Attendant',
    'bartender-face': 'Bartender',
    'woman-face': 'Woman',
  },
  hair: { 'side-part': 'Side part', 'swept-back': 'Swept back', 'low-bun': 'Low bun' },
  outfit: {
    'courier-coat': 'Courier coat',
    'station-uniform': 'Station uniform',
    kurta: 'Kurta',
    sari: 'Sari',
  },
}
export const slots = ['head', 'hair', 'outfit'] as const
type Slot = (typeof slots)[number]
type Ground = 'boards' | 'meadow'
type Recipe = typeof library.presets.courier & {
  build?: number
  style?: string
  finish?: PaintFinish
  impact?: boolean
  ground?: Ground
}
export function readRecipe(actor: string | null): Recipe {
  if (actor === 'attendant') return library.presets.attendant
  const local: Partial<Omit<Recipe, 'finish' | 'ground'>> & { finish?: string; ground?: string } = recipe
  const { finish = 'classic', ground = 'boards', build = 0 } = local
  assertBuild(build)
  if (!isPaintFinish(finish)) throw Error('Unknown paint finish: ' + finish)
  if (ground !== 'boards' && ground !== 'meadow') throw Error('Unknown ground: ' + ground)
  return { ...library.presets.courier, ...local, finish, ground }
}

export type { Action }

const courierMeshes = {
  head: [
    'face',
    'earL',
    'earR',
    'conchaL',
    'conchaR',
    'cheekL',
    'cheekR',
    'bridge',
    'tip',
    'mouth',
    'lip',
    'whiteL',
    'whiteR',
    'irisL',
    'irisR',
    'glintL',
    'glintR',
    'archL',
    'archR',
  ],
  hair: ['hairback', 'tuft', 'templeL', 'templeR', 'sideburnL', 'sideburnR'],
  outfit: [
    'hips',
    'coat',
    'shirt',
    'tie',
    'collarL',
    'collarR',
    'placket',
    'button1',
    'button2',
    'button3',
    'button4',
    'button5',
    'weltL',
    'weltR',
    'breast',
    'upperL',
    'upperR',
    'lowerL',
    'lowerR',
    'cuffL',
    'cuffR',
    'cuffPinL',
    'cuffPinR',
    'thighL',
    'thighR',
    'shinL',
    'shinR',
  ],
}

// These sculpts use the same bind pivots as the courier. Move only geometry
// into the live rig so every combination keeps the same animation and sockets.
function fitPart(source: Object3D, rig: Object3D, coat?: Group) {
  const meshes: Mesh[] = []
  source.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node)
  })
  for (const mesh of meshes) {
    const name = mesh.parent!.name
    if (name === 'drape') continue
    const mount = name === 'torso' && coat ? coat : rig.getObjectByName(name)
    if (!mount) throw Error(`Missing wardrobe mount ${name} for ${mesh.name}`)
    mount.add(mesh)
  }
  return meshes
}

// The theatre shares this loader but ships only the original wardrobe.
export function loadPart(id: string) {
  return new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/' + id + '.glb')
}

export async function loadBiped({
  propActions = false,
  fullWardrobe = propActions,
  load = loadPart,
}: {
  propActions?: boolean
  fullWardrobe?: boolean
  load?: typeof loadPart
} = {}) {
  const finishes: ReturnType<typeof paintCast>[] = []
  const parts = ['courier', ...extras, 'attendant-face', 'swept-back', 'station-uniform']
  if (propActions) parts.push('bartender-face', 'hands')
  if (fullWardrobe) parts.push('woman-face', 'low-bun', 'kurta', 'sari')
  const scenes = await Promise.all(
    parts.map(async (id) => {
      const { scene } = await load(id)
      finishes.push(paintCast(scene))
      scene.traverse((node) => {
        if (node instanceof Mesh && node.name.startsWith('marker')) node.visible = false
      })
      return scene
    }),
  )
  const [model, cap, satchel, parcel, face, hair, uniform] = scenes
  const sceneFor = (name: string) => scenes[parts.indexOf(name)]
  const portrait = sceneFor('bartender-face')
  const hands = sceneFor('hands')
  // Keep the original cap for Reset. The same head socket carries each replacement.
  const holder = new Group()
  holder.add(cap)
  const props = { cap: holder, satchel, parcel, hands }
  let previewFinish: ReturnType<typeof paintCast> | undefined
  function setCap(part?: Object3D) {
    previewFinish = part && paintCast(part)
    cap.visible = !part
    if (part) holder.add(part)
  }
  const originals = Object.fromEntries(
    slots.map((slot) => [slot, courierMeshes[slot].map((name) => model.getObjectByName(name)!)]),
  ) as Record<Slot, Object3D[]>
  const originalCoat = model.getObjectByName('coat')!
  const coat = new Group()
  coat.name = 'coat'
  originalCoat.name = 'courierCoat'
  originalCoat.parent!.add(coat)
  coat.add(originalCoat)
  const rig = bindBiped(model, props)
  const alternatives: Record<Slot, Map<string, Object3D[]>> = {
    head: new Map([['attendant-face', fitPart(face, model)]]),
    hair: new Map([['swept-back', fitPart(hair, model)]]),
    outfit: new Map(),
  }
  const outfits = new Map<string, { coat: Object3D; upper: Object3D; drape?: ReturnType<typeof bindDrape> }>()
  const courier = { coat: originalCoat, upper: model.getObjectByName('upperL')! }
  function fitOutfit(id: string, source: Object3D) {
    const meshes = fitPart(source, model, coat)
    const cloth = source.getObjectByName('drape')
    outfits.set(id, {
      coat: meshes.find((mesh) => mesh.name === 'coat')!,
      upper: meshes.find((mesh) => mesh.name === 'upperL')!,
      drape: cloth && bindDrape(model, cloth, id === 'sari'),
    })
    alternatives.outfit.set(id, meshes)
  }
  fitOutfit('station-uniform', uniform)
  const retarget = portrait
    ? fitHead(rig.head, portrait.getObjectByName('head')!, [], { accessory: 'moustache', pupilScale: 0.9 })
    : undefined
  const woman = fullWardrobe && fitHead(rig.head, sceneFor('woman-face').getObjectByName('head')!, [])
  if (fullWardrobe) {
    alternatives.hair.set('low-bun', fitPart(sceneFor('low-bun'), model))
    fitOutfit('kurta', sceneFor('kurta'))
    fitOutfit('sari', sceneFor('sari'))
  }
  const selected: Partial<Record<Slot, string>> = {}
  let currentCoat = originalCoat
  let drape: ReturnType<typeof bindDrape> | undefined
  let reshaped = false
  function pose(time: number, action: Action, settings: Recipe, gaze = 0, skeleton = false, grain = true) {
    if (
      !fullWardrobe &&
      (settings.head === 'woman-face' ||
        settings.hair === 'low-bun' ||
        settings.outfit === 'kurta' ||
        settings.outfit === 'sari')
    )
      throw Error('Load the full wardrobe before selecting this part')
    const outfit = outfits.get(settings.outfit)
    const { coat: coatMesh, upper } = outfit ?? courier
    drape = outfit?.drape
    const reshape = (settings.build ?? 0) > 0
    // Paint snapshots belong to one geometry. Switch copies with both in their classic finish.
    if (reshaped !== reshape || currentCoat !== coatMesh) {
      for (const finish of finishes) finish.setFinish('classic')
      reshaped = reshape
      if (currentCoat !== coatMesh) {
        currentCoat = coatMesh
        rig.changeOutfit(coatMesh, upper)
      }
    }
    const active = settings.head === 'bartender-face'
    if (active && !retarget) throw Error('Load the bartender portrait before selecting this head')
    for (const slot of slots) {
      if (selected[slot] === settings[slot]) continue
      selected[slot] = settings[slot]
      for (const mesh of originals[slot]) mesh.visible = settings[slot] === library.presets.courier[slot]
      for (const [id, meshes] of alternatives[slot]) {
        for (const mesh of meshes) mesh.visible = settings[slot] === id
      }
    }
    for (const key of extras) props[key].visible = settings[key]
    props.parcel.visible ||= action === 'toss' || action === 'mishap'
    props.cap.visible ||= action === 'mishap'
    const { rebound, tilt } = rig.pose(time, { ...settings, action, gaze, skeleton })
    for (const finish of finishes) {
      finish.setFinish(settings.finish ?? 'classic')
      finish(grain)
    }
    previewFinish?.setFinish(settings.finish ?? 'classic')
    previewFinish?.(grain)
    retarget?.(active, rebound, tilt)
    if (woman) woman(settings.head === 'woman-face')
    drape?.fit(settings)
  }
  return {
    model,
    pose,
    // Call after a custom pose changes the legs outside Studio's seven actions.
    refitDrape: () => drape?.fit(),
    bindDrapeClone: (copy: Object3D) => drape?.bindClone(copy),
    dispose: rig.dispose,
    setCap,
    cap: holder,
    skeleton: rig.skeleton,
    head: rig.head,
    hand: rig.hand,
  }
}
