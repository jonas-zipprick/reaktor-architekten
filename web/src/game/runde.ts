import { offeneNachbarn, uranWirkt, warmeNachbarn } from './brett.ts'
import { nextInt } from './rng.ts'
import type { GameState, LogEntry, Offen, OffenArt, Step, Stueck } from './types.ts'
import { cloneState } from './zuege.ts'

/** Was ein Rundenende-Abschnitt hinterlässt. */
export interface Lauf {
  state: GameState
  steps: Step[]
  /** Platz, an dem der Kern geschmolzen ist. */
  geschmolzen: number | null
}

type Zeile = Step['zeilen'][number]

class Protokoll {
  steps: Step[] = []
  private s: GameState
  private leise: boolean
  constructor(s: GameState, leise: boolean) {
    this.s = s
    this.leise = leise
  }

  schritt(titel: string, zeilen: Zeile[], orte: number[], treffer: number[] = [], muenzen?: boolean[]): void {
    if (zeilen.length === 0) return
    for (const z of zeilen) this.log(z.text, z.ton)
    if (!this.leise) this.steps.push({ titel, zeilen, orte: [...new Set(orte)], treffer: [...new Set(treffer)], nachher: cloneState(this.s), ...(muenzen ? { muenzen } : {}) })
  }

  log(text: string, ton: LogEntry['ton']): void {
    this.s.log.push({ runde: this.s.runde, text, ton })
    if (this.s.log.length > 400) this.s.log.splice(0, this.s.log.length - 400)
  }
}

const merke = (s: GameState, text: string) => {
  s.kette.push(`Runde ${s.runde}: ${text}`)
  if (s.kette.length > 12) s.kette.splice(0, s.kette.length - 12)
}

const istWasser = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'wasser'
const istUran = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'uran'
const istElek = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'elektrizitaet'

/** Die Verbraucher im Netz. */
export const verbraucherOrte = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'netz' ? [p] : []))

/** Plätze direkt neben einem Verbraucher, über eine offene Kante. Dort zieht Elektrizität die Verbraucher hoch. */
export const amNetz = (s: GameState): Set<number> => new Set(verbraucherOrte(s).flatMap((v) => offeneNachbarn(s.brett, v)))

export const ART_NAME: Record<OffenArt, string> = {
  kabelbrand: 'Kabelbrand',
  kesselstein: 'Kesselstein',
}

/** Freie Plätze, auf die ein Chip von p aus fallen darf: direkt daneben, über eine offene Kante. */
export const freieNachbarn = (s: GameState, p: number): number[] => offeneNachbarn(s.brett, p).filter((q) => s.plaetze[q] === null)

/** Der Elektrizitätswürfel an einer Turbine, der steigt: der niedrigste, bei Gleichstand der am Netz, sonst der weiter oben links. */
export function steigenderWuerfel(s: GameState, ecke: number[]): number | null {
  const am = amNetz(s)
  const e = ecke.filter((p) => istElek(s.plaetze[p]))
  if (e.length === 0) return null
  return e.sort((a, b) => s.plaetze[a]!.wert - s.plaetze[b]!.wert || Number(am.has(b)) - Number(am.has(a)) || a - b)[0]
}

/** 1. Turbinen: Jeder Dampfwürfel an einer Turbine sinkt um 1 und hebt einen Elektrizitätswürfel an derselben Turbine um 1. */
function turbinen(s: GameState, pr: Protokoll): void {
  const zeilen: Zeile[] = []
  const orte: number[] = []
  const treffer: number[] = []
  for (const ecke of s.brett.turbinen) {
    const dampf = ecke.filter((p) => istWasser(s.plaetze[p]) && s.plaetze[p]!.wert >= 2)
    const ziel = steigenderWuerfel(s, ecke)
    if (dampf.length === 0 || ziel === null) continue
    const e = s.plaetze[ziel] as Stueck
    for (const p of dampf) {
      const d = s.plaetze[p] as Stueck
      d.wert -= 1
      if (d.verseucht && !e.verseucht) e.verseucht = true
    }
    const neu = e.wert + dampf.length
    e.wert = Math.min(6, neu)
    orte.push(...ecke)
    zeilen.push({ text: `Turbine: ${dampf.length} Dampf ${dampf.length === 1 ? 'sinkt' : 'sinken'} um 1, die Elektrizität steigt auf ${e.wert}.`, ton: 'gut' })
    if (neu > 6) {
      for (let i = 0; i < neu - 6; i++) s.offen.push({ art: 'kabelbrand', von: ziel })
      s.stats.kabelbrand += neu - 6
      treffer.push(ziel)
      zeilen.push({ text: `Kabelbrand: Die Elektrizität wollte auf ${neu}. ${neu - 6} schwarze${neu - 6 === 1 ? 'r Chip fällt' : ' Chips fallen'} daneben.`, ton: 'schlimm' })
      merke(s, `Kabelbrand an der Turbine, die Elektrizität wollte auf ${neu}.`)
    }
  }
  pr.schritt('Turbinen', zeilen, orte, treffer)
}

