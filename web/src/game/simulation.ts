import { kantenDerRichtung, RICHTUNG_FEST, RICHTUNGEN, RICHTUNG_TEXT, type Richtung } from './ausbreitung.ts'
import { offeneNachbarn } from './brett.ts'
import { neuerKontext, werteKante } from './interaktion.ts'
import { sendeNeutron, uranInRichtung } from './neutron.ts'
import { quellenInRichtung, schiesseTurbine, schiesseVerbraucher } from './schuss.ts'
import { sendeWaerme, waermeQuellen } from './teilchen.ts'
import { nextInt } from './rng.ts'
import type { GameState, Konto, LogEntry, Step, Stueck } from './types.ts'
import { cloneState } from './zuege.ts'

export interface Lauf {
  state: GameState
  steps: Step[]
  geschmolzen: number | null
  verseucht: boolean
  konten: Record<number, Konto>
  kanten: number
}

export interface TaktOpt {
  leise?: boolean
  wurf?: boolean
  /** Gewählte Richtung. Fehlt sie, gilt die Bürorichtung oder eine Richtung aus dem gespeicherten Zufall. */
  richtung?: Richtung
  /** Nur die eine Ausbreitungsrichtung, ohne Kühlung, Ufer und Abrechnung. */
  nurAusbreitung?: boolean
  abVerseuchung?: boolean
}

const istWasser = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'wasser'
const istFreq = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'elektrizitaet'

export const frequenzOrte = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'elektrizitaet' ? [p] : []))
export const verbraucherOrte = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'netz' ? [p] : []))

export function beruehrtTurbine(turbine: number, p: number, s: GameState): boolean {
  return p === turbine || offeneNachbarn(s.brett, turbine).includes(p)
}

class Laufbuch {
  steps: Step[] = []
  konten: Record<number, Konto> = {}
  private s: GameState
  private leise: boolean
  constructor(s: GameState, leise: boolean) {
    this.s = s
    this.leise = leise
  }
  konto(p: number, start: number): void {
    if (!this.konten[p]) this.konten[p] = { start, ende: start, teile: [] }
  }
  aendere(p: number, text: string, d: number): void {
    const z = this.s.plaetze[p]
    if (!z || d === 0) return
    this.konto(p, z.wert - d)
    this.konten[p].teile.push({ text, d })
    this.konten[p].ende = z.wert
  }
  schritt(schritt: Step): void {
    for (const z of schritt.zeilen) {
      this.s.log.push({ runde: this.s.runde, text: z.text, ton: z.ton })
      if (this.s.log.length > 400) this.s.log.splice(0, this.s.log.length - 400)
    }
    if (!this.leise) this.steps.push(schritt)
  }
}

export function waehleRichtung(s: GameState, vorgabe?: Richtung): Richtung {
  if (vorgabe) return vorgabe
  const fest = RICHTUNG_FEST[s.balance.richtungFest]
  if (fest) return fest
  return RICHTUNGEN[nextInt(s, RICHTUNGEN.length)]
}

/** Am Zugende würfelt jeder Verbraucher, bis ein Ergebnis niedriger ist als sein Wert, und behält dieses Ergebnis. Verbraucher 1 bleibt stehen. */
export function senkeVerbraucher(s: GameState): { ort: number; vorher: number; wuerfe: number[]; nachher: number }[] {
  const out: { ort: number; vorher: number; wuerfe: number[]; nachher: number }[] = []
  for (const p of verbraucherOrte(s)) {
    const kunde = s.plaetze[p]!
    const vorher = kunde.wert
    if (vorher <= s.balance.minWert) {
      out.push({ ort: p, vorher, wuerfe: [], nachher: vorher })
      continue
    }
    const wuerfe: number[] = []
    let wurf = 0
    do {
      wurf = 1 + nextInt(s, 6)
      wuerfe.push(wurf)
    } while (wurf >= vorher)
    kunde.wert = wurf
    out.push({ ort: p, vorher, wuerfe, nachher: kunde.wert })
  }
  return out
}

