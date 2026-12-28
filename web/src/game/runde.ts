import { offeneNachbarn } from './brett.ts'
import { freieNachbarn, simulationsTakt, verbraucherOrte } from './simulation.ts'
import type { GameState, Offen, OffenArt, Step } from './types.ts'

export { beruehrtTurbine, freieNachbarn, frequenzOrte, naturRisiko, simulationsTakt, uranQuellen, verbraucherOrte, versorgtMoeglich, wertSumme } from './simulation.ts'

export interface Lauf {
  state: GameState
  steps: Step[]
  geschmolzen: number | null
}

export const ART_NAME: Record<OffenArt, string> = {
  kesselstein: 'Kesselstein',
}

/** Grenze der Natur, Standardwert. Die Partie nimmt den Wert aus der Balance. */
export const NATUR_GRENZE = 4

/** Bewertet einen freien Platz für einen herabfallenden Chip. */
export function besterPlatz(s: GameState, _o: Offen, kandidaten: number[]): number {
  const wert = (q: number) => {
    let w = freieNachbarn(s, q).length * 2
    if (offeneNachbarn(s.brett, q).some((x) => s.plaetze[x]?.teil === 'uran')) w -= 2
    if (s.brett.ufer[q]) w -= 1
    return w
  }
  return kandidaten.slice().sort((a, b) => wert(b) - wert(a) || a - b)[0]
}

export function legeOffen(s: GameState, wahl?: number): { ok: boolean; grund?: string } {
  const o = s.offen[0]
  if (!o) return { ok: false, grund: 'Nichts zu legen.' }
  const kand = freieNachbarn(s, o.von)
  if (wahl !== undefined && !kand.includes(wahl)) return { ok: false, grund: 'Dahin fällt es nicht. Es muss direkt daneben liegen, ohne Wand dazwischen.' }
  s.offen.shift()
  const quelle = s.plaetze[o.von]
  if (kand.length === 0) return { ok: true }
  const q = wahl ?? besterPlatz(s, o, kand)
  s.plaetze[q] = { teil: 'schwarz', wert: 0, verseucht: Boolean(quelle?.verseucht) }
  return { ok: true }
}

export function legeEindeutige(s: GameState, auto: boolean): void {
  while (s.offen.length > 0) {
    const kand = freieNachbarn(s, s.offen[0].von)
    if (kand.length > 1 && !auto) return
    legeOffen(s)
  }
}

/** Erster Teil des Taktes, bis der Kesselstein gelegt werden muss. */
export function rundenEndeA(s0: GameState, leise: boolean, wurf = true): Lauf {
  const a = simulationsTakt(s0, { leise, wurf, bisLegen: true })
  return { state: a.state, steps: a.steps, geschmolzen: null }
}

/** Zweiter Teil: Verseuchung, Natur, Brennstoff und Schmelze. */
export function rundenEndeB(s0: GameState, leise: boolean, wurf = true): { state: GameState; steps: Step[]; verseucht: boolean; geschmolzen: number | null } {
  const b = simulationsTakt(s0, { leise, wurf, abVerseuchung: true })
  return { state: b.state, steps: b.steps, verseucht: b.verseucht, geschmolzen: b.geschmolzen }
}

export function verbunden(s: GameState): boolean {
  return verbraucherOrte(s).some((p) => offeneNachbarn(s.brett, p).some((q) => s.plaetze[q]?.teil === 'elektrizitaet'))
}