/**
 * 2. Netz: Elektrizität zieht jeden Verbraucher direkt daneben, der weniger zeigt, um 1 zu sich hoch und sinkt dabei um 1.
 * Hat ein Verbraucher mehrere Elektrizitätswürfel daneben, zieht ihn der höchste. Jeder Schritt bringt so viele Rubel, wie der Verbraucher danach zeigt.
 * Ein Verbraucher, den nichts hochzieht, sinkt um 1, nie unter 1.
 */
function netz(s: GameState, pr: Protokoll): void {
  const zeilen: Zeile[] = []
  const orte: number[] = []
  let rubel = 0
  let schritte = 0
  const hungrig: number[] = []
  for (const v of verbraucherOrte(s)) {
    const vz = s.plaetze[v] as Stueck
    const e = offeneNachbarn(s.brett, v)
      .filter((q) => istElek(s.plaetze[q]) && s.plaetze[q]!.wert > vz.wert)
      .sort((x, y) => s.plaetze[y]!.wert - s.plaetze[x]!.wert || x - y)[0]
    if (e === undefined) {
      if (vz.wert > 1) hungrig.push(v)
      continue
    }
    vz.wert += 1
    s.plaetze[e]!.wert -= 1
    rubel += vz.wert
    schritte += 1
    orte.push(v, e)
  }
  for (const v of hungrig) s.plaetze[v]!.wert -= 1
  if (hungrig.length) zeilen.push({ text: `${hungrig.length} Verbraucher ohne Strom ${hungrig.length === 1 ? 'sinkt' : 'sinken'} um 1.`, ton: 'info' })
  if (schritte === 0) {
    if (zeilen.length) pr.schritt('Netz', zeilen, hungrig)
    return
  }
  s.schichtkasse += rubel
  s.players[s.aktiv].strom += rubel
  s.stats.strom += rubel
  s.stats.lieferungen += schritte
  zeilen.unshift({ text: `Elektrizität zieht ${schritte === 1 ? 'einen Verbraucher' : `${schritte} Verbraucher`} um 1 hoch: +${rubel} Rubel.`, ton: 'gut' })
  if (s.stats.anfahrRunde === 0) {
    s.stats.anfahrRunde = s.runde
    s.schichtkasse += s.balance.anfahrPraemie
    zeilen.push({ text: `Am Netz! Anfahrprämie: +${s.balance.anfahrPraemie} Rubel.`, ton: 'gut' })
  }
  pr.schritt('Netz', zeilen, [...orte, ...hungrig])
}

/** 3. Ufer: Wasser in der untersten Reihe kühlt um 1. Verseuchtes Wasser lässt dabei eine grüne Scheibe in den Fluss. */
function ufer(s: GameState, pr: Protokoll): void {
  const orte: number[] = []
  let gruen = 0
  s.plaetze.forEach((z, p) => {
    if (!s.brett.ufer[p] || !istWasser(z) || z.wert <= 1) return
    z.wert -= 1
    orte.push(p)
    if (z.verseucht) {
      s.fluss.gruen += 1
      gruen += 1
    }
  })
  const zeilen: Zeile[] = orte.length ? [{ text: `Am Ufer kühlen ${orte.length} Wasser um 1 ab.`, ton: 'info' }] : []
  if (gruen) zeilen.push({ text: `${gruen} grüne Scheibe${gruen === 1 ? '' : 'n'} gelangen in den Fluss.`, ton: 'warn' })
  pr.schritt('Ufer', zeilen, orte)
}