function schrittVon(s: GameState, titel: string, text: string, orte: number[], extra: Partial<Step> = {}): Step {
  return {
    titel,
    zeilen: text ? [{ text, ton: 'info' }] : [],
    orte,
    treffer: [],
    nachher: cloneState(s),
    ...extra,
  }
}

function phaseAusbreitung(s: GameState, buch: Laufbuch, richtung: Richtung, gestiegen: Set<number>, wasserTreffer: Set<number>, bezogen: Set<number>, gegeben: Set<number>): number {
  let kanten = 0
  const gesehen = new Set<string>()
  const kontext = neuerKontext()
  {
    const kantenPhase = kantenDerRichtung(s.brett.breite, s.brett.hoehe, richtung)
    buch.schritt(schrittVon(s, RICHTUNG_TEXT[richtung], `${RICHTUNG_TEXT[richtung]}.`, [], { richtung, phase: RICHTUNG_TEXT[richtung] }))
    for (const von of uranInRichtung(s, richtung)) {
      const zielVorher = new Map<number, number>()
      s.plaetze.forEach((z, p) => {
        if (z?.teil === 'uran') zielVorher.set(p, z.wert)
      })
      const schuss = sendeNeutron(s, von, richtung)
      if (!schuss) continue
      if (schuss.schaden) s.schaden += schuss.schaden
      if (schuss.nach !== null && (schuss.gestiegen || schuss.schaden)) {
        gestiegen.add(schuss.nach)
        const vorherWert = zielVorher.get(schuss.nach)
        const neu = s.plaetze[schuss.nach]?.wert
        if (vorherWert !== undefined && neu !== undefined && neu !== vorherWert) buch.aendere(schuss.nach, schuss.text, neu - vorherWert)
      }
      buch.schritt({
        titel: 'Neutron',
        zeilen: schuss.text.split('\n').map((text) => ({ text, ton: schuss.schaden ? 'schlimm' as const : 'info' as const })),
        orte: schuss.linie,
        treffer: schuss.schaden && schuss.nach !== null ? [schuss.nach] : [],
        nachher: cloneState(s),
        wirkungen: schuss.nach === null ? [] : [{ von, nach: schuss.nach, art: 'uran' }],
        konten: structuredClone(buch.konten),
        richtung,
        phase: RICHTUNG_TEXT[richtung],
        linie: schuss.nach !== null || schuss.text.includes('hält das Neutron auf') ? schuss.linie : undefined,
        paar: [von, schuss.nach ?? schuss.stab ?? von],
      })
    }
    for (const von of waermeQuellen(s, richtung)) {
      const vorher = s.plaetze.map((z) => (z ? z.wert : null))
      const flug = sendeWaerme(s, von, richtung)
      if (!flug) continue
      if (s.plaetze[flug.von]?.teil === 'uran') wasserTreffer.add(flug.von)
      for (const p of [flug.von, flug.nach]) {
        const alt = vorher[p]
        const neu = s.plaetze[p]?.wert
        if (alt !== null && neu !== undefined && neu !== alt) buch.aendere(p, flug.text, neu - alt)
      }
      buch.schritt({
        titel: 'Wärme',
        zeilen: flug.text.split('\n').map((text) => ({ text, ton: 'info' as const })),
        orte: [flug.von, flug.nach],
        treffer: [],
        nachher: cloneState(s),
        wirkungen: [{ von: flug.von, nach: flug.nach, art: 'wasser' }],
        konten: structuredClone(buch.konten),
        richtung,
        phase: RICHTUNG_TEXT[richtung],
        linie: flug.menge > 0 ? [flug.von, flug.nach] : undefined,
        paar: [flug.von, flug.nach],
      })
    }
    for (const kante of kantenPhase) {
      const key = kante.a < kante.b ? `${kante.a}-${kante.b}` : `${kante.b}-${kante.a}`
      if (gesehen.has(key)) throw new Error(`Kante ${key} doppelt.`)
      gesehen.add(key)
      kanten++
      const vorher = s.plaetze.map((z) => (z ? z.wert : null))
      const wirk = werteKante(s, kante.a, kante.b, kontext)
      if (wirk.schaden) s.schaden += wirk.schaden
      for (const p of wirk.gestiegen) gestiegen.add(p)
      for (const p of wirk.geaendert) {
        const alt = vorher[p]
        const neu = s.plaetze[p]?.wert
        if (alt !== null && neu !== undefined && neu !== alt) buch.aendere(p, wirk.text, neu - alt)
      }
      if (!wirk.text && !s.plaetze[kante.a] && !s.plaetze[kante.b]) continue
      if (!wirk.text) continue
      buch.schritt({
        titel: 'Kante',
        zeilen: wirk.text.split('\n').map((text) => ({ text, ton: wirk.schaden ? 'schlimm' as const : 'info' as const })),
        orte: [kante.a, kante.b, ...wirk.geaendert],
        treffer: wirk.schaden ? wirk.geaendert : [],
        nachher: cloneState(s),
        wirkungen: [{ von: kante.a, nach: kante.b, art: 'wasser' }],
        konten: structuredClone(buch.konten),
        richtung,
        phase: RICHTUNG_TEXT[richtung],
        linie: kante.linie,
        paar: [kante.a, kante.b],
      })
    }
    for (const von of quellenInRichtung(s, richtung, 'wasser')) {
      const vorherWasser = s.plaetze[von]?.wert
      const schuss = schiesseTurbine(s, von, richtung, gegeben)
      if (!schuss) continue
      if (schuss.gehoben) {
        const nachWasser = s.plaetze[schuss.von]?.wert
        const nachFreq = s.plaetze[schuss.nach]?.wert
        if (vorherWasser !== undefined && nachWasser !== undefined) buch.aendere(schuss.von, schuss.text, nachWasser - vorherWasser)
        if (nachFreq !== undefined) buch.aendere(schuss.nach, schuss.text, s.balance.turbinenLeistung)
      }
      buch.schritt({
        titel: 'Turbine',
        zeilen: schuss.text.split('\n').map((text) => ({ text, ton: 'info' as const })),
        orte: [schuss.von, schuss.nach],
        treffer: [],
        nachher: cloneState(s),
        wirkungen: [{ von: schuss.von, nach: schuss.nach, art: 'turbine' }],
        konten: structuredClone(buch.konten),
        richtung,
        phase: RICHTUNG_TEXT[richtung],
        linie: schuss.gehoben ? [schuss.von, schuss.nach] : undefined,
        paar: [schuss.von, schuss.nach],
      })
    }
    for (const von of quellenInRichtung(s, richtung, 'netz')) {
      const vorher = s.plaetze.map((z) => (z ? z.wert : null))
      const schuss = schiesseVerbraucher(s, von, richtung)
      if (!schuss) continue
      if (schuss.gehoben) {
        const neu = s.plaetze[von]?.wert
        const alt = vorher[von]
        if (alt !== null && neu !== undefined) buch.aendere(von, schuss.text, neu - alt)
        if (!bezogen.has(von)) {
          bezogen.add(von)
          s.schichtkasse += vorher[von] ?? s.plaetze[von]!.wert
        }
      }
      buch.schritt({
        titel: 'Verbraucher',
        zeilen: schuss.text.split('\n').map((text) => ({ text, ton: 'info' as const })),
        orte: [schuss.von, schuss.nach],
        treffer: [],
        nachher: cloneState(s),
        wirkungen: [{ von: schuss.nach, nach: schuss.von, art: 'verbrauch' }],
        konten: structuredClone(buch.konten),
        richtung,
        phase: RICHTUNG_TEXT[richtung],
        linie: schuss.gehoben ? [schuss.nach, schuss.von] : undefined,
        paar: [schuss.von, schuss.nach],
      })
    }
  }
  return kanten
}

