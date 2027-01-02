import { readRecipe } from '../../studio/src/character'

export type Instrument = 'khartal' | 'dholak'
type Settings = ReturnType<typeof readRecipe>
type Look = Partial<Settings> & { turban?: boolean; instrument?: Instrument }

function rider(base: 'attendant' | 'courier', { turban, instrument, ...look }: Look) {
  const settings = { ...readRecipe(base), satchel: false, parcel: false, ...look }
  if (turban) settings.cap = true
  return { settings, turban, instrument }
}

export const recipes = [
  rider('attendant', {
    outfit: 'kurta',
    turban: true,
    finish: 'tempera',
    legScale: 0.96,
    shoulderScale: 1,
    build: 0.22,
  }),
  rider('courier', {
    head: 'woman-face',
    hair: 'low-bun',
    cap: false,
    outfit: 'sari',
    headScale: 0.94,
    armScale: 1.04,
  }),
  rider('attendant', { instrument: 'khartal', head: 'courier-face', cap: true, legScale: 0.96 }),
  rider('courier', { cap: false, head: 'attendant-face', build: 0.36, finish: 'weathered' }),
  rider('attendant', {
    head: 'woman-face',
    hair: 'low-bun',
    cap: false,
    outfit: 'kurta',
    headScale: 0.9,
    legScale: 0.97,
  }),
  rider('courier', { instrument: 'dholak', head: 'bartender-face', turban: true, shoulderScale: 1.08 }),
]