/**
 * 4. Wasser und Uran. Alles geht vom Stand davor aus.
 * Wasser am Uran gleicht sich um 1 an das höchste Uran daneben an, nur über offene Kanten.
 * Anderes Wasser gleicht sich um 1 an Wasser daneben an, das 2 oder mehr abweicht, auch durch einen Wärmetauscher.
 * Uran hebt Uran: direkt daneben, oder über einen Stab, den beide berühren, wenn es weniger zeigt als er.
 * Was über 6 hinausginge, geht als Wärme ins kälteste Wasser daneben. Kann kein Wasser sie aufnehmen, gibt es einen Schadensmarker.
 * Gibt den Platz zurück, an dem der Kern schmilzt, oder null.
 */
function kern(s: GameState, pr: Protokoll): number | null {
  const b = s.brett
  const vorher = s.plaetze.map((z) => (z ? { ...z } : null))
  const zeilen: Zeile[] = []
  const orte: number[] = []
  const treffer: number[] = []

  let rauf = 0
  let runter = 0
  vorher.forEach((z, p) => {
    if (!istWasser(z)) return
    const uran = offeneNachbarn(b, p).filter((q) => istUran(vorher[q])).map((q) => vorher[q]!.wert)
    let d = 0
    if (uran.length) d = Math.sign(Math.max(...uran) - z.wert)
    else {
      const w = warmeNachbarn(b, p).filter((q) => istWasser(vorher[q])).map((q) => vorher[q]!.wert)
      d = (w.some((x) => x >= z.wert + 2) ? 1 : 0) - (w.some((x) => x <= z.wert - 2) ? 1 : 0)
    }
    if (d === 0) return
    s.plaetze[p]!.wert = Math.max(1, Math.min(6, z.wert + d))
    orte.push(p)
    if (d > 0) rauf++
    else runter++
  })
  if (rauf) zeilen.push({ text: `${rauf} Wasser ${rauf === 1 ? 'wird' : 'werden'} um 1 wärmer.`, ton: 'info' })
  if (runter) zeilen.push({ text: `${runter} Wasser ${runter === 1 ? 'kühlt' : 'kühlen'} um 1 ab.`, ton: 'info' })

  // Kesselstein: Schmutziges Wasser hinterlässt beim ersten Kochen einen schwarzen Chip.
  s.plaetze.forEach((z, p) => {
    if (!istWasser(z) || !z.schmutzig || z.wert < 2) return
    z.schmutzig = false
    s.offen.push({ art: 'kesselstein', von: p })
    treffer.push(p)
    zeilen.push({ text: 'Schmutziges Wasser kocht: Kesselstein fällt daneben.', ton: 'warn' })
  })

  let geschmolzen: number | null = null
  vorher.forEach((z, p) => {
    if (!istUran(z)) return
    const heber = uranWirkt(b, vorher, p).length
    const u = s.plaetze[p] as Stueck
    if (heber > 0) {
      const neu = z.wert + heber
      u.wert = Math.min(6, neu)
      orte.push(p)
      let schaden = 0
      for (let i = 0; i < neu - 6; i++) {
        const ziel = offeneNachbarn(b, p)
          .filter((q) => istWasser(s.plaetze[q]) && s.plaetze[q]!.wert < 6)
          .sort((x, y) => s.plaetze[x]!.wert - s.plaetze[y]!.wert || x - y)[0]
        if (ziel !== undefined) {
          s.plaetze[ziel]!.wert += 1
          orte.push(ziel)
        } else schaden++
      }
      if (neu > 6) {
        const ins = neu - 6 - schaden
        zeilen.push({ text: `Uran will auf ${neu}: ${ins ? `${ins} Wärme ${ins === 1 ? 'geht' : 'gehen'} ins Wasser daneben` : 'Kein Wasser daneben nimmt die Wärme auf'}${ins && schaden ? ', der Rest nicht' : ''}.`, ton: schaden ? 'schlimm' : 'warn' })
      }
      if (schaden) {
        s.schaden += schaden
        treffer.push(p)
        zeilen.push({ text: `${schaden} Schadensmarker. Jetzt ${s.schaden} von ${s.balance.schadenGrenze}.`, ton: 'schlimm' })
        merke(s, `Uran wollte auf ${neu}, kein Wasser nahm die Wärme auf: ${schaden} Schadensmarker.`)
        if (s.schaden >= s.balance.schadenGrenze && geschmolzen === null) geschmolzen = p
      }
      if (u.wert === 6) {
        s.stats.abbrand += 1
        zeilen.push({ text: 'Uran steht auf 6 und verbraucht Brennstoff.', ton: 'warn' })
      }
    } else if (z.wert > 1) {
      u.wert = 1
      orte.push(p)
      if (z.wert >= s.balance.absturzAb) {
        s.stats.abbrand += 1
        zeilen.push({ text: `Uran fällt von ${z.wert} auf 1 und verbraucht Brennstoff.`, ton: 'warn' })
        merke(s, `Uran fiel von ${z.wert} auf 1.`)
      }
    }
  })
  const steigt = s.plaetze.filter((z, p) => istUran(z) && istUran(vorher[p]) && z.wert > vorher[p]!.wert).length
  if (steigt) zeilen.unshift({ text: `${steigt} Uran ${steigt === 1 ? 'steigt' : 'steigen'}.`, ton: 'info' })

  pr.schritt('Kern', zeilen, orte, treffer)
  return geschmolzen
}

