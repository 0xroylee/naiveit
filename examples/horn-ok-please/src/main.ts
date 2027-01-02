import { Mesh, RingGeometry, WebGLRenderer } from 'three'
import { gameParts } from './models'
import { loadRiders } from './cast/riders'
import { hud, type Phase } from './hud'
import { listen } from './input'
import { sequencer } from './music/sequencer'
import { loadSong } from './music/songpack'
import { route, type State, timing } from './rules'
import { projection, story } from './story'
import { capacity, createWorld, type Cue, passenger, preview } from './world'
import './style.css'

const root = document.querySelector<HTMLElement>('#story')!
const view = hud(root)
const query = new URLSearchParams(location.search)
// A positive offset compensates for late taps. Keep the visual clock unchanged.
const adjustment = Number(query.get('offset'))
const offset = Number.isFinite(adjustment) ? adjustment : 0
const mode = query.get('naiveit')

async function main() {
  const renderer = new WebGLRenderer({ antialias: true })
  root.prepend(renderer.domElement)
  const parts = gameParts()
  const [world, cast, pack] = await Promise.all([
    createWorld(parts.load),
    loadRiders(parts.load, query.has('ordinary')),
    loadSong(mode ? 'default' : undefined),
  ]).finally(parts.dispose)
  const { scene, camera, bus } = world
  scene.add(cast.group)
  const { song } = pack
  const { chart, durationMs } = song
  const last = chart[chart.length - 1].ms
  const finale = chart[Math.max(0, chart.length - 9)].ms
  let phase: Phase = 'start'
  let run = route(song)
  let now = 0
  function draw(screen: Phase, state: State, ms: number, inspect = false) {
    phase = screen
    now = ms
    const { period, beat } = timing(song, ms)
    const cues: Cue[] = []
    for (let i = state.changes.length; i < chart.length && cues.length < capacity; i++) {
      const { lane, ms: target } = chart[i]
      if (target - ms > preview * period) break
      cues.push({ lane, msAhead: target - ms, animal: i % 2 ? 'cow' : 'goat' })
    }
    // Brake over two matras after the last call, then hold at the stop.
    const coast = Math.min(2, Math.max(0, (ms - last) / period))
    const travel = ms <= last ? beat : timing(song, last).beat + coast - (coast * coast) / 4
    const path = world.update(innerWidth, innerHeight, travel, cues, period)
    const v = state.last
    const jolt = v?.grade === 'miss' && v.lane === 'horn' ? Math.min(1, (ms - v.atMs) / 420) : 1
    bus.rotation.z = Math.sin(jolt * 4 * Math.PI) * (1 - jolt) * 0.085
    cast.group.rotation.z = bus.rotation.z
    if (inspect) cast.group.updateMatrixWorld()
    const bounds = inspect ? projection(camera, cast.group.matrixWorld) : undefined
    const waiting = cues.flatMap((cue, i) =>
      cue.lane === 'horn'
        ? []
        : [{ lane: cue.lane, index: state.riders + i, position: passenger(path, cue) }],
    )
    cast.seek({ ms, matra: beat, riders: state.riders, changes: state.changes, waiting }, bounds?.measure)
    view.draw(phase, state, ms, beat, chart[0].ms, finale, last)
    renderer.render(scene, camera)
    if (bounds) {
      bounds.measure(bus, 'bus')
      // The marker group contains the three fixed contact rings, then
      // one subtree per cue (ring, face and any animal).
      for (const group of scene.children) {
        if (!group.children.some((n) => n instanceof Mesh && n.geometry instanceof RingGeometry)) continue
        for (const slot of group.children) {
          if (!slot.visible) continue
          if (slot instanceof Mesh) bounds.measure(slot, 'target')
          else
            for (const part of slot.children)
              if (part.visible) bounds.measure(part, part.name || (part instanceof Mesh ? 'ring' : 'face'))
        }
      }
    }
    return bounds?.targets ?? []
  }
  function resize() {
    // Reserve a strip for thumbs below the rear bumper on shorter phones.
    camera.zoom = Math.min(0.95, (innerWidth / innerHeight) * 2.02)
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      0,
      innerWidth > innerHeight ? 0 : innerWidth / innerHeight >= 0.51 ? innerHeight * 0.042 : 0,
      innerWidth,
      innerHeight,
    )
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    draw(phase, run.state, now)
  }
  resize()
  window.addEventListener('resize', resize)
  if (mode === 'film' || mode === 'critique') {
    const hooks = story(pack, draw, view.masks, renderer.domElement)
    Object.assign(window, { naiveitStory: { ...hooks, counts: cast.counts, info: renderer.info.render } })
    return
  }

  let music: ReturnType<typeof sequencer> | undefined
  let context: AudioContext | undefined
  let landed = 0
  let frame = 0
  let silentStart = 0
  const manual = mode === 'playtest'
  function tick(ms: number, paint = true) {
    const state = run.advance(ms)
    while (landed < state.hits.length && state.hits[landed].ms <= ms) {
      music?.strike(state.hits[landed].voice)
      landed++
    }
    now = ms
    const done = ms >= durationMs
    if (paint || done) draw(done ? 'result' : 'playing', state, ms)
    if (done) {
      music?.dispose()
      music = undefined
      void context?.close()
      context = undefined
    } else if (!manual)
      frame = requestAnimationFrame(() => tick(music?.songMs() ?? performance.now() - silentStart))
  }

  // The CLI freezes page time. Supply explicit timestamps while retaining
  // the normal start/replay buttons, input listeners and judge.
  if (manual) {
    Object.assign(window, {
      busTest: {
        chart,
        durationMs,
        seek: (ms: number, paint = false) => tick(ms, paint),
        state: () => ({ riders: run.state.riders, longest: run.state.longest, grade: run.state.last?.grade }),
      },
    })
  }
  listen(root, (lane, stamp, thumb) => {
    const elapsed = music?.eventMs(stamp) ?? (manual ? now : stamp - silentStart)
    run.down(lane, elapsed, thumb)
  })
  view.start.addEventListener('click', async () => {
    view.start.disabled = true
    if (!manual) {
      try {
        context = new AudioContext()
        await context.resume()
        music = sequencer(context, pack)
        music.start()
        if (query.has('stats')) Object.assign(window, { busStats: music.stats })
      } catch {
        void context?.close()
        context = undefined
        music = undefined
      }
    }
    run = route(song, (change) => music?.setRiders(change.after, change.ms), offset)
    silentStart = performance.now()
    landed = 0
    tick(0)
  })
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return
    cancelAnimationFrame(frame)
    music?.dispose()
    void context?.close()
    cast.dispose()
    world.dispose()
    renderer.dispose()
  })
}
main().catch((error) => {
  root.textContent = 'The bus could not load. Reload with WebGL and WebAssembly enabled.'
  throw error
})
