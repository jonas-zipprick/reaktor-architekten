import { amNetz, dampf, eins, feld, n, wasser } from '../game/anlage.ts'
import type { GameState, Tile } from '../game/types.ts'
import { vorschau } from '../game/vorschau.ts'

export interface Tipp {
  text: string
  von?: string
  nach?: string
  knopf?: 'runde' | 'uebergabe'
}

/** Was die Einführung noch erklären will. Jede Lektion erscheint einmal. */
export type Lektion = 'netz' | 'rost' | 'kasse' | 'risiko' | 'ende'

const kaputtestes = (s: GameState): Tile | undefined =>
  s.tiles
    .filter((t) => t.kind !== 'fluss' && t.kind !== 'endlager' && t.kind !== 'filter' && n(t, 'schwarz') > 0 && !(t.kind === 'kammer' && n(t, 'uran') > 0))
    .sort((a, b) => n(b, 'schwarz') - n(a, 'schwarz'))[0]

/**
 * Der nächste sinnvolle Satz für die Lehranlage. Folgt dem Zustand statt einem Drehbuch,
 * damit Abweichungen die Einführung nicht aus dem Tritt bringen.
 */
export function tipp(s: GameState, erledigt: Lektion[]): Tipp | null {
  const kammer = eins(s, 'kammer')
  const trommel = eins(s, 'trommel')
  const turbine = eins(s, 'turbine')
  const uran = n(kammer, 'uran')
  const blau = wasser(kammer)
  const dreh = n(turbine, 'dreh')
  const quelle = ['becken-1', 'kondensator-1', 'fluss-1'].map((id) => feld(s, id)).find((t) => t && (t.kind === 'fluss' || wasser(t) > 0))
  const v = vorschau(s)

  if (v.geschmolzen && s.handgriffe > 0) {
    return { text: 'Halt. So schmilzt der Kern noch diese Runde. Wasser hinein oder Uran heraus.', von: quelle?.id, nach: kammer.id }
  }
  if (!amNetz(s)) {
    if (s.runde === 1) {
      if (blau < 3) return { text: 'Erst Wasser: Tippe auf das Kühlbecken, dann auf die Kammer.', von: quelle?.id, nach: kammer.id }
      if (uran === 0) return { text: 'Jetzt Uran vom Kontrollstab in die Kammer. In eine Hand passen drei.', von: 'stab-1', nach: kammer.id }
      if (uran < 4 && s.handgriffe > 0) return { text: `Volllast sind 4 Uran. Hol noch ${4 - uran}.`, von: 'stab-1', nach: kammer.id }
      if (blau < 6 && s.handgriffe > 0) return { text: 'Ein Handgriff bleibt. Nimm noch 3 Wasser als Reserve.', von: quelle?.id, nach: kammer.id }
      return { text: 'Mehr brauchst du nicht zu tun. Beende die Runde, dann arbeitet die Anlage von selbst.', knopf: 'runde' }
    }
    const d = dampf(trommel)
    if (dreh === s.balance.syncDrehzahl) return { text: 'Drehzahl 8, genau richtig. Trag den Netzstecker vom Generator ins Netz.', von: 'generator-1', nach: 'netz-1' }
    if (dreh > s.balance.syncDrehzahl) return { text: `Drehzahl ${dreh}, zu schnell. Jede Stufe über 8 kostet beim Einstecken einen schwarzen Chip. Ohne Dampf läuft sie aus.`, von: 'generator-1', nach: 'netz-1' }
    if (dreh + d === s.balance.syncDrehzahl) return { text: `Dreht mit ${dreh}, dazu ${d} Dampf: Nach dieser Runde steht die Turbine auf 8.`, knopf: 'runde' }
    if (d > 0) return { text: `Wärme und Wasser wurden zu Dampf. Jeder Dampf dreht die Turbine um 1 hoch, das Ziel ist 8. Beende die Runde.`, knopf: 'runde' }
    if (uran === 0) return { text: 'Ohne Uran keine Wärme, ohne Wärme kein Dampf.', von: 'stab-1', nach: kammer.id }
    return { text: 'Der Dampf braucht eine Runde bis zur Turbine. Beende die Runde.', knopf: 'runde' }
  }
  if (!erledigt.includes('netz')) {
    return { text: 'Am Netz bringt jeder Dampf 1 Strom und 1 Rubel. Das Netz will aber genau den Bedarf. Die Abweichung sammelt sich als Spannung.', knopf: 'runde' }
  }
  if (!erledigt.includes('rost')) {
    const t = kaputtestes(s)
    if (t && s.handgriffe > 0) return { text: `${t.name} hat einen schwarzen Chip. Er nimmt einen Platz weg. Trag ihn in den Fluss, der beschwert sich leise.`, von: t.id, nach: 'fluss-1' }
  }
  if (!erledigt.includes('kasse') && s.schichtkasse >= 6 && s.rundenInSchicht >= 3 && !s.angefasst) {
    return { text: `${s.schichtkasse} Rubel liegen in der Schichtkasse. Sicher sind sie erst nach der Übergabe. Schmilzt es vorher, sind sie weg.`, knopf: 'uebergabe' }
  }
  if (!erledigt.includes('risiko') && s.spannung !== 0) {
    if (s.spannung >= 2) return { text: 'Zu viel Strom. Leg Uran zurück auf den Kontrollstab, dann kommt nächste Runde weniger Dampf.', von: kammer.id, nach: 'stab-1' }
    if (s.spannung <= -2) return { text: 'Zu wenig Strom. Mehr Uran in die Kammer, aber achte auf das Wasser.', von: 'stab-1', nach: kammer.id }
  }
  return null
}
