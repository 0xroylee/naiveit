import { Group, type Object3D } from 'three'
import { rigidBatch } from '../../../../packages/puppet/src/batch'
import { disposePuppet } from '../../../../packages/puppet/src/dispose'
import { recipes } from '../../cast/recipes'
import { bindMoves, type Change, type Waiting } from './moves'
import { loadPuppets } from './puppets'
import type { Load } from '../models'
import { wood } from '../wood'
import { capacity, inCabin, recipeIndex } from './seats'

export type { Change, Lane, Waiting } from './moves'

export interface CastFrame {
  ms: number
  /** Continuous song position, including the fraction between matras. */
  matra: number
  riders: number
  waiting?: readonly Waiting[]
  /** Chronological verdicts. Include the last three matras for interrupted pickups. */
  changes?: readonly Change[]
}

/** Add group beside the bus in the same coordinate frame as the road markers. */
export async function loadRiders(load: Load, ordinary = false) {
  const finish = wood()
  const actors = await loadPuppets(load, finish)
  const group = new Group()
  group.name = 'riders'
  function clone(id: number) {
    const model = actors[id].model.clone()
    return { ...bindMoves(model, recipes[id].instrument), cloth: actors[id].bindDrapeClone(model) }
  }
  // One detached tree per recipe and pose. Only actors in the same pose
  // share a fitted surface. Airborne actors keep individual joint trees.
  const templates = ordinary
    ? []
    : actors.map((_, id) => ({ roof: clone(id), cabin: clone(id), waiting: clone(id) }))
  for (const { roof, cabin, waiting } of templates) {
    roof.ride(0, 0)
    roof.cloth?.fit()
    cabin.ride(1, 0)
    cabin.cloth?.fit()
    waiting.wait({ lane: 'left', index: 0, position: { x: 0, y: 0, z: 0 } }, 0)
    waiting.cloth?.fit()
  }
  // Recipes never change during a run. Exclude hidden editor helpers
  // (transparent sockets, skeleton and mirrored trick hands) from registration.
  for (const pair of templates) {
    for (const { model } of Object.values(pair)) {
      const hidden: Object3D[] = []
      model.traverse((node) => {
        if (!node.visible) hidden.push(node)
      })
      for (const part of hidden) part.removeFromParent()
    }
  }
  const batch = ordinary
    ? null
    : rigidBatch(
        group,
        templates.flatMap((t) => [t.roof.model, t.cabin.model, t.waiting.model]),
        capacity + 4,
      )
  const counts = { roof: 0, cabin: 0, waiting: 0, ordinary: 0 }
  // Separate joint trees, shared painted surfaces. Reuse the high-water mark
  // even when a replay jumps backwards through a boarding or double fall.
  const pools = actors.map(() => ({ used: 0, bodies: [] as ReturnType<typeof clone>[] }))
  function take(index: number) {
    const id = recipeIndex(index)
    const pool = pools[id]
    if (pool.used === pool.bodies.length) {
      const body = clone(id)
      group.add(body.model)
      pool.bodies.push(body)
    }
    const body = pool.bodies[pool.used++]
    body.model.visible = true
    return body
  }

  const boarding = new Map<number, Change>()
  function seek(
    { ms, matra, riders, waiting = [], changes = [] }: CastFrame,
    inspect?: (model: Object3D) => void,
  ) {
    counts.roof = counts.cabin = counts.waiting = counts.ordinary = 0
    batch?.begin()
    function show(
      index: number,
      pose: 'roof' | 'cabin' | 'waiting' | 'ordinary',
      draw: (body: ReturnType<typeof clone>) => void,
    ) {
      const kind =
        batch && pose !== 'ordinary' && counts.roof + counts.cabin + counts.waiting < capacity + 4
          ? pose
          : 'ordinary'
      const body = kind === 'ordinary' ? take(index) : templates[recipeIndex(index)][kind]
      draw(body)
      if (kind !== 'ordinary') batch!.add(body.model)
      else body.cloth?.fit()
      counts[kind]++
      inspect?.(body.model)
    }
    for (const pool of pools) pool.used = 0
    boarding.clear()
    for (const change of changes) {
      const { before, after, durationMs } = change
      const age = ms - change.ms
      if (age < 0) continue
      if (after > before) boarding.set(before, change)
      if (after < before) {
        for (let i = after; i < before; i++) {
          const jump = boarding.get(i)
          boarding.delete(i)
          if (age >= 2 * durationMs) continue
          const progress = jump ? (change.ms - jump.ms) / jump.durationMs : 1
          show(i, 'ordinary', (body) => body.ride(i, matra, jump, progress, age / (2 * durationMs)))
        }
      }
    }
    for (let i = 0; i < Math.min(riders, capacity); i++) {
      const jump = boarding.get(i)
      const t = jump ? (ms - jump.ms) / jump.durationMs : 1
      show(i, t < 1 ? 'ordinary' : inCabin(i) ? 'cabin' : 'roof', (body) => body.ride(i, matra, jump, t))
    }
    // Keep showing pickups past the cap. The HUD owns the overflow count.
    for (const [i, jump] of boarding) {
      if (i >= capacity && i < riders && ms - jump.ms < jump.durationMs)
        show(i, 'ordinary', (body) => body.ride(i, matra, jump, (ms - jump.ms) / jump.durationMs))
    }
    for (const person of waiting) show(person.index, 'waiting', (body) => body.wait(person, matra))
    batch?.end()
    for (const pool of pools) {
      for (let i = pool.used; i < pool.bodies.length; i++) pool.bodies[i].model.visible = false
    }
  }

  function dispose() {
    group.removeFromParent()
    batch?.dispose()
    finish.dispose()
    group.clear()
    for (const { roof, cabin, waiting } of templates) {
      roof.cloth?.dispose()
      cabin.cloth?.dispose()
      waiting.cloth?.dispose()
    }
    for (const pool of pools) for (const body of pool.bodies) body.cloth?.dispose()
    for (const actor of actors) {
      actor.dispose()
      disposePuppet(actor.model)
    }
  }
  return { group, seek, dispose, counts }
}
