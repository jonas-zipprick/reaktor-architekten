import { offeneNachbarn } from '../game/brett.ts'
import { darfUebergeben, LEHR, mussUebergeben, rundeBeenden } from '../game/partie.ts'
import { ART_NAME, besterPlatz, freieNachbarn, verbunden } from '../game/runde.ts'
import type { Brett, GameState, Ort } from '../game/types.ts'
import { zielGrund, ziehe } from '../game/zuege.ts'

export interface Tipp {
  text: string
  von?: Ort
  nach?: Ort
  wert?: number
  knopf?: 'runde' | 'uebergabe'
}

/** Alles Wichtige kam einmal vor, Wassili hält sich ab jetzt heraus. */
export const istEingefuehrt = (s: GameState): boolean => verbunden(s) && s.stats.abbrand > 0 && s.stats.schichtBuch.length > 0

const geht = (s: GameState, von: Ort, nach: Ort) => s.handgriffe > 0 && zielGrund(s, von, nach) === null

const anTurbinePlatz = (b: Brett, p: number) => b.turbinen.some((e) => e.includes(p))

const verbraucherZahl = (s: GameState) => s.plaetze.filter((z) => z?.teil === 'netz').length

/** Die Vorschau zerstört keinen Verbraucher, der Kern bleibt, und ein Verbraucher bleibt an der Frequenz. */
function haeltVerbraucher(s: GameState): boolean {
  if (!verbunden(s) || !s.plaetze.some((z, p) => z?.teil === 'elektrizitaet' && anTurbinePlatz(s.brett, p))) return false
  const a = rundeBeenden({ ...s, log: [], kette: [] }, true, true, false)
  if (a.state.ende?.art === 'schmelze') return false
  return verbraucherZahl(a.state) === verbraucherZahl(s)
}

function rettung(s: GameState): Tipp | null {
  if (s.handgriffe <= 0 || haeltVerbraucher(s)) return null
  const leer = s.plaetze.flatMap((z, p) => (z === null ? [p] : []))
  const kunden = s.plaetze.flatMap((z, p) => (z?.teil === 'netz' ? [p] : []))
  const freq = s.plaetze.flatMap((z, p) => (z?.teil === 'elektrizitaet' ? [p] : []))
  const proben: { von: Ort; nach: number; text: string }[] = []
  for (const von of kunden) {
    for (const nach of leer) {
      proben.push({
        von,
        nach,
        text: 'Der Frequenzwürfel neben diesem Verbraucher fällt auf 1 und zerstört ihn. Trag den Verbraucher auf den leuchtenden Platz, neben einen Würfel, der zwischen 2 und 5 bleibt. Andere freie Plätze gehen auch.',
      })
    }
  }
  for (const von of freq) {
    for (const nach of leer) {
      proben.push({
        von,
        nach,
        text: 'Neben dem Verbraucher würde die Frequenz auf 1 fallen. Trag einen Frequenzwürfel auf den leuchtenden Platz, damit der Verbraucher einen Würfel von 2 bis 5 berührt. An der Turbine bleibt ein Würfel liegen.',
      })
    }
  }
  for (const nach of leer) {
    proben.push({
      von: 'vorrat',
      nach,
      text: 'Neben dem Verbraucher würde die Frequenz auf 1 fallen. Leg einen Frequenzwürfel auf den leuchtenden Platz, damit der Verbraucher einen Würfel von 2 bis 5 berührt.',
    })
  }
  for (const probe of proben) {
    if (!geht(s, probe.von, probe.nach)) continue
    const r = ziehe(s, { von: probe.von, nach: probe.nach })
    if (r.ok && haeltVerbraucher(r.state)) return { text: probe.text, von: probe.von, nach: probe.nach }
  }
  return null
}

