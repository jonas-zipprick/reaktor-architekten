import { offeneNachbarn, stabHaelt } from '../game/brett.ts'
import { darfUebergeben, LEHR, mussUebergeben } from '../game/partie.ts'
import { ART_NAME, besterPlatz, freieNachbarn } from '../game/runde.ts'
import type { GameState, Ort } from '../game/types.ts'
import { zielGrund } from '../game/zuege.ts'

export interface Tipp {
  text: string
  von?: Ort
  nach?: Ort
  /** Stabwert: Ist von gleich nach, soll der Stab dort auf diesen Wert gedreht werden. */
  wert?: number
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
  const B = s.brett
  const P = s.plaetze
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const imKern = uran.filter((p) => B.kern[p])
  const imLager = uran.filter((p) => !B.kern[p] && P[p]!.wert === 1)
  const staebe = P.flatMap((z, p) => (z?.teil === 'stab' ? [p] : []))
  if (mussUebergeben(s)) return { text: 'Keine Handgriffe mehr. Übergib die Schicht.', knopf: 'uebergabe' }

  if (imKern.length < 2) {
    const ziel = LEHR.uran.find((p) => P[p] === null)
    const von = LEHR.lagerUran.find((p) => imLager.includes(p)) ?? imLager[0]
    if (ziel !== undefined && von !== undefined && geht(s, von, ziel)) {
      return imKern.length === 0
        ? { text: 'Ich habe das Lager im Endlager angelegt, oben links: Uran mit 1, daneben Stäbe auf 1, die es aufhalten. Trag ein Uran auf den leuchtenden Platz im Reaktorkern. Uran darf man bewegen, solange es 1 zeigt.', von, nach: ziel }
        : { text: 'Noch ein Uran, zwei Plätze weiter in derselben Reihe. Über die Lücke wirken die beiden noch nicht: Uran hebt nur Uran direkt daneben, oder über einen Stab dazwischen.', von, nach: ziel }
    }
  }

  const luecke = P[LEHR.luecke]
  const hoch = Math.max(0, ...imKern.filter((p) => !stabHaelt(B, P, p)).map((p) => P[p]!.wert))
  if (luecke === null && imKern.length >= 2) {
    // Den Stab nehmen, ohne den das Lager sicher bleibt.
    const sicher = (r: number) => imLager.every((u) => offeneNachbarn(B, u).some((q) => q !== r && P[q]?.teil === 'stab' && P[q]!.wert <= P[u]!.wert))
    const lagerStaebe = staebe.filter((r) => !B.kern[r])
    const stab = lagerStaebe.find(sicher) ?? lagerStaebe[0]
    if (stab !== undefined && geht(s, stab, LEHR.luecke)) {
      return hoch > 1 || schmilzt
        ? { text: `Das Uran zeigt ${hoch}. Trag einen Stab aus dem Lager in die Lücke. Er steht auf 1 und hält beide Uran auf: Sie fallen am Rundenende auf 1, und dabei fällt je ein Spaltprodukt.`, von: stab, nach: LEHR.luecke }
        : { text: 'Trag einen Stab aus dem Lager in die Lücke. Jetzt sind die beiden Uran über ihn verbunden. Auf 1 lässt er aber nichts durch.', von: stab, nach: LEHR.luecke }
    }
  }

  const alleKalt = imKern.length >= 2 && imKern.every((p) => P[p]!.wert === 1)
  if (alleKalt) {
    const eng = imKern.find((p) => freieNachbarn(s, p).length <= 1)
    const produkt = eng !== undefined ? offeneNachbarn(B, eng).find((q) => P[q]?.teil === 'schwarz' && P[q]!.verseucht) : undefined
    if (produkt !== undefined) {
      const ruhig = (q: number) => B.endlager[q] && P[q] === null && offeneNachbarn(B, q).every((r) => P[r]?.teil !== 'wasser')
      const ziel = P.findIndex((_, q) => ruhig(q) && geht(s, produkt, q))
      if (ziel >= 0) return { text: 'Um das Uran wird es eng. Solange es 1 zeigt, darf ein Spaltprodukt daneben weg. Trag es ins Endlager, oben links.', von: produkt, nach: ziel }
    }
  }
  if (alleKalt && luecke?.teil === 'stab' && luecke.wert === 1 && s.handgriffe > 0) {
    return { text: 'Dreh den Stab in der Lücke auf 4: Tipp ihn an und wähl die 4. Uran unter 4 wirkt durch ihn hindurch, dann heben sich beide jede Runde um 1. Bei 4 hält er sie auf, sie fallen auf 1 und fangen von vorn an.', von: LEHR.luecke, nach: LEHR.luecke, wert: 4 }
  }

