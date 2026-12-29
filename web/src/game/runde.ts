import { offeneNachbarn } from './brett.ts'
import { simulationsTakt, verbraucherOrte } from './simulation.ts'
import type { GameState, Step } from './types.ts'

export { beruehrtTurbine, freieNachbarn, frequenzOrte, naturRisiko, simulationsTakt, uranQuellen, verbraucherOrte, versorgtMoeglich, wertSumme } from './simulation.ts'

/** Grenze der Natur, Standardwert. Die Partie nimmt den Wert aus der Balance. */
export const NATUR_GRENZE = 4

/** Rest eines alten Rundenendes, nachdem Kesselstein schon gelegt werden sollte. */
export function rundenEndeRest(s0: GameState, leise: boolean, wurf = true): { state: GameState; steps: Step[]; verseucht: boolean; geschmolzen: number | null } {
  const b = simulationsTakt(s0, { leise, wurf, abVerseuchung: true })
  return { state: b.state, steps: b.steps, verseucht: b.verseucht, geschmolzen: b.geschmolzen }
}

export function verbunden(s: GameState): boolean {
  return verbraucherOrte(s).some((p) => offeneNachbarn(s.brett, p).some((q) => s.plaetze[q]?.teil === 'elektrizitaet'))
}