/** Bewertet einen freien Platz für einen herabfallenden Chip: viel Luft drumherum, nicht am Netz und nicht neben Uran. Für Bots und Wassili. */
export function besterPlatz(s: GameState, _o: Offen, kandidaten: number[]): number {
  const am = amNetz(s)
  const wert = (q: number) => {
    let w = freieNachbarn(s, q).length * 2
    if (am.has(q)) w -= 3
    if (offeneNachbarn(s.brett, q).some((x) => istUran(s.plaetze[x]))) w -= 2
    if (s.brett.ufer[q]) w -= 1
    return w
  }
  return kandidaten.slice().sort((a, b) => wert(b) - wert(a) || a - b)[0]
}

/** Legt den ersten offenen Chip auf „wahl“, oder auf den besten Platz, wenn keine Wahl gegeben ist. */
export function legeOffen(s: GameState, wahl?: number): { ok: boolean; grund?: string } {
  const o = s.offen[0]
  if (!o) return { ok: false, grund: 'Nichts zu legen.' }
  const kand = freieNachbarn(s, o.von)
  if (wahl !== undefined && !kand.includes(wahl)) return { ok: false, grund: 'Dahin fällt es nicht. Es muss direkt daneben liegen, ohne Wand dazwischen.' }
  s.offen.shift()
  const quelle = s.plaetze[o.von]
  if (kand.length === 0) {
    if (o.art === 'kabelbrand' && quelle) {
      s.plaetze[o.von] = { teil: 'schwarz', wert: 0, verseucht: quelle.verseucht }
      s.log.push({ runde: s.runde, text: 'Kabelbrand ohne freien Platz: Der Elektrizitätswürfel verschmort.', ton: 'schlimm' })
    }
    return { ok: true }
  }
  const q = wahl ?? besterPlatz(s, o, kand)
  s.plaetze[q] = { teil: 'schwarz', wert: 0, verseucht: Boolean(quelle?.verseucht) }
  return { ok: true }
}

/** Legt alles Offene, bei dem es nur einen Platz gibt oder keinen. Hält an, wenn gewählt werden muss. */
export function legeEindeutige(s: GameState, auto: boolean): void {
  while (s.offen.length > 0) {
    const kand = freieNachbarn(s, s.offen[0].von)
    if (kand.length > 1 && !auto) return
    legeOffen(s)
  }
}

