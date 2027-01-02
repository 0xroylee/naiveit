import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

function decode(b: Buffer) {
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
    throw Error('Expected WAV')
  let fmt, data
  for (let i = 12; i + 8 <= b.length; ) {
    const tag = b.toString('ascii', i, i + 4),
      n = b.readUInt32LE(i + 4)
    i += 8
    if (i + n > b.length) throw Error('Truncated WAV')
    if (tag === 'fmt ') fmt = b.subarray(i, i + n)
    if (tag === 'data') data = b.subarray(i, i + n)
    i += n + (n & 1)
  }
  if (!data || !fmt || fmt.readUInt16LE(0) !== 1 || fmt.readUInt16LE(14) !== 16)
    throw Error('Use FFmpeg to convert to 16-bit little-endian PCM WAV')
  const channels = fmt.readUInt16LE(2),
    rate = fmt.readUInt32LE(4)
  if (![1, 2].includes(channels) || rate < 8000 || !data.length || data.length % (channels * 2))
    throw Error('Expected mono/stereo PCM at >=8 kHz')
  const x = new Float32Array(data.length / (2 * channels))
  for (let i = 0; i < x.length; i++)
    for (let j = 0; j < channels; j++) x[i] += data.readInt16LE(2 * (i * channels + j)) / (32768 * channels)
  return { rate, channels, x }
}

// Three broad bands. Compare successive 10 ms RMS windows every millisecond.
function attacks({ x, rate }: ReturnType<typeof decode>) {
  const n = Math.floor((x.length * 1000) / rate),
    bands = [0, 1, 2].map(() => new Float64Array(n + 1))
  let lo = 0,
    mid = 0
  const a = 1 - Math.exp((-2 * Math.PI * 180) / rate),
    b = 1 - Math.exp((-2 * Math.PI * 2500) / rate)
  for (let i = 0; i < x.length; i++) {
    lo += a * (x[i] - lo)
    mid += b * (x[i] - mid)
    const k = Math.floor((i * 1000) / rate) + 1
    if (k <= n) {
      bands[0][k] += lo ** 2
      bands[1][k] += (mid - lo) ** 2
      bands[2][k] += (x[i] - mid) ** 2
    }
  }
  const flux = new Float64Array(n)
  for (const band of bands) {
    for (let k = 1; k <= n; k++) band[k] += band[k - 1]
    const scale = Math.sqrt((band[n] / n) * 10)
    if (!scale) continue
    for (let k = 10; k <= n - 10; k++)
      flux[k] += Math.max(0, Math.sqrt(band[k + 10] - band[k]) - Math.sqrt(band[k] - band[k - 10])) / scale
  }
  const peaks = []
  for (let k = 10; k <= n - 10; k++)
    if (flux[k] > 0 && flux[k] === Math.max(...flux.subarray(k - 40 < 0 ? 0 : k - 40, k + 41)))
      peaks.push([k, flux[k]])
  return peaks
}
// Score evenly spaced pulses in the file. A peak can support one pulse
// within 60 ms. Sum the best match per slot and normalize for grid size.
function fit(peaks: number[][], duration: number) {
  const envelope = new Float64Array(Math.ceil(duration) + 1)
  for (const [k, v] of peaks)
    for (let i = Math.max(0, k - 60); i <= Math.min(k + 60, envelope.length - 1); i++)
      envelope[i] = Math.max(envelope[i], v * Math.exp(-0.5 * ((k - i) / 25) ** 2))
  let best: { period: number; phase: number; score: number } | undefined
  for (let period = 300; period <= 1000; period++) {
    let score = 0,
      phase = 0
    for (let p = 0; p < period; p++) {
      let sum = 0,
        count = 0
      for (let t = p; t < duration; t += period) {
        sum += envelope[t]
        count++
      }
      const s = sum / Math.sqrt(count)
      if (count >= 4 && s > score) {
        score = s
        phase = p
      }
    }
    if (score > (best?.score ?? 0)) best = { period, phase, score }
  }
  if (!best) throw Error('Insufficient attacks')
  const times = [],
    matches = [],
    onsetStrength = []
  for (let t = best.phase; t < duration; t += best.period) {
    times.push(t)
    let match: number[] | undefined
    let strength = 0
    for (const peak of peaks) {
      const delta = peak[0] - t
      if (Math.abs(delta) > 60) continue
      const value = peak[1] * Math.exp(-0.5 * (delta / 25) ** 2)
      if (value > strength) {
        strength = value
        match = peak
      }
    }
    matches.push(match?.[0] ?? null)
    onsetStrength.push(match?.[1] ?? null)
  }
  return {
    bpm: 60000 / best.period,
    periodMs: best.period,
    gridMs: times,
    attackMs: matches,
    onsetStrength,
    onsetStrengthUnit: 'dimensionless sum of positive band RMS changes normalized by each band’s clip RMS',
    attackMinusGridMs: matches.map((m, i) => (m === null ? null : m - times[i])),
  }
}
export function analyze(bytes: Buffer) {
  const wav = decode(bytes),
    durationSeconds = wav.x.length / wav.rate
  const result = {
    rateHz: wav.rate,
    channels: wav.channels,
    frames: wav.x.length,
    durationSeconds,
    ...fit(attacks(wav), durationSeconds * 1000),
  }
  return { result, wav }
}
if (import.meta.main) {
  const file = process.argv[2]
  if (!file) throw Error('Usage: bun audio/analyse.ts track.wav [beats.json]')
  const { result } = analyze(readFileSync(file))
  const out = process.argv[3] ?? join(dirname(file), 'beats.json')
  writeFileSync(out, JSON.stringify({ file: basename(file), ...result }, null, 2) + '\n')
  console.log(out, result.bpm, 'BPM', result.gridMs.length, 'beats')
}
