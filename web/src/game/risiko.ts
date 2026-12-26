import { anlageLaeuft } from './round.ts'
import type { GameState } from './types.ts'

/** 1, wenn die kommende Runde den Kern schmilzt, sonst 0. Es gibt keine zufälligen Schadenskarten mehr. */
export function risiko(s: GameState, _proben = 120): number {
  return anlageLaeuft(s, 'leise').geschmolzen ? 1 : 0
}
