import { level } from './music/radio'
import type { State } from './rules'

export type Phase = 'start' | 'playing' | 'result'
const count = (n: number) => String(n).padStart(3, '0')
const radio = ['Pocket radio', 'Half stereo', 'Full stereo']

function label(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text
}

export function hud(root: HTMLElement) {
  root.innerHTML = `
    <section id="ticket">
      <h1>Horn <span>OK</span> <em>Please</em></h1>
      <div id="guide">Tap the matching side as the rings meet.<br>Tap both sides to sound the horn.</div>
      <div id="receipt" hidden></div>
      <button class="btn big" type="button" id="start" disabled>Loading…</button>
    </section>
    <section id="score" hidden>
      <div class="count"><output id="riders"></output>Riders</div>
      <div id="station"><div id="radio"></div><div id="pulse">${'<i></i>'.repeat(8)}</div></div>
      <div class="count"><output id="streak"></output>Run</div>
    </section>
    <div id="call" hidden></div>
    <div id="pads" aria-hidden="true">
      <span id="left">← Left · F</span>
      <span id="horn">Horn · Space</span>
      <span id="right">J · Right →</span>
    </div>`
  const byId = (id: string) => root.querySelector<HTMLElement>('#' + id)!
  const start = root.querySelector<HTMLButtonElement>('#start')!
  const ticket = byId('ticket'),
    score = byId('score'),
    call = byId('call')
  const receipt = byId('receipt'),
    guide = byId('guide'),
    pads = byId('pads')
  const riders = byId('riders'),
    streak = byId('streak'),
    station = byId('radio')
  const dots = Array.from(byId('pulse').children)
  function draw(
    phase: Phase,
    state: State,
    ms: number,
    beat: number,
    first: number,
    finale: number,
    end: number,
  ) {
    if (root.dataset.phase !== phase) root.dataset.phase = phase
    const playing = phase === 'playing'
    ticket.hidden = playing
    score.hidden = !playing
    receipt.hidden = phase !== 'result'
    guide.hidden = phase === 'result'
    start.disabled = false
    label(start, phase === 'result' ? 'Ride again' : 'Start the bus')
    const sound = radio[level(state.riders)]
    if (phase === 'result') {
      const band = state.riders >= 8 ? 'Khartal + dholak' : state.riders >= 3 ? 'Khartal' : 'No band'
      label(
        receipt,
        count(state.riders) + ' delivered · Best run ' + count(state.longest) + '\n' + sound + ' · ' + band,
      )
    }
    label(riders, count(state.riders))
    label(streak, count(state.streak))
    label(station, ms >= end ? 'Last stop' : ms >= finale ? 'Tihai' : sound)
    dots.forEach((dot, i) => dot.classList.toggle('on', i === Math.floor(beat) % 8))
    const v = state.last
    const recent = v && ms - v.atMs < 330
    const delta = v ? Math.round(v.atMs - v.ms) : 0
    const offset = delta ? ' · ' + Math.abs(delta) + ' ms ' + (delta < 0 ? 'early' : 'late') : ''
    const text = recent
      ? v.grade === 'miss'
        ? 'Miss'
        : (v.grade === 'perfect' ? 'Perfect' : 'Good') + offset
      : ms >= end
        ? 'All change'
        : ms < first - 900
          ? 'Catch the beat'
          : ''
    call.hidden = !playing || !text
    label(call, text)
    call.dataset.grade = recent ? v.grade : ''
    pads.dataset.hit = playing && recent && v.grade !== 'miss' && ms - v.atMs < 125 ? v.lane : ''
  }
  function masks() {
    return [ticket, score, call, pads]
      .filter((node) => !node.hidden)
      .map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return { id: node.id, kind: 'ui' as const, x, y, width, height }
      })
  }
  return { start, draw, masks }
}
