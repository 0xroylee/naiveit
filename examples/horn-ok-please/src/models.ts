import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { sourceParts } from '../../studio/src/browser-sculpt'

export type Load = ReturnType<typeof sourceParts>['load']

// Studio and the route share one browser worker. Nothing is compiled at build
// time. Only an explicit local art override bypasses the source generator.
export function gameParts() {
  const parts = sourceParts(
    import.meta.glob<string>('../art/{cast,world}/*.sculta', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  )
  const swaps = import.meta.glob<string>('../art/world/*.glb', {
    query: '?url',
    import: 'default',
    eager: true,
  })
  function load(id: string) {
    const replacement = swaps['../art/' + id + '.glb']
    return replacement ? new GLTFLoader().loadAsync(replacement) : parts.load(id)
  }
  return { load, dispose: parts.dispose }
}
