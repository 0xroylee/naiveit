import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { arc, parabolicFlight } from '../../../studio/src/choreo'
import { bindLimb } from '../../../studio/src/rig'
import { musician } from './puppets'
import type { Instrument } from '../../cast/recipes'
import { capacity, inCabin, seat } from './seats'

export type Lane = 'left' | 'right' | 'horn'
type Point = { x: number; y: number; z: number }

export interface Waiting {
  lane: Exclude<Lane, 'horn'>
  position: Point
  /** Prospective zero-based seat, assuming the preceding previews hit. */
  index: number
  yaw?: number
}

export interface Change {
  ms: number
  lane: Lane
  before: number
  after: number
  /** Time from takeoff to the next matra, in milliseconds. */
  durationMs: number
  /** Waiting marker at takeoff, in the same space as the seats. */
  position: Point
  yaw?: number
}

function facing(lane: Lane) {
  return lane === 'left' ? 0.53 : lane === 'right' ? -0.53 : 0
}

function waveAt(beat: number) {
  return 0.94 + 0.06 * Math.sin(beat * Math.PI * 2)
}

export function bindMoves(model: Object3D, instrument?: Instrument) {
  const joint = (name: string) => model.getObjectByName(name)!
  const pelvis = joint('pelvis')
  const standing = pelvis.position.y
  const torso = joint('torso')
  const head = joint('head')
  const play = instrument && musician(model, instrument)
  const goal = new Vector3()
  const level = new Quaternion()
  const up = new Vector3(0, 1, 0.1)
  const sides = (['L', 'R'] as const).map((side) => {
    const hip = joint('hip' + side)
    const leg = bindLimb(hip, joint('knee' + side), joint('foot' + side))
    const shoulder = joint('shoulder' + side)
    const elbow = joint('elbow' + side)
    const hand = joint('hand' + side)
    const sign = side === 'L' ? 1 : -1
    return (sit: number, lift: number, wave: number, cabin: boolean) => {
      // Draw up the knees, keeping the soles level on the deck at both endpoints.
      goal.set(
        hip.position.x,
        0.085 - pelvis.position.y + 0.09 * lift,
        (cabin ? 0.232 : 0.342) * hip.scale.x * sit + 0.04 * lift,
      )
      leg.solve(hip.scale.x, goal, up, level)
      if (play) return
      const reach = side === 'L' ? wave : 0
      shoulder.rotation.set(-0.1 - 0.41 * sit - 1.45 * lift, 0, sign * (0.12 + 0.5 * lift + 1.88 * reach))
      elbow.rotation.set(-0.32 - 0.61 * sit - 0.47 * lift, 0, sign * 0.57 * reach)
      hand.rotation.set(0, 0, sign * 0.29 * reach)
    }
  })
  // Make the clothing and wave readable against roadside posts. Return
  // smoothly to seat scale before the shoes reach their seat.
  const seatedScale = 0.74
  const shoulderScale = 1.27
  function pose(beat: number, sit: number, lift: number, wave: number, playing: boolean, cabin = false) {
    const rhythm = Math.cos(beat * Math.PI * 2)
    pelvis.position.y = MathUtils.lerp(standing, 0.071 + (cabin ? 0.11 / seatedScale : 0), sit)
    torso.rotation.set(
      (0.035 * rhythm + (cabin ? 0.21 : 0)) * sit - 0.15 * lift,
      0,
      0.035 * Math.sin(beat * Math.PI),
    )
    head.rotation.set(
      0.073 * rhythm - 0.22 * lift - (cabin ? 0.6 : 0.04) * sit,
      0.13 * Math.sin(beat * 1.4),
      0.09 * wave,
    )
    for (const side of sides) side(sit, lift, wave, cabin)
    play?.(playing ? beat : 0.5)
  }

  return {
    model,
    wait(person: Waiting, beat: number) {
      model.scale.setScalar(shoulderScale)
      model.position.copy(person.position)
      model.rotation.set(0, person.yaw ?? facing(person.lane), 0)
      pose(beat, 0, 0, waveAt(beat), false)
    },
    ride(index: number, beat: number, change?: Change, t = 1, fall?: number) {
      const cabin = inCabin(index)
      model.scale.setScalar(MathUtils.lerp(shoulderScale, seatedScale, MathUtils.smoothstep(t, 0, 0.58)))
      const sit = MathUtils.smoothstep(t, 0.35, 1)
      const lift = arc(t)
      const wave = waveAt(beat) * (1 - MathUtils.smoothstep(t, 0, 0.4))
      // Overflow pickups still leap over the roof. Never borrow a cabin
      // position for a roof flight, even on the second lap around the seats.
      const end = seat(index < capacity ? index : index % 2 ? 3 : 0)
      const yaw = cabin && end.z < 3 ? (Math.sign(end.x) * Math.PI) / 2 : -end.x * 0.09
      if (change && t < 1) {
        const start = new Vector3().copy(change.position)
        if (cabin) {
          // Pass behind the front of the coach, then settle onto the bench.
          // Keep the entire trip low so heads never emerge through the rack.
          const approach = MathUtils.smoothstep(t, 0, 0.55)
          const board = MathUtils.smoothstep(t, 0.55, 1)
          model.position.set(
            start.x * (1 - approach) + end.x * board,
            end.y * approach + 0.19 * lift,
            MathUtils.lerp(start.z, -0.45, approach) + (end.z + 0.45) * board,
          )
        } else {
          // Rise beside the bus before crossing the rail.
          parabolicFlight(start, end, t, 2.05, model.position)
          model.position.x = MathUtils.lerp(start.x, end.x, t * t)
        }
        model.rotation.set(0, MathUtils.lerp(change.yaw ?? facing(change.lane), yaw, t), arc(t) * 0.23)
      } else {
        model.position.copy(end)
        model.rotation.set(0, yaw, 0)
      }
      if (fall === undefined) {
        pose(beat, sit, lift, wave, t >= 1, cabin)
        return
      }
      // A horn miss can interrupt a half-matra pickup. Start at the exact
      // flight sample, then throw consecutive riders over opposite rails.
      const start = model.position.clone()
      const sign = Math.sign(end.x)
      const out = new Vector3(sign * 2.36, -1.3, start.z + 0.52)
      parabolicFlight(start, out, fall, cabin ? 0.35 : 1.55, model.position)
      model.position.x = MathUtils.lerp(start.x, out.x, MathUtils.smoothstep(fall, 0, 0.49))
      model.rotation.set(-0.42 * fall, model.rotation.y + sign * fall, model.rotation.z - sign * fall * 3.8)
      const release = MathUtils.smoothstep(fall, 0, 0.46)
      pose(
        beat,
        sit * (1 - release),
        Math.max(lift * (1 - release), arc(fall)),
        wave * (1 - release),
        false,
        cabin,
      )
    },
  }
}
