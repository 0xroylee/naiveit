export const rate = 48000
// Quarter-wave polynomial and decay from packages/puppet/src/foley.ts.
export function sine(cycles: number) {
  const phase = cycles + 0.25 - Math.floor(cycles + 0.25)
  const x = (0.25 - Math.abs(phase - 0.5)) * 2 * Math.PI
  const y = x * x
  return x * (1 - y * (1 / 6 - y * (1 / 120 - y * (1 / 5040 - y / 362880))))
}

export function decay(time: number, seconds: number) {
  let value = 1 / (1 + time / (seconds * 256))
  for (let i = 0; i < 8; i++) value *= value
  return value
}

function hit(ms: number, sample: (t: number, noise: number) => number) {
  const a = new Float64Array(ms * 48)
  let seed = 1701,
    peak = 0
  for (let i = 0; i < a.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    a[i] = sample(i / rate, seed / 2147483648 - 1) * Math.min(1, i / 16, (a.length - 1 - i) / 720)
    peak = Math.max(peak, Math.abs(a[i]))
  }
  return a.map((x) => (x * 0.8) / peak)
}
export function voices() {
  let low = 0
  const ge = hit(460, (t, n) => {
    // Integral of a linear pressure bend followed by a steady tone.
    const u = Math.min(0.16, t)
    const p = 82 * t + (36 * u * (t - u / 2)) / 0.16
    low += 0.17 * (n - low)
    return sine(p) * decay(t, 0.126) + 0.32 * sine(2.11 * p) * decay(t, 0.062) + 0.7 * low * decay(t, 0.009)
  })
  const na = hit(
    315,
    (t, n) =>
      sine(340 * t) * decay(t, 0.077) +
      0.68 * sine(740 * t) * decay(t, 0.045) +
      0.43 * sine(1380 * t) * decay(t, 0.019) +
      0.52 * n * decay(t, 0.004),
  )
  const dha = hit(470, (t) => {
    const i = Math.round(t * rate)
    return 0.95 * (ge[i] ?? 0) + 0.8 * (na[i - 96] ?? 0)
  })
  const ti = hit(
    104,
    (t, n) => (sine(460 * t) + 0.54 * sine(1140 * t)) * decay(t, 0.014) + n * decay(t, 0.006),
  )
  const khartal = hit(236, (t, n) => {
    let x = 0
    for (const [delay, gain] of [
      [0, 1],
      [0.006, 0.54],
      [0.021, 0.25],
    ]) {
      const u = t - delay
      if (u >= 0)
        x +=
          gain *
          ((sine(1250 * u) + 0.7 * sine(2730 * u) + 0.65 * n) * decay(u, 0.01) +
            (0.35 * sine(4100 * u) + 0.23 * sine(6330 * u)) * decay(u, 0.043))
    }
    return x
  })
  const horn = hit(524, (t, n) => {
    let x = 0.04 * n
    for (const [f, d] of [
      [300, 0],
      [378, 0.008],
      [450, 0.014],
    ]) {
      const u = t - d
      if (u < 0) continue
      const p = f * (u - 0.002 * (1 - decay(u, 0.025)))
      x +=
        Math.min(1, u / 0.026) *
        (sine(p) + 0.64 * sine(2 * p) + 0.39 * sine(3 * p) + 0.23 * sine(4 * p) + 0.13 * sine(5 * p))
    }
    return x * Math.min(1, t / 0.012) * decay(Math.max(0, t - 0.38), 0.034)
  })
  return { khartal, dha, ge, na, ti, horn }
}
export type Voice = keyof ReturnType<typeof voices>
