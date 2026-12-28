import { offeneNachbarn } from '../game/brett.ts'
import { darfUebergeben, LEHR, mussUebergeben } from '../game/partie.ts'
import { ART_NAME, besterPlatz, freieNachbarn } from '../game/runde.ts'
import type { GameState, Ort } from '../game/types.ts'
import { zielGrund } from '../game/zuege.ts'

export interface Tipp {
  text: string
  von?: Ort
  nach?: Ort
  knopf?: 'runde' | 'uebergabe'
}

/** Alles Wichtige kam einmal vor, Wassili hält sich ab jetzt heraus. Folgt aus der Partie und übersteht Neuladen und Rückgängig. */
export const istEingefuehrt = (s: GameState): boolean => s.stats.lieferungen > 0 && s.stats.spaltprodukte > 0 && s.stats.schichtBuch.length > 0

const geht = (s: GameState, von: Ort, nach: Ort) => s.handgriffe > 0 && zielGrund(s, von, nach) === null

export function tipp(s: GameState, schmilzt = false): Tipp | null {
  if (s.szenario !== 'lehre') return null
  if (s.phase === 'platzieren') {
    const o = s.offen[0]
    if (!o) return null
    const kand = freieNachbarn(s, o.von)
    const ziel = besterPlatz(s, o, kand)
    const warum =
      o.art === 'spaltprodukt'
        ? 'Ein Spaltprodukt fällt neben das Uran. Es bleibt dort, solange Uran daneben liegt.'
        : o.art === 'waerme'
          ? 'Das Uran wollte über 6. Der Rest fällt als Wärme daneben und heizt nächste Runde das Wasser.'
          : `${ART_NAME[o.art]} fällt daneben.`
    return { text: `${warum} Tipp einen leuchtenden Platz. Je mehr Luft um das Uran bleibt, desto besser.`, nach: ziel }
  }
  if (s.phase !== 'spiel') return null
  const P = s.plaetze
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  if (mussUebergeben(s)) return { text: 'Keine Handgriffe mehr. Übergib die Schicht.', knopf: 'uebergabe' }

  if (uran.length < 2 && s.lager > 0) {
    const ziel = LEHR.uran.find((p) => geht(s, 'lager', p))
    if (ziel !== undefined) {
      return uran.length === 0
        ? { text: 'Hol Uran aus dem Zwischenlager auf den leuchtenden Platz im Reaktorkern. Uran kommt immer mit 1 aufs Brett.', von: 'lager', nach: ziel }
        : { text: 'Noch ein Uran, zwei Plätze weiter in derselben Reihe. Im Kern hebt Uran anderes Uran auch über die Lücke hinweg, jede Runde um 1.', von: 'lager', nach: ziel }
    }
  }

  const gebremst = (p: number) => offeneNachbarn(s.brett, p).some((q) => P[q]?.teil === 'absorption')
  const hoch = Math.max(0, ...uran.filter((p) => !gebremst(p)).map((p) => P[p]!.wert))
  if (hoch >= 4 || (schmilzt && hoch > 0)) {
    if (geht(s, 'stab', LEHR.luecke)) {
      return { text: `Das Uran zeigt ${hoch}. Leg einen Absorber vom Kontrollstab in die Lücke. Er bremst beide Uran: Sie fallen am Rundenende auf 1, und dabei fällt je ein Spaltprodukt.`, von: 'stab', nach: LEHR.luecke }
    }
    const frei = uran.flatMap((p) => freieNachbarn(s, p)).find((q) => geht(s, 'stab', q))
    if (frei !== undefined) return { text: `Das Uran zeigt ${hoch}. Leg einen Absorber direkt daneben, sonst steigt es über 6.`, von: 'stab', nach: frei }
  }

  const absorber = P.flatMap((z, p) => (z?.teil === 'absorption' ? [p] : []))
  if (uran.length >= 2 && uran.every((p) => P[p]!.wert === 1) && absorber.length > 0) {
    const eng = uran.find((p) => freieNachbarn(s, p).length <= 1)
    const produkt = eng !== undefined ? P.findIndex((z, q) => z?.teil === 'schwarz' && z.verseucht && geht(s, q, 'endlager') && offeneNachbarn(s.brett, eng).includes(q)) : -1
    if (produkt >= 0) {
      return { text: 'Um das Uran wird es eng. Solange es 1 zeigt, darf ein Spaltprodukt daneben ins Endlager. Trag eins hin.', von: produkt, nach: 'endlager' }
    }
  }
  if (uran.length >= 2 && uran.every((p) => P[p]!.wert === 1) && absorber.length > 0 && geht(s, absorber[0], 'stab')) {
    return { text: 'Das Uran ist auf 1 gefallen. Nimm den Absorber zurück auf den Kontrollstab, sonst bleibt es kalt.', von: absorber[0], nach: 'stab' }
  }

  const ecke = s.brett.turbinen[0] ?? []
  const elek = ecke.find((p) => P[p]?.teil === 'elektrizitaet')
  const dampf = ecke.filter((p) => P[p]?.teil === 'wasser' && P[p]!.wert >= 2)
  if (elek !== undefined && P[elek]!.wert + dampf.length >= s.netzlast + s.balance.ueberspannungAb && dampf.length > 1 && s.stats.lieferungen > 0) {
    const weg = dampf.find((p) => geht(s, p, 'fluss'))
    if (weg !== undefined) {
      return { text: `Die Elektrizität zeigt ${P[elek]!.wert}, die Netzlast nur ${s.netzlast}. Zwei Dampf heben sie um 2, und ab ${s.netzlast + s.balance.ueberspannungAb} gibt es Überspannung. Trag einen Dampf in den Fluss.`, von: weg, nach: 'fluss' }
    }
  }

  const leer = ecke.find((p) => P[p] === null && uran.some((u) => offeneNachbarn(s.brett, u).includes(p) || offeneNachbarn(s.brett, p).includes(u)))
  if (leer !== undefined && geht(s, 'fluss', leer) && s.fluss.schwarz === 0) {
    return { text: 'An der Turbine fehlt Wasser. Hol es aus dem Fluss auf den leuchtenden Platz.', von: 'fluss', nach: leer }
  }

  if (s.stats.lieferungen > 0 && s.rundenInSchicht >= 3 && s.stats.schichtBuch.length === 0 && darfUebergeben(s).ok && hoch <= 3) {
    return { text: 'Gute Schicht. Übergib jetzt, dann gehört dir die Schichtkasse. Genosse Wassili fährt eine Runde, ohne etwas anzufassen, und behält, was sie bringt.', knopf: 'uebergabe' }
  }

  if (s.stats.lieferungen > 0) return { text: `Der Trafo braucht einen Würfel mit mindestens ${Math.max(s.balance.syncSchwelle, s.netzlast)}. Jede Lieferung bringt so viele Rubel, wie die Netzlast zeigt. Beende die Runde.`, knopf: 'runde' }
  if (dampf.length > 0 && elek !== undefined) return { text: 'Dampf an der Turbine hebt den Elektrizitätswürfel um 1 je Dampf. Ab 4 liefert er an den Trafo. Beende die Runde.', knopf: 'runde' }
  if (uran.length >= 2) return { text: 'Beende die Runde. Wasser neben Uran wird jede Runde um 1 wärmer, bis es so warm ist wie das Uran. Ab 2 ist es Dampf.', knopf: 'runde' }
  return { text: 'Beende die Runde.', knopf: 'runde' }
}
