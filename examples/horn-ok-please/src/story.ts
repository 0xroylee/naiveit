import { capacity } from './cast/seats'
import { Matrix4, Mesh, type Object3D, type PerspectiveCamera, Vector3 } from 'three'
import type { Phase } from './hud'
import { soundtrack } from './music/mix'
import type { Pack } from './music/songpack'
import { route, type State } from './rules'

type Rect = { id: string; x: number; y: number; width: number; height: number }

// Project the actual posed vertices, including the cloth, before the next
// rider can reuse a batch template. Only inspection pays for this walk.
export function projection(camera: PerspectiveCamera, batchWorld: Matrix4) {
  const targets: Rect[] = []
  const point = new Vector3()
  function measure(object: Object3D, id = 'rider') {
    let x = Infinity,
      y = Infinity,
      right = -Infinity,
      bottom = -Infinity
    object.updateWorldMatrix(true, true)
    const model = new Matrix4()
    object.traverseVisible((part) => {
      if (!(part instanceof Mesh)) return
      if (object.parent) model.copy(part.matrixWorld)
      else model.multiplyMatrices(batchWorld, part.matrixWorld)
      const positions = part.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(model).project(camera)
        const px = ((point.x + 1) * innerWidth) / 2,
          py = ((1 - point.y) * innerHeight) / 2
        x = Math.min(x, px)
        y = Math.min(y, py)
        right = Math.max(right, px)
        bottom = Math.max(bottom, py)
      }
    })
    if (Number.isFinite(x))
      targets.push({ id: id + '-' + targets.length, x, y, width: right - x, height: bottom - y })
  }
  return { targets, measure }
}

export function story(
  pack: Pack,
  draw: (phase: Phase, state: State, ms: number, inspect?: boolean) => Rect[],
  masks: () => (Rect & { kind: 'ui' })[],
  canvas: HTMLCanvasElement,
) {
  const { chart, durationMs } = pack.song
  const horn = chart.findIndex((n) => n.lane === 'horn')
  const beats = {
    start: 0,
    empty: chart[0].ms - 180,
    full: chart[capacity].ms - 120,
    hit: chart[1].ms + 145,
    miss: chart[horn].ms + 335,
    horn: chart[horn].ms - 90,
    tihai: chart[chart.length - 7].ms - 100,
    result: durationMs,
  }
  function sample(ms: number, miss = false) {
    const replay = route(pack.song)
    for (let i = 0; i < chart.length && chart[i].ms <= ms; i++) {
      if (!miss || i !== horn) replay.down(chart[i].lane, chart[i].ms)
    }
    return replay.advance(ms)
  }
  function frame(ms: number) {
    draw('playing', sample(ms), ms)
  }
  return {
    beats: Object.keys(beats),
    takes: [{ id: 'route', durationMs }],
    inspect(name: keyof typeof beats) {
      if (!Object.hasOwn(beats, name)) throw Error('Unknown beat')
      const ms = beats[name]
      const targets = draw(
        name === 'start' || name === 'result' ? name : 'playing',
        sample(ms, name === 'miss'),
        ms,
        true,
      )
      const ui = masks()
      const thumbs = [0, 1].map((i) => ({
        id: 'thumb-' + i,
        kind: 'thumb' as const,
        x: i * (innerWidth - 76),
        y: innerHeight - Math.max(78, innerHeight * 0.14),
        width: 76,
        height: Math.max(78, innerHeight * 0.14),
      }))
      return { targets, masks: [...ui, ...thumbs] }
    },
    frame,
    render(id: string, ms: number) {
      if (id !== 'route') throw Error('Unknown take')
      frame(ms)
      return canvas.toDataURL('image/png')
    },
    soundtrack(id: string) {
      if (id !== 'route') throw Error('Unknown take')
      const { changes, hits } = sample(durationMs)
      return soundtrack(pack, { changes: changes.map((c) => ({ ms: c.ms, riders: c.after })), hits })
    },
  }
}
