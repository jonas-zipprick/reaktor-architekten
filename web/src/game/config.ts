import type { Balance } from './types.ts'

export const DEFAULT_BALANCE: Balance = {
  handgriffe: 6,
  frischeRunden: 3,
  minHandgriffe: 5,
  mindestRunden: 1,
  uran: 3,
  staebe: 3,
  elektrizitaet: 4,
  syncSchwelle: 4,
  ueberspannungAb: 3,
  verbraucher: 5,
  startNetzlast: 3,
  anfahrPraemie: 5,
  brennstoff: 12,
  absturzAb: 2,
  flussStart: 2,
  flussStrafeJe: 3,
  startkapital: 10,
  kernschmelzProzent: 50,
}

/** Was die Lehranlage anders hat als der Fünfjahresplan. */
export const LEHR_BALANCE: Partial<Balance> = {
  staebe: 2,
  elektrizitaet: 2,
  brennstoff: 8,
}

/** Was die Zweite Anlage anders hat als der Fünfjahresplan. */
export const ZWEITE_BALANCE: Partial<Balance> = {
  elektrizitaet: 3,
  brennstoff: 10,
}

export function mergeBalance(patch: unknown, basis: Balance = DEFAULT_BALANCE): Balance {
  const next = { ...basis }
  if (!patch || typeof patch !== 'object') return next
  const src = patch as Record<string, unknown>
  for (const key of Object.keys(next) as (keyof Balance)[]) {
    const value = src[key]
    if (typeof value === 'number' && Number.isFinite(value)) next[key] = value
  }
  return next
}

/** Nur die Werte, die vom Standard abweichen. So bleibt eine Einstellung aus dem Büro auf allen Anlagen sinnvoll. */
export function abweichung(b: Balance): Partial<Balance> {
  const out: Partial<Balance> = {}
  for (const key of Object.keys(DEFAULT_BALANCE) as (keyof Balance)[]) if (b[key] !== DEFAULT_BALANCE[key]) out[key] = b[key]
  return out
}
