import { rate } from './voices'

// 16-bit interleaved PCM, shared by build, regression renders and film.
export function wav(channels: (Float32Array | Float64Array)[], sampleRate = rate) {
  const frames = channels[0].length
  const stride = channels.length * 2
  const size = frames * stride
  const bytes = new Uint8Array(44 + size)
  const view = new DataView(bytes.buffer)
  const tag = (offset: number, text: string) => bytes.set(new TextEncoder().encode(text), offset)
  tag(0, 'RIFF')
  view.setUint32(4, size + 36, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels.length, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * stride, true)
  view.setUint16(32, stride, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, size, true)
  let offset = 44
  for (let i = 0; i < frames; i++)
    for (const channel of channels) {
      view.setInt16(offset, Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767), true)
      offset += 2
    }
  return bytes
}
