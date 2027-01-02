import { level } from './radio'
import type { Pack, Song, Stroke } from './songpack'
import { rate, type Voice, voices } from './voices'
import { wav } from './wav'

export const gain: Record<Voice, number> = {
  khartal: 0.19,
  dha: 0.39,
  ge: 0.29,
  na: 0.25,
  ti: 0.21,
  horn: 0.205,
}
export type Layer = 'khartal' | 'dholak'
export function layer(voice: Voice) {
  return voice === 'horn' ? null : voice === 'khartal' ? 'khartal' : 'dholak'
}
export function nextMatra(song: Song, ms: number) {
  return song.matras.find((t) => t > ms) ?? song.durationMs
}

export interface Performance {
  // Pass actual verdict times, before the next-matra quantization.
  changes?: { ms: number; riders: number }[]
  // Immediate feedback, separate from the authored song strokes.
  hits?: Stroke[]
}
const frame = (ms: number) => Math.round((ms * rate) / 1000)

export function renderSong(
  { song, track }: Pack,
  take: Performance = {},
  fromMs = 0,
  toMs = song.durationMs,
) {
  const start = frame(fromMs),
    end = frame(toMs)
  const out = [new Float32Array(end - start), new Float32Array(end - start)]
  const changes = (take.changes ?? []).map(({ ms, riders }) => ({ at: frame(nextMatra(song, ms)), riders }))
  let riders = 0,
    index = 0
  const sounds = voices()
  const events = [
    ...song.strokes.map((s) => ({ ...s, queued: true })),
    ...(take.hits ?? []).map((s) => ({ ...s, queued: false })),
  ]
  // Gate the whole tail, too, when a musician falls off.
  const drums = new Float32Array(end - start),
    bells = new Float32Array(end - start)
  for (const { ms, voice, queued } of events) {
    const at = frame(ms)
    const bus = queued ? layer(voice) : null
    const samples = sounds[voice]
    for (let i = Math.max(0, start - at); i < samples.length && at + i < end; i++) {
      const j = at + i - start,
        x = samples[i] * gain[voice]
      if (bus === 'dholak') drums[j] += x
      else if (bus === 'khartal') bells[j] += x
      else {
        out[0][j] += x
        out[1][j] += x
      }
    }
  }
  for (let i = start; i < Math.min(end, track.left.length); i++) {
    while (index < changes.length && changes[index].at <= i) riders = changes[index++].riders
    const [mono, stereo] = track.levels[level(riders)]
    const j = i - start
    const common = mono * track.narrow[i] + (riders >= 8 ? drums[j] : 0) + (riders >= 3 ? bells[j] : 0)
    out[0][j] += common + stereo * track.left[i]
    out[1][j] += common + stereo * track.right[i]
  }
  return out
}

export function soundtrack(pack: Pack, take: Performance = {}, fromMs = 0, toMs = pack.song.durationMs) {
  const bytes = wav(renderSong(pack, take, fromMs, toMs))
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return 'data:audio/wav;base64,' + btoa(binary)
}