function phaseUranKuehlung(s: GameState, buch: Laufbuch, gestiegen: Set<number>, wasserTreffer: Set<number>): void {
  const orte: number[] = []
  s.plaetze.forEach((z, p) => {
    if (z?.teil !== 'uran' || gestiegen.has(p) || !wasserTreffer.has(p) || z.wert <= s.balance.minWert) return
    z.wert -= s.balance.uranKuehlung
    if (z.wert < s.balance.minWert) z.wert = s.balance.minWert
    buch.aendere(p, 'ohne Neutronentreffer', -s.balance.uranKuehlung)
    orte.push(p)
  })
  if (orte.length) buch.schritt(schrittVon(s, 'Uran', `${orte.length} Uran kühlt ab.`, orte, { konten: structuredClone(buch.konten) }))
}

function phaseVerbraucherSchaden(s: GameState, buch: Laufbuch): void {
  const tot = verbraucherOrte(s).filter((p) => offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q]) && (s.plaetze[q]!.wert <= s.balance.zerstoerungUnten || s.plaetze[q]!.wert >= s.balance.zerstoerungOben)))
  for (const p of tot) {
    s.plaetze[p] = null
    s.stats.zerstoert++
  }
  if (tot.length) buch.schritt(schrittVon(s, 'Verbraucherschäden', `${tot.length} Verbraucher zerstört.`, tot, { treffer: tot }))
}

