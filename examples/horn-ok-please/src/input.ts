import type { Lane } from './music/songpack'

// Keep keys behind an unresolved touch too. A chord belongs to the first thumb.
export function inputs(press: (lane: Lane, ms: number) => void) {
  const queue: { lane: Lane; ms: number; thumb: boolean }[] = []
  function flush(now: number) {
    while (queue.length) {
      const first = queue[0]
      if (first.thumb && now <= first.ms + 60) return first.ms
      queue.shift()
      press(first.lane, first.ms)
    }
    return now
  }
  function down(lane: Lane, ms: number, thumb = false) {
    flush(ms)
    const other = thumb && queue.find((item) => item.thumb && item.lane !== lane && item.ms <= ms)
    if (other) {
      other.lane = 'horn'
      other.thumb = false
    } else queue.push({ lane, ms, thumb })
    flush(ms)
  }
  return { down, flush }
}

export function listen(root: HTMLElement, down: (lane: Lane, stamp: number, thumb: boolean) => void) {
  const keys: Record<string, Lane> = {
    KeyF: 'left',
    ArrowLeft: 'left',
    KeyJ: 'right',
    ArrowRight: 'right',
    Space: 'horn',
  }
  window.addEventListener('keydown', (event) => {
    const lane = keys[event.code]
    if (!lane || root.dataset.phase !== 'playing' || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    if (!event.repeat) down(lane, event.timeStamp, false)
  })
  root.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || root.dataset.phase !== 'playing') return
    event.preventDefault()
    const horn = (event.target as Element).closest('#horn')
    down(horn ? 'horn' : event.clientX < innerWidth / 2 ? 'left' : 'right', event.timeStamp, !horn)
  })
  root.addEventListener('contextmenu', (event) => event.preventDefault())
}
