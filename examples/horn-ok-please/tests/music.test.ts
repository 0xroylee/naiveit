import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { analyze } from '../audio/analyse'
import { judge } from '../src/music/judge'
import { renderSong, soundtrack } from '../src/music/mix'
import { radio } from '../src/music/radio'
import { readSong, validateSong } from '../src/music/songpack'
import { voices } from '../src/music/voices'
import { wav } from '../src/music/wav'
import { defaultSong, renderTrack } from '../src/songs/default'

const { song } = defaultSong()
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

test('a skipped frame, empty run or boundary press cannot lose or duplicate a verdict', () => {
  for (const delta of [null, 0, 49, 50, 51, 109, 110, 111, -49, -50, -51, -109, -110, -111]) {
    const run = judge(song.chart)
    const verdicts = delta === null ? [] : song.chart.flatMap((n) => run.press(n.lane, n.ms + delta))
    verdicts.push(...run.advance(song.durationMs), ...run.advance(Infinity))
    const distance = delta === null ? Infinity : Math.abs(delta)
    const grade = distance <= 50 ? 'perfect' : distance <= 110 ? 'good' : 'miss'
    expect(verdicts.map((v) => [v.index, v.grade])).toEqual(song.chart.map((_, i) => [i, grade]))
  }
})

test('wrong lane cannot take a note and a late frame still accepts the current press', () => {
  const run = judge(song.chart)
  const n = song.chart[5]
  expect(run.press(n.lane === 'left' ? 'right' : 'left', n.ms)).toHaveLength(5)
  expect(run.press(n.lane, n.ms)[0].grade).toBe('perfect')
  expect(run.press(n.lane, n.ms)).toEqual([])
})

test('silent or off-grid cues cannot enter a pack, even after trimming', () => {
  const beats = { file: 'track.wav', gridMs: [133, 433] }
  const chart = [{ ms: 310, lane: 'left' as const }]
  const valid = readSong(beats, { chart, startMs: 133 }, 1000)
  expect(() => validateSong({ ...valid, strokes: [] })).toThrow(/No sound/)
  expect(() => readSong(beats, { chart: [{ ms: 311, lane: 'left' }], startMs: 133 }, 1000)).toThrow(
    /Off beat/,
  )
})

test('the count-in stays clear and three matching calls resolve on sam without crowding the road', () => {
  const { chart } = song
  expect(chart[0].ms).toBe(16 * 300)
  expect(new Set(chart.map((n) => n.lane)).size).toBe(3)
  expect(chart.length).toBeLessThanOrEqual(song.durationMs / 500)
  expect(
    chart.every(
      (n, i) =>
        n.ms % 150 === 0 &&
        (!i || n.ms - chart[i - 1].ms > 220) &&
        (i < 4 || n.ms - chart[i - 4].ms > 900 + 110),
    ),
  ).toBe(true)
  const last = chart.slice(-9)
  expect(last[8].ms % 2400).toBe(0)
  const phrase = (i: number) => last.slice(i, i + 3).map((n) => [n.lane, n.ms - last[i].ms])
  expect(phrase(3)).toEqual(phrase(0))
  expect(phrase(6)).toEqual(phrase(0))
  expect(last[6].ms - last[3].ms).toBe(last[3].ms - last[0].ms)
})

test('the approved overlay strokes retain their WAV bytes', () => {
  const expected = {
    khartal: '676b75fe72e704584e8a3fccf5789f7ef27f12f6e8abf57c723e4390aeb7385a',
    dha: 'a9c4136ec1f4dc55d6ef26e2644f146d2af91551577ab0f7d1eb2828cc9561e4',
    ge: '1b415c2d68697b3e222a5efdf419c4ac093dbbe1514887dcaf82a490029c4b01',
    na: '37376a158b50ed55616d71a10536b6a2b94234d11ce9d46e123bcdf29ec00aa1',
    ti: '3c6b12890659c42940b08fe8b51d9ae1750575e9ef6164a5123a448bf9092af8',
    horn: '6ed56b498a48eba7bfa07a56594c371bb80431d949218e89a688de25c4b02b9e',
  }
  expect(Object.fromEntries(Object.entries(voices()).map(([name, pcm]) => [name, hash(wav([pcm]))]))).toEqual(
    expected,
  )
})

