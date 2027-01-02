import { inputs } from './input'
import { judge, type Verdict } from './music/judge'
import type { Lane, Song, Stroke } from './music/songpack'
import type { Change } from './cast/riders'
import { passenger, road } from './world'

export function timing(song: Song, ms: number) {
  const grid = song.matras
  const next = grid.findIndex((t) => t > ms)
  const i = Math.max(0, next < 0 ? grid.length - 2 : next - 1)
  const period = grid.length < 2 ? 300 : grid[i + 1] - grid[i]
  return { period, beat: i + (ms - grid[i]) / period }
}

export function route(song: Song, onVerdict?: (change: Change) => void, offset = 0) {
  const run = judge(song.chart)
  const changes: Change[] = []
  const hits: Stroke[] = []
  const state = { riders: 0, streak: 0, longest: 0, last: undefined as Verdict | undefined, changes, hits }
  function apply(verdicts: Verdict[]) {
    for (const verdict of verdicts) {
      const { lane, grade } = verdict
      // Keep animation, clack and radio on the actual input clock. Only
      // the verdict and displayed timing error use the corrected timestamp.
      const ms = verdict.atMs + offset
      const before = state.riders
      const miss = grade === 'miss'
      const loss = lane === 'horn' ? 2 : 1
      state.riders = miss ? Math.max(0, before - loss) : before + 1
      state.streak = miss ? 0 : state.streak + 1
      state.longest = Math.max(state.longest, state.streak)
      state.last = { ...verdict, atMs: ms, ms: verdict.ms + offset }
      const { beat, period } = timing(song, ms)
      const position = passenger(road(beat, period), { lane, msAhead: verdict.ms - ms })
      const change = { ms, lane, before, after: state.riders, durationMs: period, position }
      changes.push(change)
      if (!miss) hits.push({ ms: ms + period, voice: 'khartal' })
      else {
        // An interrupted leap has no landing stroke.
        for (let i = hits.length - 1, lost = before - state.riders; i >= 0 && lost > 0; i--, lost--) {
          if (hits[i].ms > ms) hits.splice(i, 1)
        }
      }
      onVerdict?.(change)
    }
  }
  const pending = inputs((lane, ms) => apply(run.press(lane, ms - offset)))
  function advance(ms: number) {
    apply(run.advance(pending.flush(ms >= song.durationMs ? Infinity : ms) - offset))
    return state
  }
  function down(lane: Lane, ms: number, thumb = false) {
    pending.down(lane, ms, thumb)
  }
  return { state, down, advance }
}

export type State = ReturnType<typeof route>['state']
