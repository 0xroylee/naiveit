import { type ChartNote, type Lane, readSong, type Stroke } from '../music/songpack'
import { decay, rate, sine, type Voice, voices } from '../music/voices'

const step = 300
const sam = 192
const calls = [sam - 9, sam - 5.5, sam - 2]
const durationMs = 60000
const theka = ['dha', 'ge', 'na', 'ti', 'na', 'ti', 'dha', 'ge'] as const
const patterns = [
  [0, 2, 4, 6],
  [0, 1.5, 4, 6.5],
  [0, 2.5, 4, 5.5],
  [0, 2, 4.5, 6],
]
const routes: Lane[][] = [
  ['left', 'right', 'left', 'right'],
  ['right', 'right', 'left', 'horn'],
  ['left', 'left', 'right', 'left'],
  ['horn', 'right', 'left', 'right'],
]

export function defaultSong() {
  const beats = {
    file: 'track.wav',
    bpm: 200,
    gridMs: Array.from({ length: sam + 1 }, (_, i) => i * step),
    halfMs: Array.from({ length: sam }, (_, i) => (i + 0.5) * step),
  }
  const chart: ChartNote[] = []
  const strokes: Stroke[] = []
  function cue(
    beat: number,
    lane: Lane,
    voice: Voice = lane === 'horn' ? 'horn' : theka[Math.floor(beat) % 8],
  ) {
    const ms = beat * step
    chart.push({ ms, lane })
    strokes.push({ ms, voice })
    if (lane !== 'horn') strokes.push({ ms, voice: 'khartal' })
  }
  for (let cycle = 2; cycle < 23; cycle++) {
    const pattern = patterns[cycle < 5 ? 0 : cycle % 4]
    pattern.forEach((offset, i) => cue(8 * cycle + offset, routes[(cycle - 2) % 4][i]))
  }
  // Three identical calls. The third horn and open bass land together on sam.
  for (const start of calls) {
    cue(start, 'left', 'na')
    cue(start + 1, 'right', 'ti')
    cue(start + 2, 'horn')
  }
  const data = { chart, strokes }
  return { beats, data, song: readSong(beats, data, durationMs) }
}

// Degrees above Sa. The second half of each pair answers in a different register.
const phrases = [
  [0, 4, 7, 9, 7, 4],
  [2, 7, 4, 2, 0, -5],
  [7, 9, 12, 9, 7, 4],
  [9, 7, 5, 4, 2, 0],
  [4, 7, 9, 14, 12, 9],
  [12, 7, 9, 5, 4, 2],
]
const hz = (degree: number) => 150 * 2 ** (degree / 12)

export function renderTrack() {
  const frames = (durationMs * rate) / 1000
  const left = new Float32Array(frames),
    right = new Float32Array(frames)
  const drums = voices()
  function add(i: number, x: number, pan: number) {
    left[i] += x * (1 - pan)
    right[i] += x * (1 + pan)
  }
  function drum(beat: number, voice: Voice, gain: number, pan: number) {
    const start = beat * step * 48
    drums[voice].forEach((x, i) => add(start + i, x * gain, pan))
  }
  function pluck(beat: number, degree: number, from: number, seconds = 0.48) {
    const f = hz(degree),
      delta = hz(from) - f
    for (let i = 0; i < seconds * rate; i++) {
      const t = i / rate,
        u = Math.min(0.085, t)
      const phase = f * t + delta * (u - (u * u) / 0.17)
      const attack = Math.min(1, t * 350, (seconds - t) * 80)
      const tone = sine(phase) + 0.43 * sine(2.004 * phase) + 0.26 * sine(3 * phase) * decay(t, 0.07)
      const x = 0.158 * attack * decay(t, seconds * 0.33) * tone
      const at = beat * step * 48 + i
      add(at, x, 0.23)
      add(at + 10800, x * 0.18, -0.65)
    }
  }
  for (let i = 0; i < frames; i++) {
    const t = i / rate
    const swell = 0.072 * (1 + 0.16 * sine(t / 2.4))
    add(i, swell * (sine(150 * t) + 0.52 * sine(300 * t)), -0.33)
    add(i, swell * (0.85 * sine(225 * t) + 0.4 * sine(150.45 * t)), 0.33)
  }
  for (let cycle = 0; cycle < 23; cycle++) {
    const start = cycle * 8
    theka.forEach((voice, i) => {
      if (start + i >= calls[0]) return
      drum(start + i, voice, [0.43, 0.32, 0.31, 0.23, 0.34, 0.22, 0.38, 0.27][i], -0.14)
      drum(start + i + 0.5, 'khartal', i % 2 ? 0.19 : 0.12, 0.32)
    })
    if (cycle < 2) continue
    const degrees = phrases[(cycle - 2 + 2 * Math.floor((cycle - 2) / 8)) % phrases.length]
    const rhythm = cycle % 2 ? [0, 1.5, 3, 4, 5.5, 7] : [0, 1, 2.5, 4, 5, 6.5]
    degrees.forEach((d, i) => pluck(start + rhythm[i], d, i === 2 || i === 5 ? degrees[i - 1] : d))
  }
  for (const start of calls) {
    drum(start, 'na', 0.32, -0.14)
    drum(start + 1, 'ti', 0.35, 0.12)
    drum(start + 2, 'dha', 0.42, -0.14)
    pluck(start, 9, 7, 0.3)
    pluck(start + 1, 7, 7, 0.3)
    pluck(start + 2, 12, 9, start + 2 === sam ? 1.75 : 0.3)
  }
  for (const channel of [left, right]) {
    for (let i = 0; i < frames; i++) channel[i] *= Math.min(1, i / 240, (frames - i - 1) / (2 * rate))
  }
  return [left, right] as const
}
