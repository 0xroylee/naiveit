import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { wav } from '../src/music/wav'
import { defaultSong, renderTrack } from '../src/songs/default'

const dir = join(import.meta.dir, '../public/song/default')
const { beats, data } = defaultSong()
await mkdir(dir, { recursive: true })
await writeFile(join(dir, beats.file), wav([...renderTrack()]))
await writeFile(join(dir, 'beats.json'), JSON.stringify(beats))
await writeFile(join(dir, 'chart.json'), JSON.stringify(data))
