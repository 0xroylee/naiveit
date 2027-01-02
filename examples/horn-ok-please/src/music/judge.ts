import type { ChartNote, Lane } from './songpack'

export interface Verdict extends ChartNote {
  index: number
  grade: 'perfect' | 'good' | 'miss'
  atMs: number
}

// Submit presses in timestamp order. While waiting for a possible two-thumb
// chord, advance only up to the earliest pending press.
export function judge(chart: readonly ChartNote[]) {
  let next = 0
  function advance(ms: number): Verdict[] {
    const results: Verdict[] = []
    while (next < chart.length && chart[next].ms + 110 < ms) {
      const note = chart[next]
      results.push({ ...note, index: next++, grade: 'miss', atMs: note.ms + 110 })
    }
    return results
  }
  function press(lane: Lane, ms: number) {
    const results = advance(ms)
    const note = chart[next]
    if (note?.lane === lane && Math.abs(note.ms - ms) <= 110) {
      results.push({
        ...note,
        index: next++,
        grade: Math.abs(note.ms - ms) <= 50 ? 'perfect' : 'good',
        atMs: ms,
      })
    }
    return results
  }
  return { press, advance }
}