  const ecke = B.turbinen[0] ?? []
  const elek = ecke.find((p) => P[p]?.teil === 'elektrizitaet')
  const dampf = ecke.filter((p) => P[p]?.teil === 'wasser' && P[p]!.wert >= 2)
  const freiesUfer = P.findIndex((z, p) => z === null && B.ufer[p] && offeneNachbarn(B, p).every((q) => P[q]?.teil !== 'uran'))
  if (elek !== undefined && P[elek]!.wert + dampf.length >= s.netzlast + s.balance.ueberspannungAb && dampf.length > 1 && s.stats.lieferungen > 0) {
    const weg = dampf.find((p) => freiesUfer >= 0 && geht(s, p, freiesUfer))
    if (weg !== undefined) {
      return { text: `Die Elektrizität zeigt ${P[elek]!.wert}, die Netzlast nur ${s.netzlast}. Zwei Dampf heben sie um 2, und ab ${s.netzlast + s.balance.ueberspannungAb} gibt es Überspannung. Trag einen Dampf ans Ufer, dort kühlt er ab.`, von: weg, nach: freiesUfer }
    }
  }

  const leer = ecke.find((p) => P[p] === null && uran.some((u) => offeneNachbarn(B, u).includes(p)))
  if (leer !== undefined) {
    const amUfer = P.findIndex((z, p) => z?.teil === 'wasser' && B.ufer[p] && z.wert === 1 && !ecke.includes(p))
    if (amUfer >= 0 && geht(s, amUfer, leer)) return { text: 'Jetzt trag das Wasser vom Ufer an die Turbine, auf den leuchtenden Platz.', von: amUfer, nach: leer }
    if (amUfer < 0 && freiesUfer >= 0 && geht(s, 'fluss', freiesUfer) && s.fluss.schwarz === 0) {
      return { text: 'An der Turbine fehlt Wasser. Hol es aus dem Fluss: Wasser kommt immer erst ans Ufer, in die unterste Reihe.', von: 'fluss', nach: freiesUfer }
    }
  }

  if (s.stats.lieferungen > 0 && s.rundenInSchicht >= 3 && s.stats.schichtBuch.length === 0 && darfUebergeben(s).ok && hoch <= 3) {
    return { text: 'Gute Schicht. Übergib jetzt, dann gehört dir die Schichtkasse. Genosse Wassili fährt eine Runde, ohne etwas anzufassen, und behält, was sie bringt.', knopf: 'uebergabe' }
  }

  if (s.stats.lieferungen > 0) return { text: `Der Trafo braucht einen Würfel mit mindestens ${Math.max(s.balance.syncSchwelle, s.netzlast)}. Jede Lieferung bringt so viele Rubel, wie die Netzlast zeigt. Beende die Runde.`, knopf: 'runde' }
  if (dampf.length > 0 && elek !== undefined) return { text: 'Dampf an der Turbine hebt den Elektrizitätswürfel um 1 je Dampf. Ab 4 liefert er an den Trafo. Beende die Runde.', knopf: 'runde' }
  if (imKern.length >= 2) return { text: 'Beende die Runde. Wasser neben Uran wird jede Runde um 1 wärmer, bis es so warm ist wie das Uran. Ab 2 ist es Dampf.', knopf: 'runde' }
  return { text: 'Beende die Runde.', knopf: 'runde' }
}
