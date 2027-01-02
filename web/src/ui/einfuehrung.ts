import { offeneNachbarn } from '../game/brett.ts'
import { LEHR } from '../game/partie.ts'
import type { GameState } from '../game/types.ts'
import { zielGrund } from '../game/zuege.ts'

export interface Tipp {
  text: string
  von?: number | 'kiste-uran' | 'kiste-stab' | 'fluss' | 'vorrat'
  nach?: number
  wert?: number
  knopf?: 'uebergabe'
}

const geht = (s: GameState, von: NonNullable<Tipp['von']>, nach: number) => zielGrund(s, von, nach) === null

export function istEingefuehrt(s: GameState): boolean {
  return s.runde >= 3 && s.plaetze.some((z) => z?.teil === 'uran')
}

export function tipp(s: GameState): Tipp | null {
  if (s.szenario !== 'lehre' || s.phase !== 'spiel') return null
  const P = s.plaetze
  if (s.handgriffe > 0 && s.kiste.uran > 0) {
    const platz = LEHR.uran.find((p) => P[p] === null && geht(s, 'kiste-uran', p))
    if (platz !== undefined) return { text: 'Das Brett ist quadratisch. Nimm Uran aus der Kiste und leg es auf den leuchtenden Platz.', von: 'kiste-uran', nach: platz }
  }
  if (s.handgriffe > 0 && s.kiste.stab > 0 && P.some((z) => z?.teil === 'uran')) {
    const platz = LEHR.staebe.find((p) => P[p] === null && geht(s, 'kiste-stab', p))
    if (platz !== undefined) return { text: 'Leg einen Stab in die Neutronenbahn. Ein Stab hält das Neutron auf, wenn das sendende Uran weniger zeigt als der Stab.', von: 'kiste-stab', nach: platz, wert: 1 }
  }
  if (s.handgriffe > 0 && !P.some((z) => z?.teil === 'wasser')) {
    const platz = P.findIndex((z, p) => z === null && P.some((u, q) => u?.teil === 'uran' && offeneNachbarn(s.brett, q).includes(p)))
    if (platz >= 0 && geht(s, 'fluss', platz)) return { text: 'Hol Wasser aus dem Fluss und leg es neben das Uran. Die Augenzahl ist nur die Temperatur.', von: 'fluss', nach: platz }
  }
  if (s.handgriffe > 0 && !P.some((z) => z?.teil === 'elektrizitaet')) {
    const platz = s.brett.turbinen.find((p) => P[p] === null && geht(s, 'vorrat', p))
    if (platz !== undefined) return { text: 'Leg einen Frequenzwürfel auf die Turbine. Danach verbindest du ihn mit einem Verbraucher.', von: 'vorrat', nach: platz }
  }
  return { text: 'Wähle eine Richtung. Die Runde endet, und Neutronen, Wärmeteilchen, Turbinenschüsse und die Energie zu den Verbrauchern fliegen nur in diese Richtung.' }
}
