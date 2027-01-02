import { capacity } from '../src/cast/seats'
import { strict as assert } from 'node:assert'
import type { Page } from 'playwright'
import type { ChartNote } from '../src/music/songpack'

declare global {
  interface Window {
    busTest: {
      chart: ChartNote[]
      durationMs: number
      seek(ms: number, paint?: boolean): void
      state(): { riders: number; longest: number; grade?: string }
    }
  }
}

export default async function replay({
  page,
  input,
  shot,
}: {
  page: Page
  input: 'touch' | 'pointer'
  shot: (label: string) => Promise<unknown>
}) {
  // Let the first navigation finish every model request before switching clocks.
  await page.locator('[data-phase=start]').waitFor()
  // Prove a fresh game can carve every model without a prebuilt GLB server.
  await page.route('**/models/**/*.glb', (request) => request.abort())
  await page.goto(new URL('?naiveit=playtest', page.url()).href)
  const root = page.locator('#story')
  const start = page.locator('#start')
  await page.locator('[data-phase=start]').waitFor()
  const { width, height } = page.viewportSize()!
  const tap = (x: number, y: number) =>
    input === 'touch' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  async function ride() {
    const box = (await start.boundingBox())!
    await tap(box.x + box.width / 2, box.y + box.height / 2)
    assert.equal(await root.getAttribute('data-phase'), 'playing')
  }
  const seek = (ms: number, paint = false) =>
    page.evaluate(([time, show]: [number, boolean]) => window.busTest.seek(time, show), [ms, paint] as [
      number,
      boolean,
    ])
  const state = () => page.evaluate(() => window.busTest.state())
  const { chart, durationMs } = await page.evaluate(() => ({
    chart: window.busTest.chart,
    durationMs: window.busTest.durationMs,
  }))
  await shot('start')
  await ride()
  const left = () => tap(width * 0.2, height * 0.75)
  const right = () => tap(width * 0.8, height * 0.75)
  let horns = 0
  for (const [i, note] of chart.entries()) {
    await seek(note.ms)
    if (note.lane === 'horn') {
      if (horns++ === 1) await page.keyboard.press('Space')
      else {
        await left()
        await seek(note.ms + 60)
        await right()
      }
    } else if (i < 4) await page.keyboard.press(['f', 'j', 'ArrowLeft', 'ArrowRight'][i])
    else await (note.lane === 'left' ? left() : right())
    await seek(note.ms + 61, i === capacity)
    const result = await state()
    assert.equal(result.grade, 'perfect', 'grade at note ' + i)
    assert.equal(result.riders, i + 1, 'pickup at note ' + i)
    if (i === capacity) await shot('full')
  }
  await seek(durationMs)
  assert.equal(await root.getAttribute('data-phase'), 'result')
  assert.equal((await state()).longest, chart.length)
  assert.match(await page.locator('#receipt').innerText(), new RegExp(chart.length + ' delivered'))
  await shot('delivery')
  await ride()
  await seek(durationMs)
  assert.equal(await root.getAttribute('data-phase'), 'result')
  assert.equal((await state()).riders, 0)
  assert.equal((await state()).longest, 0)
  await shot('empty')
}