/** Teil A des Rundenendes: Turbinen, Netz, Ufer, Wasser und Uran. Danach liegt in s.offen, was auf einen Platz muss. */
export function rundenEndeA(s0: GameState, leise: boolean): Lauf {
  const s = cloneState(s0)
  s.offen = []
  const pr = new Protokoll(s, leise)
  turbinen(s, pr)
  netz(s, pr)
  ufer(s, pr)
  const geschmolzen = kern(s, pr)
  return { state: s, steps: pr.steps, geschmolzen }
}

/** Grenze der Natur: Zeigen mehr als so viele geworfene grüne Scheiben Kopf, ist die Partie verloren. */
export const NATUR_GRENZE = 4

/** Wahrscheinlichkeit, dass n geworfene Scheiben mehr als NATUR_GRENZE Kopf zeigen. */
export function naturRisiko(n: number): number {
  if (n <= NATUR_GRENZE) return 0
  let k = 1
  let summe = 0
  for (let i = 0; i <= n; i++) {
    if (i > NATUR_GRENZE) summe += k
    k = (k * (n - i)) / (i + 1)
  }
  return summe / 2 ** n
}

/**
 * Teil B: Verseuchung breitet sich aus, der Fluss kostet, die Natur wirft ihre grünen Scheiben.
 * wurf = false lässt den Münzwurf aus, damit Vorschau und Bots das Ergebnis nicht vorher kennen.
 */
export function rundenEndeB(s0: GameState, leise: boolean, wurf = true): { state: GameState; steps: Step[]; verseucht: boolean } {
  const s = cloneState(s0)
  const pr = new Protokoll(s, leise)
  const b = s.brett

  const neu = new Set<number>()
  s.plaetze.forEach((z, p) => {
    if (!z || !(z.verseucht || z.teil === 'uran')) return
    for (const q of offeneNachbarn(b, p)) {
      const y = s.plaetze[q]
      if (!y || y.verseucht || y.teil === 'uran' || y.teil === 'stab' || y.teil === 'netz') continue
      // Der Rand des Reaktorkerns lässt Verseuchung nicht nach außen.
      if (b.kern[p] && !b.kern[q]) continue
      neu.add(q)
    }
  })
  for (const q of neu) s.plaetze[q]!.verseucht = true
  s.stats.verseucht = s.plaetze.filter((z) => z?.verseucht).length
  if (neu.size) pr.schritt('Verseuchung', [{ text: `Verseuchung breitet sich aus: ${neu.size} Teil${neu.size === 1 ? '' : 'e'} bekommen eine grüne Scheibe.`, ton: 'warn' }], [...neu])

  const dreck = s.fluss.schwarz + s.fluss.gruen
  const strafe = Math.floor(dreck / s.balance.flussStrafeJe)
  if (strafe > 0) {
    s.schichtkasse -= strafe
    s.stats.flussStrafen += strafe
    pr.schritt('Fluss', [{ text: `Der Fluss ist trüb (${dreck} Chips): −${strafe} Rubel.`, ton: 'warn' }], [])
  }

  let verseucht = false
  const n = s.fluss.gruen
  if (wurf && n > NATUR_GRENZE) {
    const muenzen = Array.from({ length: n }, () => nextInt(s, 2) === 1)
    const kopf = muenzen.filter(Boolean).length
    verseucht = kopf > NATUR_GRENZE
    const bild = muenzen.map((m) => (m ? '●' : '○')).join(' ')
    const text = verseucht
      ? `Die Natur wirft ${n} grüne Scheiben: ${bild}. ${kopf} zeigen Kopf, mehr als ${NATUR_GRENZE}. Die Gegend ist verseucht, die Partie ist verloren.`
      : `Die Natur wirft ${n} grüne Scheiben: ${bild}. ${kopf} zeigen Kopf, höchstens ${NATUR_GRENZE}. Noch einmal gut gegangen.`
    if (verseucht) merke(s, `Die Natur warf ${n} grüne Scheiben, ${kopf} zeigten Kopf.`)
    pr.schritt('Natur', [{ text, ton: verseucht ? 'schlimm' : 'warn' }], [], [], muenzen)
    if (verseucht) return { state: s, steps: pr.steps, verseucht }
  }

  return { state: s, steps: pr.steps, verseucht }
}
