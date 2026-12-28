import { nachbarn, offeneNachbarn, stabHaelt, uranWirkt, warmeNachbarn } from './brett.ts'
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

export const trafos = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'trafo' ? [p] : []))

export const ART_NAME: Record<OffenArt, string> = {
  waerme: 'Wärme',
  spaltprodukt: 'Spaltprodukt',
  kabelbrand: 'Kabelbrand',
  kesselstein: 'Kesselstein',
  netzfehler: 'Netzfehler',
}

/** Freie Plätze, auf die ein Chip von p aus fallen darf: direkt daneben, über eine offene Kante. */
export const freieNachbarn = (s: GameState, p: number): number[] => offeneNachbarn(s.brett, p).filter((q) => s.plaetze[q] === null)

/** Der Elektrizitätswürfel an einer Turbine, der steigt: der niedrigste, bei Gleichstand der am Trafo, sonst der weiter oben links. */
export function steigenderWuerfel(s: GameState, ecke: number[]): number | null {
  const am = new Set(trafos(s).flatMap((t) => offeneNachbarn(s.brett, t)))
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

/** 2. Netz: Jeder Trafo will einen Elektrizitätswürfel, der mindestens die Netzlast zeigt. */
function netz(s: GameState, pr: Protokoll): void {
  const b = s.balance
  const N = s.netzlast
  const zeilen: Zeile[] = []
  const orte: number[] = []
  const treffer: number[] = []
  for (const t of trafos(s)) {
    const am = offeneNachbarn(s.brett, t).filter((p) => istElek(s.plaetze[p]))
    if (am.length === 0 && !s.amNetz.includes(t)) continue
    orte.push(t, ...am)
    for (const p of am) {
      const e = s.plaetze[p] as Stueck
      if (e.wert >= N + b.ueberspannungAb) {
        zeilen.push({ text: `Überspannung: ${e.wert} am Trafo bei Netzlast ${N}. Der Würfel fällt auf 1, ein Netzfehler fällt daneben.`, ton: 'schlimm' })
        merke(s, `Überspannung am Trafo, ${e.wert} bei Netzlast ${N}.`)
        e.wert = 1
        s.offen.push({ art: 'netzfehler', von: t })
        s.stats.ueberspannung += 1
        treffer.push(p)
      }
    }
    const kann = am.filter((p) => s.plaetze[p]!.wert >= Math.max(b.syncSchwelle, N)).sort((x, y) => s.plaetze[y]!.wert - s.plaetze[x]!.wert || x - y)
    if (kann.length > 0) {
      const e = s.plaetze[kann[0]] as Stueck
      e.wert -= 1
      const trafo = s.plaetze[t] as Stueck
      if (e.verseucht && !trafo.verseucht) trafo.verseucht = true
      s.schichtkasse += N
      s.players[s.aktiv].strom += N
      s.stats.strom += N
      s.stats.lieferungen += 1
      zeilen.push({ text: `Trafo liefert ${N} Strom: +${N} Rubel. Die Elektrizität sinkt auf ${e.wert}.`, ton: 'gut' })
      if (!s.amNetz.includes(t)) {
        s.amNetz.push(t)
        if (s.stats.anfahrRunde === 0) {
          s.stats.anfahrRunde = s.runde
          s.schichtkasse += b.anfahrPraemie
          zeilen.push({ text: `Am Netz! Anfahrprämie: +${b.anfahrPraemie} Rubel.`, ton: 'gut' })
        } else zeilen.push({ text: 'Ein weiterer Trafo hängt jetzt am Netz.', ton: 'gut' })
      }
    } else if (s.amNetz.includes(t)) {
      s.schichtkasse -= N
      s.stats.blackout += 1
      treffer.push(t)
      zeilen.push({ text: `Blackout: Am Trafo zeigt kein Würfel ${Math.max(b.syncSchwelle, N)}. −${N} Rubel.`, ton: 'schlimm' })
    }
  }
  pr.schritt('Netz', zeilen, orte, treffer)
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
 * Liegende Wärme hebt das kälteste Wasser daneben um 1 und ist verbraucht.
 * Uran hebt Uran: direkt daneben, oder über einen Stab, den beide berühren, wenn es weniger zeigt als er. Ein Stab daneben hält Uran auf, das so viel oder mehr zeigt wie er.
 */
function kern(s: GameState, pr: Protokoll): void {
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

  let waerme = 0
  vorher.forEach((z, p) => {
    if (z?.teil !== 'waerme') return
    const ziel = offeneNachbarn(b, p)
      .filter((q) => istWasser(s.plaetze[q]) && s.plaetze[q]!.wert < 6)
      .sort((x, y) => s.plaetze[x]!.wert - s.plaetze[y]!.wert || x - y)[0]
    if (ziel === undefined) return
    s.plaetze[ziel]!.wert += 1
    s.plaetze[p] = null
    orte.push(p, ziel)
    waerme++
  })
  if (waerme) zeilen.push({ text: `${waerme} Wärme ${waerme === 1 ? 'geht' : 'gehen'} ins Wasser daneben.`, ton: 'info' })

  // Kesselstein: Schmutziges Wasser hinterlässt beim ersten Kochen einen schwarzen Chip.
  s.plaetze.forEach((z, p) => {
    if (!istWasser(z) || !z.schmutzig || z.wert < 2) return
    z.schmutzig = false
    s.offen.push({ art: 'kesselstein', von: p })
    treffer.push(p)
    zeilen.push({ text: 'Schmutziges Wasser kocht: Kesselstein fällt daneben.', ton: 'warn' })
  })

  vorher.forEach((z, p) => {
    if (!istUran(z)) return
    const heber = uranWirkt(b, vorher, p).length
    const gebremst = stabHaelt(b, vorher, p)
    const u = s.plaetze[p] as Stueck
    if (heber > 0 && !gebremst) {
      const neu = z.wert + heber
      u.wert = Math.min(6, neu)
      orte.push(p)
      if (neu > 6) {
        for (let i = 0; i < neu - 6; i++) s.offen.push({ art: 'waerme', von: p })
        treffer.push(p)
        zeilen.push({ text: `Uran will auf ${neu}: ${neu - 6} Wärme ${neu - 6 === 1 ? 'fällt' : 'fallen'} daneben.`, ton: 'schlimm' })
        merke(s, `Uran wollte auf ${neu}, ${neu - 6} Wärme fielen daneben.`)
      }
      if (u.wert === 6) {
        s.offen.push({ art: 'spaltprodukt', von: p })
        s.stats.spaltprodukte += 1
        treffer.push(p)
        zeilen.push({ text: 'Uran steht auf 6: Ein Spaltprodukt fällt daneben.', ton: 'warn' })
        merke(s, 'Uran stand auf 6 und warf ein Spaltprodukt ab.')
      }
    } else if (z.wert > 1) {
      u.wert = 1
      orte.push(p)
      if (z.wert >= s.balance.absturzAb) {
        s.offen.push({ art: 'spaltprodukt', von: p })
        s.stats.spaltprodukte += 1
        treffer.push(p)
        zeilen.push({ text: `Uran fällt von ${z.wert} auf 1: Ein Spaltprodukt fällt daneben.`, ton: 'warn' })
        merke(s, `Uran fiel von ${z.wert} auf 1 und warf ein Spaltprodukt ab.`)
      }
    }
  })
  const steigt = s.plaetze.filter((z, p) => istUran(z) && istUran(vorher[p]) && z.wert > vorher[p]!.wert).length
  if (steigt) zeilen.unshift({ text: `${steigt} Uran ${steigt === 1 ? 'steigt' : 'steigen'}.`, ton: 'info' })

  pr.schritt('Kern', zeilen, orte, treffer)
}

/** Bewertet einen freien Platz für einen herabfallenden Chip: viel Luft drumherum, nicht am Trafo. Für Bots und Wassili. */
export function besterPlatz(s: GameState, o: Offen, kandidaten: number[]): number {
  const t = new Set(trafos(s).flatMap((p) => nachbarn(s.brett, p)))
  const wert = (q: number) => {
    let w = freieNachbarn(s, q).length * 2
    if (o.art === 'waerme') w += offeneNachbarn(s.brett, q).filter((x) => istWasser(s.plaetze[x])).length * 3
    if (t.has(q)) w -= 3
    if (offeneNachbarn(s.brett, q).some((x) => istUran(s.plaetze[x]))) w -= o.art === 'spaltprodukt' ? 0 : 2
    // Spaltprodukte bleiben lieber im Kern, dort hält der Rand die Verseuchung.
    if (o.art === 'spaltprodukt' && s.brett.kern[o.von]) w += s.brett.kern[q] ? 4 : 0
    if (s.brett.ufer[q]) w -= 1
    return w
  }
  return kandidaten.slice().sort((a, b) => wert(b) - wert(a) || a - b)[0]
}

/** Legt den ersten offenen Chip auf „wahl“, oder auf den besten Platz, wenn keine Wahl gegeben ist. */
export function legeOffen(s: GameState, wahl?: number): { ok: boolean; geschmolzen: number | null; grund?: string } {
  const o = s.offen[0]
  if (!o) return { ok: false, geschmolzen: null, grund: 'Nichts zu legen.' }
  const kand = freieNachbarn(s, o.von)
  if (wahl !== undefined && !kand.includes(wahl)) return { ok: false, geschmolzen: null, grund: 'Dahin fällt es nicht. Es muss direkt daneben liegen, ohne Wand dazwischen.' }
  s.offen.shift()
  const quelle = s.plaetze[o.von]
  if (kand.length === 0) {
    if (o.art === 'waerme' || o.art === 'spaltprodukt') {
      merke(s, `${ART_NAME[o.art]} fand keinen freien Platz.`)
      return { ok: true, geschmolzen: o.von }
    }
    if (o.art === 'kabelbrand' && quelle) {
      s.plaetze[o.von] = { teil: 'schwarz', wert: 0, verseucht: quelle.verseucht }
      s.log.push({ runde: s.runde, text: 'Kabelbrand ohne freien Platz: Der Elektrizitätswürfel verschmort.', ton: 'schlimm' })
    }
    return { ok: true, geschmolzen: null }
  }
  const q = wahl ?? besterPlatz(s, o, kand)
  s.plaetze[q] =
    o.art === 'waerme'
      ? { teil: 'waerme', wert: 0, verseucht: false }
      : { teil: 'schwarz', wert: 0, verseucht: o.art === 'spaltprodukt' || Boolean(quelle?.verseucht) }
  return { ok: true, geschmolzen: null }
}

/** Legt alles Offene, bei dem es nur einen Platz gibt oder keinen. Hält an, wenn gewählt werden muss oder der Kern schmilzt. */
export function legeEindeutige(s: GameState, auto: boolean): number | null {
  while (s.offen.length > 0) {
    const kand = freieNachbarn(s, s.offen[0].von)
    if (kand.length > 1 && !auto) return null
    const r = legeOffen(s)
    if (r.geschmolzen !== null) return r.geschmolzen
  }
  return null
}

/** Teil A des Rundenendes: Turbinen, Netz, Ufer, Wasser und Uran. Danach liegt in s.offen, was auf einen Platz muss. */
export function rundenEndeA(s0: GameState, leise: boolean): { state: GameState; steps: Step[] } {
  const s = cloneState(s0)
  s.offen = []
  const pr = new Protokoll(s, leise)
  turbinen(s, pr)
  netz(s, pr)
  ufer(s, pr)
  kern(s, pr)
  return { state: s, steps: pr.steps }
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
 * Teil B: Verseuchung breitet sich aus, der Fluss kostet, die Natur wirft ihre grünen Scheiben, die Verbraucher würfeln, die Netzlast folgt um 1.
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
  if (neu.size) {
    const trafo = [...neu].some((q) => s.plaetze[q]?.teil === 'trafo')
    pr.schritt('Verseuchung', [{ text: `Verseuchung breitet sich aus: ${neu.size} Teil${neu.size === 1 ? '' : 'e'} bekommen eine grüne Scheibe${trafo ? ', auch ein Trafo' : ''}.`, ton: 'warn' }], [...neu], trafo ? [...neu].filter((q) => s.plaetze[q]?.teil === 'trafo') : [])
  }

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

  verbraucherWuerfeln(s)
  const ziel = sofortlast(s)
  const vor = s.netzlast
  s.netzlast += Math.sign(ziel - s.netzlast)
  pr.schritt(
    'Verbraucher',
    [{ text: `Verbraucher würfeln ${s.verbraucher.join(', ')}: Sofortlast ${ziel}. ${s.netzlast === vor ? `Die Netzlast bleibt bei ${vor}.` : `Die Netzlast geht von ${vor} auf ${s.netzlast}.`}`, ton: 'info' }],
    [],
  )
  return { state: s, steps: pr.steps, verseucht }
}

export function verbraucherWuerfeln(s: GameState): void {
  s.verbraucher = Array.from({ length: s.balance.verbraucher }, () => nextInt(s, 6) + 1)
}

/** Durchschnitt der Verbraucherwürfel, gerundet. */
export const sofortlast = (s: GameState): number =>
  s.verbraucher.length ? Math.round(s.verbraucher.reduce((a, x) => a + x, 0) / s.verbraucher.length) : s.netzlast
