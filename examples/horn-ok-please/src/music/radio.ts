// Store two signals. A matched half level only needs two gain coefficients.
export function radio(left: Float32Array, right: Float32Array) {
  let bass = 0,
    band = 0,
    band2 = 0,
    fullPower = 0,
    narrowPower = 0,
    halfPower = 0
  const narrow = left.map((x, i) => {
    const y = right[i],
      mono = (x + y) / 2
    bass += 0.042 * (mono - bass)
    band += 0.33 * (mono - bass - band)
    band2 += 0.33 * (band - band2)
    fullPower += x * x + y * y
    narrowPower += 2 * band2 * band2
    halfPower += ((x + band2) ** 2 + (y + band2) ** 2) / 4
    return band2
  })
  const match = (power: number) => (power > 0 ? 0.49 * Math.sqrt(fullPower / power) : 0)
  const half = match(halfPower) / 2
  const levels = [
    [match(narrowPower), 0],
    [half, half],
    [0, 0.49],
  ]
  return { left, right, narrow, levels }
}
export function level(riders: number) {
  return riders >= 14 ? 2 : riders >= 6 ? 1 : 0
}
