import { expect, test } from 'bun:test'
import { defaultSong } from '../src/songs/default'
import { route } from '../src/rules'

const { song } = defaultSong()

test('a held thumb keeps its timestamp across a late frame and a key cannot pass it', () => {
  const run = route({
    ...song,
    chart: [
      { lane: 'horn', ms: 300 },
      { lane: 'right', ms: 450 },
    ],
  })
  run.down('left', 380, true)
  run.down('right', 410)
  run.advance(430)
  run.down('right', 440, true)
  expect(run.advance(1000).changes.map((c) => [c.lane, c.ms, c.after])).toEqual([
    ['horn', 380, 1],
    ['right', 410, 2],
  ])
})

test('a missed horn interrupts a pickup, drops two and preserves the longest run', () => {
  const run = route({
    ...song,
    chart: [
      { lane: 'left', ms: 300 },
      { lane: 'right', ms: 600 },
      { lane: 'horn', ms: 750 },
      { lane: 'left', ms: 1200 },
    ],
  })
  run.down('left', 300, true)
  run.down('right', 600, true)
  const end = run.advance(song.durationMs)
  expect(end.changes.map((c) => c.after)).toEqual([1, 2, 0, 0])
  expect(end.longest).toBe(2)
  expect(end.hits.map((hit) => hit.ms)).toEqual([600])
})

test('a perfect ride counts every pickup even when the roof fills', () => {
  const run = route(song)
  for (const note of song.chart) run.down(note.lane, note.ms)
  const end = run.advance(song.durationMs)
  expect(end.riders).toBe(song.chart.length)
  expect(end.longest).toBe(end.riders)
  expect(end.hits.length).toBe(end.riders)
})

test('late input compensation keeps the window open without starting the leap before the tap', () => {
  const run = route(song, undefined, 130)
  const first = song.chart[0]
  const tap = first.ms + 130
  run.advance(tap)
  run.down(first.lane, tap, true)
  const state = run.advance(tap + 61)
  expect(state.last?.grade).toBe('perfect')
  expect(state.changes[0].ms).toBe(tap)
  expect(state.hits[0].ms).toBe(tap + 300)
})
