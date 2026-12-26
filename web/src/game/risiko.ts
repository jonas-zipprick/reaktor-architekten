import { alle, cloneState, dampf, karteZahl } from './anlage.ts'
import { nextInt, shuffled } from './rng.ts'
import { anlageLaeuft } from './round.ts'
import type { GameState } from './types.ts'

/**
 * Anteil der möglichen Verschleißkarten, bei denen es in dieser Runde zur Kernschmelze kommt.
 * Der Stapel ist am Tisch bekannt, weil die Ablage offen liegt. Nur die Reihenfolge ist es nicht.
 */
export function risiko(s: GameState, proben = 120): number {
  const ohneKarten = anlageLaeuft({ ...s, verschleissFrei: true }, 'leise').geschmolzen
  const gespart = alle(s, 'entgaser').filter((e) => dampf(e) > 0).length
  const zahl = s.verschleissFrei ? 0 : Math.max(0, karteZahl(s) - gespart)
  if (zahl === 0) return ohneKarten ? 1 : 0
  if (zahl === 1 && s.verschleissStapel.length > 0) {
    const zaehler = new Map<string, number>()
    for (const k of s.verschleissStapel) zaehler.set(k, (zaehler.get(k) ?? 0) + 1)
    let treffer = 0
    for (const [karte, k] of zaehler) {
      const probe = cloneState(s)
      probe.verschleissStapel = [karte]
      if (anlageLaeuft(probe, 'leise', true).geschmolzen) treffer += k
    }
    return treffer / s.verschleissStapel.length
  }
  // Eigener Zufall, damit das Hinschauen den Spielverlauf nicht ändert.
  const holder = { rng: (s.rng ^ 0x5bd1e995) >>> 0 }
  let treffer = 0
  for (let i = 0; i < proben; i++) {
    const probe = cloneState(s)
    probe.verschleissStapel = shuffled(holder, s.verschleissStapel)
    probe.rng = nextInt(holder, 0x7fffffff)
    if (anlageLaeuft(probe, 'leise', true).geschmolzen) treffer++
  }
  // Nur eine Abbrandkarte kann einen Kern noch retten. Solange eine kommen kann, ist nichts sicher.
  if (treffer === proben && !(ohneKarten && !s.verschleissStapel.includes('abbrand') && s.verschleissStapel.length >= zahl)) return 0.99
  return treffer / proben
}
