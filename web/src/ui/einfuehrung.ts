import { offeneNachbarn } from '../game/brett.ts'
import { darfUebergeben, LEHR, mussUebergeben } from '../game/partie.ts'
import { ART_NAME, besterPlatz, freieNachbarn, verbunden } from '../game/runde.ts'
import type { GameState, Ort } from '../game/types.ts'
import { zielGrund } from '../game/zuege.ts'

export interface Tipp {
  text: string
  von?: Ort
  nach?: Ort
  wert?: number
  knopf?: 'runde' | 'uebergabe'
}

/** Alles Wichtige kam einmal vor, Wassili hält sich ab jetzt heraus. */
export const istEingefuehrt = (s: GameState): boolean => verbunden(s) && s.stats.abbrand > 0 && s.stats.schichtBuch.length > 0

const geht = (s: GameState, von: Ort, nach: Ort) => (s.phase === 'aufbau' || s.handgriffe > 0) && zielGrund(s, von, nach) === null

export function tipp(s: GameState, schmilzt = false): Tipp | null {
  if (s.szenario !== 'lehre') return null
  if (s.phase === 'platzieren') {
    const o = s.offen[0]
    if (!o) return null
    const kand = freieNachbarn(s, o.von)
    const ziel = besterPlatz(s, o, kand)
    return { text: `${ART_NAME[o.art]} fällt daneben. Tipp einen leuchtenden Platz.`, nach: ziel }
  }
  const B = s.brett
  const P = s.plaetze
  if (s.phase === 'aufbau') {
    if (s.kiste.uran === 0 && s.kiste.stab === 0) return null
    const ziel = LEHR.uran.find((p) => P[p] === null)
    if (ziel !== undefined && s.kiste.uran > 0 && geht(s, 'kiste-uran', ziel)) {
      return ziel === LEHR.uran[0]
        ? { text: 'Leg zuerst das Lager an. Trag ein Uran auf den leuchtenden Platz im Reaktorkern. Zwei Uran direkt nebeneinander würden sich jede Runde weiter hochschaukeln.', von: 'kiste-uran', nach: ziel }
        : { text: 'Noch ein Uran, ein Platz weiter. Dazwischen bleibt die Lücke. Über die Lücke wirken die beiden nicht.', von: 'kiste-uran', nach: ziel }
    }
    if (P[LEHR.luecke] === null && s.kiste.stab > 0 && geht(s, 'kiste-stab', LEHR.luecke)) {
      return { text: 'Trag einen Stab in die Lücke. Auf 1 lässt er nichts durch. Der zweite Stab darf auf einen freien Platz, der kein Uran berührt.', von: 'kiste-stab', nach: LEHR.luecke, wert: 1 }
    }
    if (s.kiste.stab > 0) {
      const frei = P.findIndex((z, p) => z === null && offeneNachbarn(B, p).every((q) => P[q]?.teil !== 'uran') && !B.ufer[p])
      if (frei >= 0 && geht(s, 'kiste-stab', frei)) return { text: 'Der zweite Stab kommt auf einen ruhigen Platz. Dann fährst du die Anlage an.', von: 'kiste-stab', nach: frei, wert: 1 }
    }
    return null
  }
  if (s.phase !== 'spiel') return null
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const staebe = P.flatMap((z, p) => (z?.teil === 'stab' ? [p] : []))
  if (mussUebergeben(s)) return { text: 'Keine Handgriffe mehr. Übergib die Schicht.', knopf: 'uebergabe' }
  if (schmilzt) {
    const offen = staebe.find((r) => P[r]!.wert > 1 && uran.some((u) => offeneNachbarn(B, r).includes(u)))
    if (offen !== undefined && s.handgriffe > 0) return { text: 'Ohne Eingriff schmilzt der Kern am Rundenende. Dreh den Stab auf 1, dann lässt er nichts mehr durch. Uran ohne Impuls kühlt danach ab.', von: offen, nach: offen, wert: 1 }
  }

  const luecke = P[LEHR.luecke]
  if (uran.length >= 2 && luecke?.teil === 'stab' && luecke.wert === 1 && s.handgriffe > 0) {
    return { text: 'Dreh den Stab in der Lücke auf 4: Tipp ihn an und wähl die 4. Uran unter 4 wirkt durch ihn hindurch und hebt das andere. Ohne Impuls kühlt Uran um 1. Auf 4 bleibt ein Paar deshalb im Wechsel, und jedes Uran mit Impuls zählt für den Brennstoff.', von: LEHR.luecke, nach: LEHR.luecke, wert: 4 }
  }

  const ecke = B.turbinen[0] ?? []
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

  const turbineFreq = P.findIndex((z, p) => z?.teil === 'elektrizitaet' && B.turbinen.some((e) => e.includes(p) || offeneNachbarn(B, p).some((q) => e.includes(q))))
  const dampfDa = B.turbinen.some((e) => e.some((p) => P[p]?.teil === 'wasser' && P[p]!.wert >= 2))
  if (!verbunden(s) && dampfDa && turbineFreq >= 0 && P[17] === null && geht(s, turbineFreq, 17)) {
    return { text: 'Dampf ist da. Trag den Frequenzwürfel von der Turbine auf den leuchtenden Platz. Er berührt dann die Turbine und einen Verbraucher. Ein neuer Würfel beginnt bei 1 und würde den Verbraucher zerstören, deshalb nimmst du den Würfel, der schon Strom hat.', von: turbineFreq, nach: 17 }
  }
  if (!verbunden(s) && dampfDa && P[16] === null && s.vorrat.netz + s.lager.frequenz.length > 0 && geht(s, 'vorrat', 16)) {
    return { text: 'Leg einen neuen Frequenzwürfel zurück an die Turbine. Er beginnt bei 1. Der Dampf hebt ihn, und die beiden Frequenzwürfel gleichen sich an, wenn sie weit genug auseinanderliegen.', von: 'vorrat', nach: 16 }
  }

  if (s.stats.lieferungen > 0 && s.rundenInSchicht >= 3 && s.stats.schichtBuch.length === 0 && darfUebergeben(s).ok) {
    return { text: 'Gute Schicht. Übergib jetzt, dann gehört dir die Schichtkasse. Genosse Wassili fährt eine Runde, ohne etwas anzufassen, und behält, was sie bringt.', knopf: 'uebergabe' }
  }

  if (verbunden(s) && s.stats.lieferungen > 0) return { text: 'Angeschlossene Verbraucher würfeln. Nur wer Leistung bekommt, zahlt. Jeder zieht einen Punkt vom höchsten Frequenzwürfel daneben. Steht danach ein berührter Würfel auf 1 oder 6, ist der Verbraucher zerstört. Halte die Frequenz dazwischen. Beende die Runde.', knopf: 'runde' }
  if (dampf.length > 0) return { text: 'Dampf an der Turbine gibt Wärme ab und hebt die Frequenz, wenn ein Frequenzwürfel die Turbine berührt und noch unter 6 steht. Ohne Anschluss wird kein Dampf verbraucht. Beende die Runde.', knopf: 'runde' }
  if (uran.length >= 2) return { text: 'Beende die Runde. Wasser neben Uran geht um 1 auf das Uran zu. Ab 2 ist es Dampf. „Gleich“ zeigt, welche Würfel steigen oder fallen.', knopf: 'runde' }
  return { text: 'Beende die Runde.', knopf: 'runde' }
}