function phaseUfer(s: GameState, buch: Laufbuch): void {
  const orte: number[] = []
  s.plaetze.forEach((z, p) => {
    if (!s.brett.ufer[p] || !istWasser(z) || z.wert <= s.balance.minWert) return
    z.wert -= 1
    if (z.verseucht) s.fluss.gruen += 1
    buch.aendere(p, 'Ufer', -1)
    orte.push(p)
  })
  if (orte.length) buch.schritt(schrittVon(s, 'Ufer', 'Wasser am Ufer kühlt.', orte, { konten: structuredClone(buch.konten) }))
}

function phaseVerseuchung(s: GameState, buch: Laufbuch): void {
  const neu = new Set<number>()
  s.plaetze.forEach((z, p) => {
    if (!z || (z.teil !== 'uran' && !z.verseucht)) return
    for (const q of offeneNachbarn(s.brett, p)) {
      const y = s.plaetze[q]
      if (!y || y.verseucht || y.teil === 'uran' || y.teil === 'stab' || y.teil === 'netz') continue
      neu.add(q)
    }
  })
  for (const p of neu) s.plaetze[p]!.verseucht = true
  if (neu.size) {
    s.stats.verseucht += neu.size
    buch.schritt(schrittVon(s, 'Verseuchung', `Verseuchung erreicht ${neu.size} Teil.`, [...neu], { treffer: [...neu] }))
  }
}

export function naturRisiko(n: number, grenze = 4): number {
  if (n <= grenze) return 0
  let k = 1
  let summe = 0
  for (let i = 0; i <= n; i++) {
    if (i > grenze) summe += k
    k = (k * (n - i)) / (i + 1)
  }
  return summe / 2 ** n
}

function phaseNatur(s: GameState, buch: Laufbuch, wurf: boolean): boolean {
  const grenze = s.balance.umweltGrenze
  const n = s.fluss.gruen
  if (!wurf || n <= grenze) {
    const risiko = naturRisiko(n, grenze)
    if (risiko > 0) buch.schritt(schrittVon(s, 'Natur', `Im Fluss liegen ${n} grüne Scheiben. Der Wurf ist noch offen.`, []))
    return false
  }
  const muenzen = Array.from({ length: n }, () => nextInt(s, 2) === 1)
  const kopf = muenzen.filter(Boolean).length
  const verloren = kopf > grenze
  buch.schritt({
    titel: 'Natur',
    zeilen: [{ text: `Die Natur wirft ${n} grüne Scheiben. ${kopf} zeigen Kopf.`, ton: verloren ? 'schlimm' : 'warn' }],
    orte: [],
    treffer: [],
    nachher: cloneState(s),
    muenzen,
  })
  return verloren
}

function phaseBrennstoff(s: GameState, buch: Laufbuch, gestiegen: Set<number>): number | null {
  s.brennstoffRest += gestiegen.size
  const teiler = Math.max(1, s.balance.brennstoffTeiler)
  while (s.brennstoffRest >= teiler) {
    s.brennstoffRest -= teiler
    s.stats.abbrand += 1
  }
  const geschmolzen = s.schaden >= s.balance.schadenGrenze ? (s.plaetze.findIndex((z) => z?.teil === 'uran') ?? 0) : null
  buch.schritt(schrittVon(s, 'Brennstoff', geschmolzen !== null ? 'Der Kern schmilzt.' : 'Brennstoff und Netz sind abgerechnet.', geschmolzen !== null ? [geschmolzen] : []))
  return geschmolzen
}

