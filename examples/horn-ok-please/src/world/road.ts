export type Lane = 'left' | 'right' | 'horn'
export const lanes = ['left', 'horn', 'right'] as const
export const stride = 5.5
export const spacing = 3.65
export const contact = 6.95
export const preview = 3
export const capacity = 4
const offset = { left: -spacing, horn: 0, right: spacing }
const frequency = Math.PI / (16 * stride)

// Remove the bus position and tangent so its deck stays in cast coordinates.
export function road(beat: number, beatMs = 300) {
  const phase = beat * stride * frequency
  const origin = Math.sin(phase)
  const tangent = Math.cos(phase)
  function center(distance: number) {
    const arc = distance * frequency
    return 8 * (Math.sin(phase + arc) - origin - arc * tangent)
  }
  function at(distance: number, lateral = 0) {
    const slope = 8 * frequency * (Math.cos(phase + distance * frequency) - tangent)
    return { x: center(distance) + lateral, y: 0, z: -distance, heading: -Math.atan(slope) }
  }
  // Hold late cues on the contact line until the judge resolves them.
  function place(lane: Lane, msAhead: number) {
    return at(contact + stride * Math.max(0, msAhead / beatMs), offset[lane])
  }
  return { beat, beatMs, bend: -origin, center, at, place }
}
export type Road = ReturnType<typeof road>
