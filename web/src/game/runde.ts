import { simulationsTakt, versorgtMoeglich } from './simulation.ts'
import type { GameState, Step } from './types.ts'

export { beruehrtTurbine, freieNachbarn, frequenzOrte, naturRisiko, senkeVerbraucher, simulationsTakt, uranQuellen, verbraucherOrte, versorgtMoeglich, waehleRichtung, wertSumme } from './simulation.ts'

export function verbunden(s: GameState): boolean {
  return versorgtMoeglich(s)
}

export function rundenEndeRest(s0: GameState, leise: boolean, wurf = true): { state: GameState; steps: Step[]; verseucht: boolean; geschmolzen: number | null } {
  const b = simulationsTakt(s0, { leise, wurf, abVerseuchung: true })
  return { state: b.state, steps: b.steps, verseucht: b.verseucht, geschmolzen: b.geschmolzen }
}
