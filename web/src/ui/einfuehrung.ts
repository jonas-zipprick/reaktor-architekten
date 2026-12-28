import { offeneNachbarn } from '../game/brett.ts'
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
export const istEingefuehrt = (s: GameState): boolean => s.stats.lieferungen > 0 && s.stats.abbrand > 0 && s.stats.schichtBuch.length > 0

const geht = (s: GameState, von: Ort, nach: Ort) => s.handgriffe > 0 && zielGrund(s, von, nach) === null

export function tipp(s: GameState, schmilzt = false): Tipp | null {
  if (s.szenario !== 'lehre') return null
  if (s.phase === 'platzieren') {
    const o = s.offen[0]
    if (!o) return null
    const kand = freieNachbarn(s, o.von)
    const ziel = besterPlatz(s, o, kand)
    return { text: `${ART_NAME[o.art]} fällt daneben. Tipp einen leuchtenden Platz.`, nach: ziel }
  }
  if (s.phase !== 'spiel') return null
  const B = s.brett
  const P = s.plaetze
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const imKern = uran.filter((p) => B.kern[p])
  const imLager = uran.filter((p) => !B.kern[p] && P[p]!.wert === 1)
  const staebe = P.flatMap((z, p) => (z?.teil === 'stab' ? [p] : []))
  if (mussUebergeben(s)) return { text: 'Keine Handgriffe mehr. Übergib die Schicht.', knopf: 'uebergabe' }
  if (schmilzt) {
    const offen = staebe.find((r) => B.kern[r] && P[r]!.wert > 1)
    if (offen !== undefined && s.handgriffe > 0) return { text: 'Ohne Eingriff schmilzt der Kern am Rundenende. Dreh den Stab auf 1, dann lässt er nichts mehr durch.', von: offen, nach: offen, wert: 1 }
  }

  if (imKern.length < 2) {
    const ziel = LEHR.uran.find((p) => P[p] === null)
    const von = LEHR.lagerUran.find((p) => imLager.includes(p)) ?? imLager[0]
    if (ziel !== undefined && von !== undefined && geht(s, von, ziel)) {
      return imKern.length === 0
        ? { text: 'Ich habe das Lager im Endlager angelegt, oben links: zwei Uran mit 1, die sich nicht berühren, dazwischen Stäbe auf 1. Uran hebt nur Uran direkt daneben, oder über einen Stab, der mehr zeigt als es. Trag ein Uran auf den leuchtenden Platz im Reaktorkern. Uran darf man bewegen, solange es 1 zeigt.', von, nach: ziel }
        : { text: 'Noch ein Uran, zwei Plätze weiter in derselben Reihe. Über die Lücke wirken die beiden nicht. Direkt nebeneinander würden sie sich bis 6 hochschaukeln, und nichts hielte sie auf.', von, nach: ziel }
    }
  }

  const luecke = P[LEHR.luecke]
  if (luecke === null && imKern.length >= 2) {
    const stab = staebe.find((r) => !B.kern[r])
    if (stab !== undefined && geht(s, stab, LEHR.luecke)) {
      return { text: 'Trag einen Stab aus dem Lager in die Lücke. Jetzt sind die beiden Uran über ihn verbunden. Auf 1 lässt er aber nichts durch.', von: stab, nach: LEHR.luecke }
    }
  }

  const alleKalt = imKern.length >= 2 && imKern.every((p) => P[p]!.wert === 1)
  if (alleKalt && luecke?.teil === 'stab' && luecke.wert === 1 && s.handgriffe > 0) {
    return { text: 'Dreh den Stab in der Lücke auf 4: Tipp ihn an und wähl die 4. Uran unter 4 wirkt durch ihn hindurch, dann heben sich beide jede Runde um 1. Bei 4 ist er dicht, sie fallen auf 1, verbrauchen Brennstoff und fangen von vorn an.', von: LEHR.luecke, nach: LEHR.luecke, wert: 4 }
  }

  const ecke = B.turbinen[0] ?? []
  const elek = ecke.find((p) => P[p]?.teil === 'elektrizitaet')
  const dampf = ecke.filter((p) => P[p]?.teil === 'wasser' && P[p]!.wert >= 2)
  const freiesUfer = P.findIndex((z, p) => z === null && B.ufer[p] && offeneNachbarn(B, p).every((q) => P[q]?.teil !== 'uran'))

  const leer = ecke.find((p) => P[p] === null && uran.some((u) => offeneNachbarn(B, u).includes(p)))
  if (leer !== undefined) {
    const amUfer = P.findIndex((z, p) => z?.teil === 'wasser' && B.ufer[p] && z.wert === 1 && !ecke.includes(p))
    if (amUfer >= 0 && geht(s, amUfer, leer)) return { text: 'Jetzt trag das Wasser vom Ufer an die Turbine, auf den leuchtenden Platz.', von: amUfer, nach: leer }
    if (amUfer < 0 && freiesUfer >= 0 && geht(s, 'fluss', freiesUfer) && s.fluss.schwarz === 0) {
      return { text: 'An der Turbine fehlt Wasser. Hol es aus dem Fluss: Wasser kommt immer erst ans Ufer, in die unterste Reihe.', von: 'fluss', nach: freiesUfer }
    }
  }

  if (s.stats.lieferungen > 0 && s.rundenInSchicht >= 3 && s.stats.schichtBuch.length === 0 && darfUebergeben(s).ok) {
    return { text: 'Gute Schicht. Übergib jetzt, dann gehört dir die Schichtkasse. Genosse Wassili fährt eine Runde, ohne etwas anzufassen, und behält, was sie bringt.', knopf: 'uebergabe' }
  }

  if (s.stats.lieferungen > 0) return { text: 'Die Elektrizität zieht jeden Verbraucher daneben, der weniger zeigt, um 1 hoch. Das bringt so viele Rubel, wie der Verbraucher danach zeigt. Bekommt er weiter Strom, steigt er jede Runde und bringt mehr. Ohne Strom sinkt er wieder. Beende die Runde.', knopf: 'runde' }
  if (dampf.length > 0 && elek !== undefined) return { text: 'Dampf an der Turbine hebt den Elektrizitätswürfel um 1 je Dampf. Er liegt direkt neben zwei Verbrauchern im Netz. Zeigt er mehr als sie, zieht er sie hoch, und das bringt Rubel. Beende die Runde.', knopf: 'runde' }
  if (imKern.length >= 2) return { text: 'Beende die Runde. Wasser neben Uran wird jede Runde um 1 wärmer, bis es so warm ist wie das Uran. Ab 2 ist es Dampf.', knopf: 'runde' }
  return { text: 'Beende die Runde.', knopf: 'runde' }
}
