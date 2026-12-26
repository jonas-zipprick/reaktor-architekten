import type { Balance, Mechanics } from './types.ts'

export const DEFAULT_BALANCE: Balance = {
  handgriffe: 4,
  handgroesse: 3,
  frischeRunden: 3,
  minHandgriffe: 0,
  mindestRunden: 1,
  kammerUran: 6,
  volleLadung: 4,
  kammerWasser: 6,
  plaetze: {
    kammer: 5,
    trommel: 8,
    turbine: 6,
    generator: 8,
    stab: 4,
    kondensator: 6,
    pumpe: 3,
    becken: 6,
    bypass: 4,
    druck: 4,
    kuehlturm: 3,
    sicherheit: 4,
    entgaser: 2,
    filter: 4,
    werkstatt: 3,
    endlager: 8,
    bremse: 3,
    automatik: 2,
    notaus: 2,
    tauscher: 4,
  },
  syncDrehzahl: 8,
  sicherBisDrehzahl: 10,
  maxDrehzahl: 12,
  auslauf: 2,
  spannungsgrenze: 5,
  ueberspannungSchaden: 2,
  blackoutStrafe: 5,
  maxBlackouts: 0,
  punktlandung: 2,
  anfahrPraemie: 5,
  rubelProStrom: 1,
  kernschmelzProzent: 50,
  verschleissJeStufe: [1, 2, 3, 5, 8],
  abbrandKarten: 2,
  ruheKarten: 2,
  stillstandKarten: 1,
  zwischenfallKarten: 1,
  bedarfKarten: [1, 2, 2, 3, 3, 3, 4, 4],
  bedarfProKammer: 2,
  bedarfZuwachs: 1,
  bedarfMaxZuwachs: 0,
  flussStart: 2,
  flussStrafeJe: 3,
  flussAbtrieb: 1,
  trockenWaerme: 1,
  nachwaerme: 1,
  kartenStart: 2,
  kartenMax: 4,
  kartenProSchicht: 1,
  startkapital: 10,
  zusatzfelder: 9,
  vorrat: {
    kammer: 3,
    stab: 3,
    kondensator: 3,
    pumpe: 3,
    becken: 3,
    bypass: 3,
    druck: 2,
    kuehlturm: 2,
    sicherheit: 2,
    entgaser: 2,
    filter: 2,
    werkstatt: 2,
    endlager: 2,
    bremse: 2,
    tauscher: 2,
    automatik: 1,
    notaus: 1,
  },
}

export const DEFAULT_MECHANICS: Mechanics = {
  alterung: true,
  bedarf: true,
  kontakte: true,
  befehl: true,
  muedigkeit: true,
  strahlung: true,
  schmutz: true,
  abbrand: true,
  trockenlauf: true,
  nachwaerme: true,
  ueberdrehzahl: true,
  xenon: false,
  handgriffLimit: true,
}

export function cloneBalance(b: Balance): Balance {
  return { ...b, plaetze: { ...b.plaetze }, vorrat: { ...b.vorrat }, bedarfKarten: b.bedarfKarten.slice(), verschleissJeStufe: b.verschleissJeStufe.slice() }
}

/** Übernimmt nur bekannte Schlüssel mit passendem Typ, damit alte oder kaputte Einstellungen nichts zerlegen. */
export function mergeBalance(patch: unknown): Balance {
  const next = cloneBalance(DEFAULT_BALANCE)
  if (!patch || typeof patch !== 'object') return next
  const src = patch as Record<string, unknown>
  for (const key of Object.keys(next) as (keyof Balance)[]) {
    const value = src[key]
    const base = next[key]
    if (typeof base === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) (next as unknown as Record<string, number>)[key] = value
    } else if (Array.isArray(base)) {
      if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'number' && Number.isFinite(v))) {
        ;(next as unknown as Record<string, number[]>)[key] = value.slice() as number[]
      }
    } else if (value && typeof value === 'object') {
      const target = base as Record<string, number>
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (k in target && typeof v === 'number' && Number.isFinite(v)) target[k] = v
      }
    }
  }
  return next
}

export function mergeMechanics(patch: unknown): Mechanics {
  const next = { ...DEFAULT_MECHANICS }
  if (!patch || typeof patch !== 'object') return next
  const src = patch as Record<string, unknown>
  for (const key of Object.keys(next) as (keyof Mechanics)[]) {
    if (typeof src[key] === 'boolean') next[key] = src[key] as boolean
  }
  return next
}
