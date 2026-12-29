import type { Balance } from './types.ts'

export const DEFAULT_BALANCE: Balance = {
  handgriffe: 6,
  frischeRunden: 3,
  minHandgriffe: 5,
  mindestRunden: 1,
  uran: 3,
  staebe: 3,
  frequenzNetz: 1,
  frequenzVorrat: 3,
  verbraucherStart: 4,
  verbraucherVorrat: 4,
  startVerbraucher: 3,
  brennstoff: 10,
  minWert: 1,
  maxWert: 6,
  uranSchub: 1,
  uranKuehlung: 1,
  brennstoffTeiler: 4,
  turbinenLeistung: 1,
  zerstoerungUnten: 1,
  zerstoerungOben: 6,
  umweltGrenze: 4,
  maxVerbraucher: 8,
  schadenGrenze: 5,
  startkapital: 10,
  kernschmelzProzent: 50,
  breite: 6,
  hoehe: 6,
  waermeDiff: 2,
  waermeMenge: 1,
  richtungFest: 0,
  quellenWaerme: 6,
  wasserTausch: 1,
  uranWasser: 1,
  uranUran: 1,
  stabWirkung: 1,
  frequenzTausch: 1,
  turbineWirkung: 1,
}

/** Was die Lehranlage anders hat als der Fünfjahresplan. */
export const LEHR_BALANCE: Partial<Balance> = {
  uran: 2,
  staebe: 2,
  brennstoff: 8,
  frequenzNetz: 0,
  frequenzVorrat: 7,
}

/** Was die Zweite Anlage anders hat als der Fünfjahresplan. */
export const ZWEITE_BALANCE: Partial<Balance> = {
  brennstoff: 8,
  breite: 8,
  hoehe: 8,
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
