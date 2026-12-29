import { simulationsTakt, versorgtMoeglich } from './simulation.ts'
import type { GameState, Step } from './types.ts'

export { beruehrtTurbine, freieNachbarn, frequenzOrte, naturRisiko, simulationsTakt, uranQuellen, verbraucherOrte, versorgtMoeglich, wertSumme } from './simulation.ts'

/** Grenze der Natur, Standardwert. Die Partie nimmt den Wert aus der Balance. */
export const NATUR_GRENZE = 4

/** Rest eines alten Rundenendes, das mitten im früheren Legeschritt gespeichert wurde. */
export function rundenEndeRest(s0: GameState, leise: boolean, wurf = true): { state: GameState; steps: Step[]; verseucht: boolean; geschmolzen: number | null } {
  const b = simulationsTakt(s0, { leise, wurf, abVerseuchung: true })
  return { state: b.state, steps: b.steps, verseucht: b.verseucht, geschmolzen: b.geschmolzen }
}

export function verbunden(s: GameState): boolean {
  return versorgtMoeglich(s)
}
