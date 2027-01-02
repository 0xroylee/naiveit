import { Vector3 } from 'three'

// Board the window seats early, leaving both musicians in the rear roof rows.
const windows = [1, 4, 5, 8, 11, 14, 17, 20]
export const capacity = 24 + windows.length
const passengers = [0, 1, 4, 3, 1, 0, 3, 4]

export function recipeIndex(index: number) {
  if (index === 4) return 3 // rear bench opposite the sari
  if (index === 2) return 2 // khartal
  if (index === 7) return 5 // dholak
  return passengers[index % passengers.length]
}

export function inCabin(index: number) {
  return windows.includes(index)
}

// Positions are sole contacts. The cabin cushions are 11 cm above the floor.
export function seat(index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= capacity) throw RangeError('No such seat')
  const bay = windows.indexOf(index)
  // Alternate sides so a horn miss always sends riders in opposite directions.
  const side = index % 2 ? 1 : -1
  if (bay >= 0) {
    if (bay < 2) return new Vector3(side * 0.42, 0.88, 3.855)
    return new Vector3(side * 1.04, 0.88, 2.574 - Math.floor((bay - 2) / 2) * 1.02)
  }
  const occupied = windows.filter((i) => i < index && i % 2 === index % 2).length
  const roof = Math.floor(index / 2) - occupied
  return new Vector3(side * (roof % 2 ? 0.99 : 0.33), 2.31, 3.435 - 0.5 * Math.floor(roof / 2))
}