export function simulationsTakt(s0: GameState, opt: TaktOpt = {}): Lauf {
  const s = cloneState(s0)
  const leise = opt.leise ?? false
  const wurf = opt.wurf ?? true
  const buch = new Laufbuch(s, leise)
  s.plaetze.forEach((z, p) => {
    if (z) buch.konto(p, z.wert)
  })
  let kanten = 0
  const gestiegen = new Set<number>()
  if (!opt.abVerseuchung) {
    const richtung = waehleRichtung(s, opt.richtung)
    s.letzteRichtung = richtung
    buch.schritt(schrittVon(s, 'Richtung', `Richtung: ${RICHTUNG_TEXT[richtung]}.`, [], { richtung, phase: RICHTUNG_TEXT[richtung] }))
    const vorherUran = s.plaetze.map((z) => (z?.teil === 'uran' ? z.wert : null))
    const bezogen = new Set<number>()
    const gegeben = new Set<number>()
    const wasserTreffer = new Set<number>()
    kanten = phaseAusbreitung(s, buch, richtung, gestiegen, wasserTreffer, bezogen, gegeben)
    s.plaetze.forEach((z, p) => {
      if (z?.teil === 'uran' && vorherUran[p] !== null && z.wert > vorherUran[p]!) gestiegen.add(p)
    })
    if (!opt.nurAusbreitung) {
      phaseUranKuehlung(s, buch, gestiegen, wasserTreffer)
      phaseVerbraucherSchaden(s, buch)
      phaseUfer(s, buch)
    }
  }
  if (opt.nurAusbreitung) return { state: s, steps: buch.steps, geschmolzen: null, verseucht: false, konten: buch.konten, kanten }
  phaseVerseuchung(s, buch)
  const verseucht = phaseNatur(s, buch, wurf)
  const gesenkt = senkeVerbraucher(s)
  if (gesenkt.length) {
    for (const eintrag of gesenkt) {
      if (eintrag.nachher !== eintrag.vorher) buch.aendere(eintrag.ort, 'Verbrauch würfelt', eintrag.nachher - eintrag.vorher)
    }
    const text = gesenkt.map((eintrag) => eintrag.wuerfe.length ? `Verbraucher ${eintrag.vorher} würfelt ${eintrag.wuerfe.join(', ')} und behält ${eintrag.nachher}.` : `Verbraucher ${eintrag.vorher} bleibt stehen.`).join('\n')
    buch.schritt(schrittVon(s, 'Verbrauch', text, gesenkt.map((eintrag) => eintrag.ort), { konten: structuredClone(buch.konten) }))
  }
  const geschmolzen = phaseBrennstoff(s, buch, gestiegen)
  return { state: s, steps: buch.steps, geschmolzen, verseucht, konten: buch.konten, kanten }
}

/** Eine einzelne Kante, für das Konstruktionsbüro. */
export function eineKante(s0: GameState, a: number, b: number): { state: GameState; text: string } {
  const s = cloneState(s0)
  const wirk = werteKante(s, a, b)
  if (wirk.schaden) s.schaden += wirk.schaden
  return { state: s, text: wirk.text || 'Wärme fliegt nur in der gewählten Richtung, nicht über die Kante.' }
}

export function wertSumme(s: GameState, teil: Stueck['teil']): number {
  return s.plaetze.reduce((n, z) => n + (z?.teil === teil ? z.wert : 0), 0)
}

export function freieNachbarn(s: GameState, p: number): number[] {
  return offeneNachbarn(s.brett, p).filter((q) => s.plaetze[q] === null)
}

export function versorgtMoeglich(s: GameState): boolean {
  return verbraucherOrte(s).some((p) => offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q])))
}

export function uranQuellen(s: GameState, p: number): number[] {
  return offeneNachbarn(s.brett, p).filter((q) => s.plaetze[q]?.teil === 'uran')
}

export type { LogEntry }
