import { Color, InstancedMesh, PerspectiveCamera, Scene } from 'three'
import { disposePuppet } from '../../../../packages/puppet/src/dispose.js'
import { lighting } from '../../../../packages/puppet/src/lighting.js'
import type { Load } from '../models'
import { loadModels } from './bus'
import { chase } from './camera'
import { type Cue, markers } from './markers'
import { road } from './road'
import { scenery } from './scenery'

export { deck } from './bus'
export { type Cue, passenger } from './markers'
export { capacity, type Lane, preview, type Road, road } from './road'

export async function createWorld(load: Load) {
  const { models, disposeTextures } = await loadModels(load)
  const scene = new Scene()
  scene.background = new Color(0x8fd0ee)
  const light = lighting(scene, 'daylight')
  light.shadow.position.set(0.28, 0.008, 2.3)
  light.shadow.scale.set(2.7, 4, 1)
  const camera = new PerspectiveCamera(70, 1, 0.2, 220)
  const bus = models.bus
  scene.add(bus)
  const drawScenery = scenery(scene, camera, models)
  const signs = markers(scene, camera, models)
  // Reuse this for live play, stills and rewinding a film. Supply unresolved
  // cues nearest first, up to three beats ahead. Beat may be fractional.
  function update(width: number, height: number, beat: number, cues: readonly Cue[], beatMs = 300) {
    const path = road(beat, beatMs)
    chase(camera, width, height, path.bend)
    drawScenery(path)
    signs.update(path, cues)
    return path
  }
  // Detach user-owned cast before disposing.
  function dispose() {
    signs.dispose()
    light.dispose()
    scene.traverse((object) => {
      if (object instanceof InstancedMesh) object.dispose()
    })
    disposePuppet(scene)
    disposeTextures()
  }
  return { scene, camera, bus, update, dispose }
}