test('two independent full film mixes match and a seek preserves tails and radio state', () => {
  const take = {
    changes: song.chart.map(({ ms }, i) => ({ ms, riders: i + 1 })),
    hits: [{ ms: 9300, voice: 'ti' as const }],
  }
  function render() {
    // Repeat the pack's PCM16 encoding and decoded sample scaling.
    const bytes = Buffer.from(wav([...renderTrack()]))
    const channel = (offset: number) =>
      Float32Array.from(
        { length: (bytes.length - 44) / 4 },
        (_, i) => bytes.readInt16LE(44 + 4 * i + offset) / 32768,
      )
    const pack = { song, track: radio(channel(0), channel(2)) }
    const result = renderSong(pack, take)
    const excerpt = soundtrack(pack, take, 9310, 10000)
    expect(Buffer.from(excerpt.split(',')[1], 'base64')).toEqual(
      Buffer.from(wav(result.map((ch) => ch.slice(9310 * 48, 10000 * 48)))),
    )
    return hash(wav(result))
  }
  const sha = render()
  expect(render()).toBe(sha)
  console.log('Full stereo mix SHA-256', sha)
})

const power = (out: Float32Array[]) => out.reduce((s, ch) => s + ch.reduce((p, x) => p + x * x, 0), 0)

test('a radio change waits for the next matra and keeps the same mean power', () => {
  const a = Float32Array.from({ length: 48000 }, (_, i) => 0.3 * Math.sin(i * 0.08))
  const b = Float32Array.from({ length: 48000 }, (_, i) => 0.2 * Math.sin(i * 0.035))
  const pack = { song, track: radio(a, b) }
  const narrow = renderSong(pack, {}, 0, 1000)
  for (const riders of [6, 14]) {
    const changed = renderSong(pack, { changes: [{ ms: 5, riders }] }, 0, 1000)
    expect(changed[0].slice(0, 14400)).toEqual(narrow[0].slice(0, 14400))
    expect(changed[0].slice(14400)).not.toEqual(changed[1].slice(14400))
    const opened = renderSong(pack, { changes: [{ ms: -1, riders }] }, 0, 1000)
    expect(power(opened) / power(narrow)).toBeCloseTo(1, 5)
  }
})
test('a noisy WAV retains all sixteen beat positions within ten milliseconds', () => {
  // Isolated broadband strikes with an exponentially decaying low thump.
  // The detector sees only the serialized PCM, never the schedule or seed.
  const rate = 44100,
    bpm = 127,
    count = 16
  const starts = Array.from({ length: count }, (_, i) => Math.round(rate * (0.213 + (i * 60) / bpm)))
  const frames = starts[count - 1] + Math.round(rate * 0.21)
  let seed = 20270102
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 31 - 1
  }
  const samples = Float64Array.from({ length: frames }, () => 0.06 * noise())
  for (const start of starts) {
    for (let i = 0; i < rate * 0.2; i++) {
      const t = i / rate
      samples[start + i] +=
        0.6 * Math.exp(-t / 0.038) * Math.sin(2 * Math.PI * (95 * t + 1 - Math.exp(-t / 0.015))) +
        0.3 * Math.exp(-t / 0.006) * noise()
    }
  }
  const { result } = analyze(Buffer.from(wav([samples], rate)))
  expect(result.gridMs.length).toBe(count)
  expect(result.gridMs.every((ms, i) => Math.abs(ms - (1000 * starts[i]) / rate) <= 10)).toBe(true)
  expect(result.onsetStrength.every((v) => v !== null && v > 0)).toBe(true)
})
