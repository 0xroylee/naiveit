import { Quaternion, Vector3, type Object3D } from 'three'
import type { Load } from '../models'
import type { wood } from '../wood'
import { loadBiped } from '../../../studio/src/character'
import { paintCast } from '../../../studio/src/paint'
import { bindLimb } from '../../../studio/src/rig'
import { recipes, type Instrument } from '../../cast/recipes'

async function accessory(load: Load, name: string) {
  const { scene } = await load('cast/' + name)
  scene.name = name
  return scene
}

export async function loadPuppets(load: Load, finish: ReturnType<typeof wood>) {
  return Promise.all(
    recipes.map(async ({ settings, turban, instrument }) => {
      const actor = await loadBiped({
        load,
        fullWardrobe: settings.outfit === 'sari' || settings.outfit === 'kurta',
        propActions: settings.head === 'bartender-face',
      })
      if (turban) actor.setCap(await accessory(load, 'turban'))
      actor.pose(0, 'rest', settings)
      const model = actor.model
      if (instrument) {
        const prop = await accessory(load, instrument)
        paintCast(prop)
        if (instrument === 'khartal') {
          model.getObjectByName('gripL')!.add(prop)
          model.getObjectByName('gripR')!.add(prop.clone())
        } else {
          prop.position.set(0, 0.21, 0.286)
          prop.rotation.y = 0.12
          model.getObjectByName('torso')!.add(prop)
        }
      }
      finish.puppet(model)
      return actor
    }),
  )
}

// The targets are grip positions in the torso frame. The poles keep cuffs outside the coat.
export function musician(model: Object3D, instrument: Instrument) {
  const goal = new Vector3()
  const level = new Quaternion()
  const arms = (['L', 'R'] as const).map((side) => {
    const joint = (name: string) => model.getObjectByName(name + side)!
    const sign = side === 'L' ? 1 : -1
    const shoulder = joint('shoulder')
    const arm = bindLimb(shoulder, joint('elbow'), joint('hand'))
    const grip = joint('grip').position
    const pole = new Vector3(sign, -1, -0.4)
    const contact = new Vector3(sign * 0.184, 0.017, 0)
    model.getObjectByName('dholak')?.localToWorld(contact)
    if (instrument === 'dholak') model.getObjectByName('torso')!.worldToLocal(contact)
    return (phase: number) => {
      if (instrument === 'dholak') {
        goal.copy(contact)
        goal.x += (sign * 0.095 * (1 - sign * Math.cos(phase * Math.PI))) / 2
      } else {
        goal.set(sign * (0.03 + 0.148 * Math.sin(phase * Math.PI) ** 2), 0.175, 0.216)
      }
      arm.solve(shoulder.scale.x, goal.sub(grip), pole, level)
    }
  })
  return (phase: number) => {
    for (const move of arms) move(phase)
  }
}