function schritte(b: Brett, von: number, nach: number): number {
  if (von === nach) return 0
  const dist = Array(b.kern.length).fill(99)
  const q = [von]
  dist[von] = 0
  while (q.length) {
    const p = q.shift()!
    for (const n of offeneNachbarn(b, p)) if (dist[n] > dist[p] + 1) {
      dist[n] = dist[p] + 1
      q.push(n)
    }
  }
  return dist[nach]
}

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
  if (s.phase !== 'spiel') return null
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const staebe = P.flatMap((z, p) => (z?.teil === 'stab' ? [p] : []))
  if (mussUebergeben(s)) return { text: 'Keine Handgriffe mehr. Übergib die Schicht.', knopf: 'uebergabe' }
  if (s.handgriffe > 0 && s.kiste.uran > 0) {
    const platz = LEHR.uran.find((p) => P[p] === null && geht(s, 'kiste-uran', p))
    if (platz !== undefined) {
      const erstes = uran.length === 0
      return {
        text: erstes
          ? 'Auf dem Brett liegen nur die Verbraucher. Uran, Stäbe, Wasser und Frequenz legst du selbst, jeder Zug kostet einen Handgriff. Nimm ein Uran aus der Kiste und leg es auf den leuchtenden Platz im Kern.'
          : 'Noch ein Uran, ein Platz weiter. Dazwischen bleibt die Lücke. Über die Lücke wirken die beiden erst, wenn dort ein Stab liegt.',
        von: 'kiste-uran',
        nach: platz,
      }
    }
  }
  if (s.handgriffe > 0 && s.kiste.stab > 0 && uran.length >= 2) {
    const lueckeFrei = P[LEHR.luecke] === null && geht(s, 'kiste-stab', LEHR.luecke)
    const zweiter = LEHR.staebe.find((p) => p !== LEHR.luecke && P[p] === null && geht(s, 'kiste-stab', p))
    if (lueckeFrei) return { text: 'Nimm einen Stab aus der Kiste. Er beginnt auf 1 und lässt dann nichts durch. Leg ihn in die Lücke zwischen dem Uran, auf den leuchtenden Platz.', von: 'kiste-stab', nach: LEHR.luecke, wert: 1 }
    if (zweiter !== undefined) return { text: 'Der zweite Stab liegt noch in der Kiste. Leg ihn auf den leuchtenden Platz, auf 1. Dort versperrt er den Weg zur Frequenz nicht dauerhaft, du kannst ihn später wegtragen.', von: 'kiste-stab', nach: zweiter, wert: 1 }
  }
  if (schmilzt) {
    const offen = staebe.find((r) => P[r]!.wert > 1 && uran.some((u) => offeneNachbarn(B, r).includes(u)))
    if (offen !== undefined && s.handgriffe > 0) return { text: 'Ohne Eingriff schmilzt der Kern am Rundenende. Dreh den Stab auf 1, dann lässt er nichts mehr durch. Das verbundene Uran kühlt nicht ab, es steigt aber nicht weiter.', von: offen, nach: offen, wert: 1 }
  }

  const luecke = P[LEHR.luecke]
  if (uran.length >= 2 && luecke?.teil === 'stab' && luecke.wert === 1 && s.handgriffe > 0) {
    return { text: 'Das Uran liegt im Kern, mit einer Lücke dazwischen. Der Stab in der Lücke steht auf 1 und lässt nichts durch. Dreh ihn auf 4: Tipp ihn an und wähl die 4. Uran unter 4 wirkt durch ihn hindurch und hebt das andere. Verbundenes Uran kühlt nicht ab. Auf 4 steigt das Paar deshalb bis 4 und bleibt stehen. Jedes Uran mit Impuls zählt für den Brennstoff.', von: LEHR.luecke, nach: LEHR.luecke, wert: 4 }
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

  if (s.stats.lieferungen > 0 || verbunden(s)) {
    const halt = rettung(s)
    if (halt) return halt
  }

  const turbineFreq = P.findIndex((z, p) => z?.teil === 'elektrizitaet' && B.turbinen.some((e) => e.includes(p)))
  if (turbineFreq < 0 && s.vorrat.netz + s.lager.frequenz.length > 0) {
    const platz = B.turbinen.flat().find((p) => P[p] === null && geht(s, 'vorrat', p))
    if (platz !== undefined) return { text: 'An der Turbine liegt noch kein Frequenzwürfel. Leg einen aus dem Vorrat auf den leuchtenden Turbinenplatz. Er startet bei 1. Ein Frequenzwürfel daneben ändert das nicht. Berührt er einen Verbraucher, übernimmt er dessen Zahl.', von: 'vorrat', nach: platz }
  }
  if (!verbunden(s) && turbineFreq >= 0) {
    const kunden = P.flatMap((z, p) => (z?.teil === 'netz' ? [p] : []))
    const freq = P.flatMap((z, p) => (z?.teil === 'elektrizitaet' ? [p] : []))
    const geladen = (p: number) => P[p]?.teil === 'elektrizitaet' && P[p]!.wert >= 2
    const sicher = (p: number) => geladen(p) && P[p]!.wert < 6
    const nah = (p: number) => Math.min(...kunden.map((k) => schritte(B, p, k)))
    const vorn = Math.min(...freq.map(nah))
    const aufWeg = (p: number) => freq.some((f) => kunden.some((k) => schritte(B, f, p) + schritte(B, p, k) === schritte(B, f, k)))
    const sperre = P.findIndex((z, p) => z?.teil === 'stab' && p !== LEHR.luecke && aufWeg(p))
    if (sperre >= 0 && s.handgriffe > 0) {
      const weg = [23, 22, 11, 17, 12, 24].find((p) => P[p] === null && !aufWeg(p) && geht(s, sperre, p))
      if (weg !== undefined) return { text: 'Der zweite Stab liegt im Weg. Trag ihn auf den leuchtenden Platz, dann kann die Frequenz weiter.', von: sperre, nach: weg }
    }
    if (freq.length > 0 && freq.every((f) => P[f]!.wert >= 6) && s.handgriffe > 0) {
      const allein = freq.find((f) => P[f]!.wert <= 5 && freq.every((g) => g === f || !offeneNachbarn(B, f).includes(g)))
      if (allein !== undefined) {
        const an = P.findIndex((z, p) => z === null && freq.some((g) => g !== allein && offeneNachbarn(B, p).includes(g)) && geht(s, allein, p))
        if (an >= 0) return { text: 'Die Kette steht auf 6. Trag den Würfel mit 3 daneben. Ein neuer Würfel daneben startet bei 1 und würde einen Verbraucher zerstören, der ihn berührt. Hebt die Turbine die Kette, läuft die Welle schon vor den Verbrauchern.', von: allein, nach: an }
      }
      const frei = P.findIndex((z, p) => z === null && freq.every((g) => !offeneNachbarn(B, p).includes(g)) && !kunden.some((k) => offeneNachbarn(B, p).includes(k)))
      if (allein === undefined && frei >= 0 && s.vorrat.netz + s.lager.frequenz.length > 0 && geht(s, 'vorrat', frei)) {
        return { text: 'Die Frequenz steht auf 6. Leg einen neuen Würfel abseits der Kette. Er startet bei 1. Ein Frequenzwürfel daneben ändert das nicht.', von: 'vorrat', nach: frei }
      }
    }
    const haengtAnTurbine = (orte: number[]) => {
      const start = orte.filter((p) => anTurbinePlatz(B, p))
      if (!start.length) return false
      const gesehen = new Set(start)
      const offen = [...start]
      while (offen.length) {
        const p = offen.pop()!
        for (const n of offeneNachbarn(B, p)) if (orte.includes(n) && !gesehen.has(n)) {
          gesehen.add(n)
          offen.push(n)
        }
      }
      return orte.every((p) => gesehen.has(p))
    }
    const halten = (von: number, nach: number) => haengtAnTurbine(freq.filter((g) => g !== von).concat(nach))
    const ziel = P.findIndex((z, p) => z === null && nah(p) < vorn && freq.some((f) => sicher(f) && geht(s, f, p) && halten(f, p)))
    if (ziel >= 0) {
      const von = freq.find((f) => sicher(f) && geht(s, f, ziel) && halten(f, ziel))
      if (von !== undefined) return { text: 'Trag einen Frequenzwürfel von 2 bis 5 näher an die Verbraucher, auf den leuchtenden Platz. Ein Würfel unter 2 oder auf 6 würde sie zerstören. An der Turbine bleibt ein Würfel liegen. Andere Wege gehen auch.', von, nach: ziel }
    }
    const startwert = (p: number) => {
      const werte = offeneNachbarn(B, p).flatMap((q) => (P[q]?.teil === 'netz' ? [P[q]!.wert] : []))
      return werte.length ? Math.max(...werte) : 1
    }
    const anschluss = P.flatMap((z, p) => (z === null && kunden.some((k) => offeneNachbarn(B, p).includes(k)) && startwert(p) >= 2 && startwert(p) <= 5 && geht(s, 'vorrat', p) ? [p] : [])).sort((a, c) => a - c)[0]
    if (anschluss !== undefined && s.vorrat.netz + s.lager.frequenz.length > 0) {
      return { text: 'Leg einen Frequenzwürfel direkt neben einen Verbraucher. Er übernimmt dessen Zahl, bei mehreren die höchste. Ein Würfel von 2 bis 5 neben dem Verbraucher zerstört ihn nicht. Ein Frequenzwürfel daneben ändert den Startwert nicht.', von: 'vorrat', nach: anschluss }
    }
    const frei = freq.some((f) => P[f]!.wert < 2)
      ? []
      : P.flatMap((z, p) => (z === null && haengtAnTurbine(freq.concat(p)) && startwert(p) >= 2 && startwert(p) <= 5 && (nah(p) <= vorn || freq.some((f) => nah(f) === vorn && offeneNachbarn(B, p).includes(f))) && freq.some((f) => sicher(f) && offeneNachbarn(B, p).includes(f)) && freq.every((f) => !offeneNachbarn(B, p).includes(f) || P[f]!.wert < 6) ? [p] : []))
    const naechster = frei.sort((a, c) => nah(a) - nah(c) || a - c)[0]
    if (naechster !== undefined && s.vorrat.netz + s.lager.frequenz.length > 0 && geht(s, 'vorrat', naechster)) {
      return { text: 'Die Verbraucher sind weiter weg als ein Würfel. Leg einen neuen Frequenzwürfel an die Kette. Er startet bei 1. Berührt er dabei einen Verbraucher, übernimmt er dessen Zahl, sonst bleibt er bei 1. Neben einen Verbraucher mit 1 oder 6 darf er nicht. Der leuchtende Platz ist ein möglicher Weg, andere freie Plätze gehen auch.', von: 'vorrat', nach: naechster }
    }
    return { text: 'Beende die Runde. Hebt die Turbine einen Frequenzwürfel, läuft davon zuerst eine Welle. Danach senkt ein Verbraucher die Frequenz insgesamt um 1, nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste. Gleiche Werte ändern nichts. Er hebt sie nie. Davon läuft eine zweite Welle. Neben einen Verbraucher darf nur ein Würfel von 2 bis 5.', knopf: 'runde' }
  }

  if (verbunden(s) && turbineFreq < 0 && s.handgriffe > 0) {
    const freq = P.flatMap((z, p) => (z?.teil === 'elektrizitaet' ? [p] : []))
    const zurueck = P.findIndex((z, p) => z === null && anTurbinePlatz(B, p))
    const von = freq.find((f) => P[f]!.wert >= 2 && P[f]!.wert < 6 && zurueck >= 0 && geht(s, f, zurueck) && freq.some((g) => g !== f && offeneNachbarn(B, zurueck).includes(g)))
    if (von !== undefined && zurueck >= 0) return { text: 'An der Turbine fehlt ein Frequenzwürfel. Trag einen Würfel von 2 bis 5 zurück, damit der Dampf die Kette wieder hebt.', von, nach: zurueck }
    if (zurueck >= 0 && s.vorrat.netz + s.lager.frequenz.length > 0 && geht(s, 'vorrat', zurueck)) return { text: 'Leg einen Frequenzwürfel zurück an die Turbine. Er startet bei 1. Berührt er einen Verbraucher, übernimmt er dessen Zahl, sonst bleibt er bei 1.', von: 'vorrat', nach: zurueck }
  }

  if (s.stats.lieferungen > 0 && s.rundenInSchicht >= 3 && s.stats.schichtBuch.length === 0 && darfUebergeben(s).ok) {
    return { text: 'Gute Schicht. Übergib jetzt, dann gehört dir die Schichtkasse. Genosse Wassili fährt eine Runde, ohne etwas anzufassen, und behält, was sie bringt.', knopf: 'uebergabe' }
  }

  if (verbunden(s) && s.stats.lieferungen > 0) return { text: 'Hebt die Turbine die Frequenz, läuft zuerst eine Welle. Danach würfeln angeschlossene Verbraucher und senken die Frequenz insgesamt um 1, aber nur wenn der Verbraucher mindestens eins niedriger ist. Berührt einer mehrere höhere Würfel, sinkt nur der höchste. Gleiche Werte ändern nichts. Sie heben ihn nie. Nur wer einen Würfel senkt, zahlt. Davon läuft eine zweite Welle. Steht danach ein berührter Würfel auf 1 oder 6, ist der Verbraucher zerstört. Halte die Frequenz dazwischen. Beende die Runde.', knopf: 'runde' }
  if (dampf.length > 0) return { text: 'Dampf an der Turbine gibt Wärme ab und hebt die Frequenz, wenn ein Frequenzwürfel auf einem der drei Turbinenplätze liegt und noch unter 6 steht. Ein Würfel daneben steigt dadurch nicht, aber die Erhöhung läuft danach als Welle weiter. Ohne Anschluss wird kein Dampf verbraucht. Beende die Runde.', knopf: 'runde' }
  if (uran.length >= 2) return { text: 'Beende die Runde. Uran hebt berührtes Wasser bis auf den eigenen Wert, aber nur wenn das Uran höher ist als das Wasser. Uran 1 hebt Wasser 1 nicht. Liegen mehrere Wasser daneben, verteilt sich die Erhöhung. Danach läuft die Änderung durch das Wasser weiter. Ab 2 ist es Dampf. „Gleich“ zeigt, welche Würfel steigen oder fallen.', knopf: 'runde' }
  return { text: 'Beende die Runde.', knopf: 'runde' }
}
