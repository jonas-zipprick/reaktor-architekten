import { offeneNachbarn, warmeNachbarn } from './brett.ts'
import { nextInt } from './rng.ts'
import type { GameState, Konto, LogEntry, Step, Stueck, Wirkung } from './types.ts'
import { cloneState } from './zuege.ts'

export interface Lauf {
  state: GameState
  steps: Step[]
  geschmolzen: number | null
  verseucht: boolean
  konten: Record<number, Konto>
}

type Zeile = Step['zeilen'][number]

const istWasser = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'wasser'
const istUran = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'uran'
const istFreq = (z: Stueck | null | undefined): z is Stueck => z?.teil === 'elektrizitaet'

export const frequenzOrte = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'elektrizitaet' ? [p] : []))
export const verbraucherOrte = (s: GameState): number[] => s.plaetze.flatMap((z, p) => (z?.teil === 'netz' ? [p] : []))

/** Eine Turbine sitzt auf einer Ecke. Sie berührt nur die drei Plätze dieser Ecke. */
export function beruehrtTurbine(ecke: number[], p: number): boolean {
  return ecke.includes(p)
}

/** Zwei Uran, die denselben Stab berühren, sind über ihn verbunden. Der Stabwert ändert diese Verbindung nicht. */
export function uranUeberStab(s: GameState, p: number, plaetze = s.plaetze): boolean {
  if (!istUran(plaetze[p])) return false
  for (const q of offeneNachbarn(s.brett, p)) {
    if (plaetze[q]?.teil !== 'stab') continue
    if (offeneNachbarn(s.brett, q).some((r) => r !== p && istUran(plaetze[r]))) return true
  }
  return false
}

/**
 * Verbundenes Uran bleibt ohne Impuls stehen, solange ein verbindender Stab nicht niedriger ist
 * als mindestens eines der Uran, die diesen Stab berühren. Ist der Stab niedriger, kühlt das Uran.
 */
export function stabHaeltKuehlung(s: GameState, p: number, plaetze = s.plaetze): boolean {
  if (!istUran(plaetze[p])) return false
  for (const q of offeneNachbarn(s.brett, p)) {
    if (plaetze[q]?.teil !== 'stab') continue
    const andere = offeneNachbarn(s.brett, q).filter((r) => r !== p && istUran(plaetze[r]))
    if (!andere.length) continue
    const stab = plaetze[q]!.wert
    const niedriger = stab < plaetze[p]!.wert || andere.some((r) => stab < plaetze[r]!.wert)
    if (!niedriger) return true
  }
  return false
}

/** Uran, das Uran auf p in diesem Takt hebt. Jedes Quell-Uran zählt höchstens einmal. */
export function uranQuellen(s: GameState, p: number, plaetze = s.plaetze): number[] {
  const out = new Set<number>()
  for (const q of offeneNachbarn(s.brett, p)) {
    if (istUran(plaetze[q])) out.add(q)
    if (plaetze[q]?.teil !== 'stab') continue
    const stab = plaetze[q]!.wert
    for (const r of offeneNachbarn(s.brett, q)) {
      const u = plaetze[r]
      if (r !== p && istUran(u) && u.wert < stab) out.add(r)
    }
  }
  return [...out].sort((a, b) => a - b)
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

  konto(p: number, start: number): Konto {
    const k = this.konten[p] ?? { start, ende: start, teile: [] }
    this.konten[p] = k
    return k
  }

  aendere(p: number, text: string, d: number): void {
    const z = this.s.plaetze[p]
    if (!z || d === 0) return
    const k = this.konto(p, z.wert - d)
    k.teile.push({ text, d })
    k.ende = z.wert
  }

  /** Die Welle gehört zur vorherigen Änderung und bekommt keinen eigenen Schritt. */
  welleDazu(zeilen: Zeile[], orte: number[], wirkungen: Wirkung[]): void {
    for (const z of zeilen) this.log(z.text, z.ton)
    if (this.leise) return
    const letzt = this.steps.at(-1)
    if (!letzt) return
    letzt.zeilen.push(...zeilen)
    letzt.orte = [...new Set([...letzt.orte, ...orte])]
    letzt.wirkungen = [...(letzt.wirkungen ?? []), ...wirkungen]
    letzt.nachher = cloneState(this.s)
    letzt.konten = structuredClone(this.konten)
  }

  schritt(titel: string, zeilen: Zeile[], orte: number[], treffer: number[] = [], wirkungen: Wirkung[] = [], muenzen?: boolean[]): void {
    if (zeilen.length === 0) zeilen = [{ text: 'Nichts geschehen.', ton: 'info' }]
    for (const z of zeilen) this.log(z.text, z.ton)
    if (this.leise) return
    this.steps.push({
      titel,
      zeilen,
      orte: [...new Set(orte)],
      treffer: [...new Set(treffer)],
      nachher: cloneState(this.s),
      wirkungen,
      konten: structuredClone(this.konten),
      ...(muenzen ? { muenzen } : {}),
    })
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

interface Kante {
  hoch: number
  tief: number
  diff: number
}

/** Eine Angleichungsphase. Gibt die angenommenen Übertragungen zurück. */
export function angleiche(s: GameState, art: 'wasser' | 'elektrizitaet', buch?: Laufbuch): Wirkung[] {
  const b = s.balance
  const nachbar = art === 'wasser' ? warmeNachbarn : offeneNachbarn
  const vorher = s.plaetze.map((z) => (z?.teil === art ? z.wert : null))
  const kanten: Kante[] = []
  for (let p = 0; p < s.plaetze.length; p++) {
    if (vorher[p] === null) continue
    for (const q of nachbar(s.brett, p)) {
      if (q <= p || vorher[q] === null) continue
      const diff = Math.abs(vorher[p]! - vorher[q]!)
      if (diff < b.angleichSchwelle) continue
      const hoch = vorher[p]! > vorher[q]! ? p : q
      const tief = hoch === p ? q : p
      kanten.push({ hoch, tief, diff })
    }
  }
  kanten.sort((a, c) => c.diff - a.diff || a.hoch - c.hoch || a.tief - c.tief)
  const abgabe = new Map<number, number>()
  const aufnahme = new Map<number, number>()
  const wirk: Wirkung[] = []
  const menge = Math.max(0, b.angleichMenge)
  for (const k of kanten) {
    const hoch = vorher[k.hoch]!
    const tief = vorher[k.tief]!
    const kannGeben = hoch - b.minWert - (abgabe.get(k.hoch) ?? 0)
    const kannNehmen = b.maxWert - tief - (aufnahme.get(k.tief) ?? 0)
    if (menge <= 0 || kannGeben < menge || kannNehmen < menge) continue
    abgabe.set(k.hoch, (abgabe.get(k.hoch) ?? 0) + menge)
    aufnahme.set(k.tief, (aufnahme.get(k.tief) ?? 0) + menge)
    wirk.push({ von: k.hoch, nach: k.tief, art: art === 'wasser' ? 'wasser' : 'frequenz' })
  }
  const delta = new Map<number, number>()
  for (const [p, n] of abgabe) delta.set(p, (delta.get(p) ?? 0) - n)
  for (const [p, n] of aufnahme) delta.set(p, (delta.get(p) ?? 0) + n)
  for (const [p, d] of [...delta.entries()].sort((a, c) => a[0] - c[0])) {
    if (!d) continue
    s.plaetze[p]!.wert = vorher[p]! + d
    buch?.aendere(p, d > 0 ? `+${d} von Nachbarn` : `${d} an Nachbarn`, d)
  }
  return wirk
}

function phaseBedarf(s: GameState, buch: Laufbuch, wurf: boolean): void {
  const orte: number[] = []
  let n = 0
  for (const p of verbraucherOrte(s)) {
    const verbunden = offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q]))
    if (!verbunden) continue
    n++
    orte.push(p)
    if (!wurf) continue
    const wert = 1 + nextInt(s, 6)
    const alt = s.plaetze[p]!.wert
    s.plaetze[p]!.wert = wert
    buch.konto(p, alt)
    buch.konten[p].ende = wert
    buch.konten[p].teile.push({ text: `würfelt ${wert}`, d: wert - alt })
  }
  const zeilen: Zeile[] = n
    ? [{ text: wurf ? `${n} angeschlossene Verbraucher würfeln ihren Bedarf.` : `${n} angeschlossene Verbraucher würfeln gleich. Der Wurf ist noch unbekannt.`, ton: 'info' }]
    : []
  buch.schritt('Verbraucherbedarf', zeilen, orte)
}

function phaseUran(s: GameState, buch: Laufbuch): Map<number, number> {
  const vorher = s.plaetze.map((z) => (z ? { ...z } : null))
  const impulse = new Map<number, number>()
  const wirk: Wirkung[] = []
  const orte: number[] = []
  let steigt = 0
  let kuehlt = 0
  vorher.forEach((z, p) => {
    if (!istUran(z)) return
    const quellen = uranQuellen(s, p, vorher)
    impulse.set(p, quellen.length)
    for (const q of quellen) {
      if (offeneNachbarn(s.brett, p).includes(q)) wirk.push({ von: q, nach: p, art: 'uran' })
      else {
        const stab = offeneNachbarn(s.brett, p).find((r) => vorher[r]?.teil === 'stab' && offeneNachbarn(s.brett, r).includes(q))
        if (stab !== undefined) wirk.push({ von: stab, nach: p, art: 'stab' })
        else wirk.push({ von: q, nach: p, art: 'uran' })
      }
    }
    buch.konto(p, z.wert)
  })
  vorher.forEach((z, p) => {
    if (!istUran(z)) return
    const n = impulse.get(p) ?? 0
    const u = s.plaetze[p] as Stueck
    if (n > 0) {
      s.brennstoffRest += 1
      const ziel = z.wert + n * s.balance.uranSchub
      if (ziel > s.balance.maxWert) {
        u.wert = s.balance.maxWert
        buch.aendere(p, `+${n * s.balance.uranSchub} durch Uran, bleibt auf ${s.balance.maxWert}`, s.balance.maxWert - z.wert)
      } else if (ziel !== z.wert) {
        u.wert = ziel
        buch.aendere(p, `+${ziel - z.wert} durch Uran`, ziel - z.wert)
      }
      if (u.wert !== z.wert) {
        steigt++
        orte.push(p)
      }
    } else if (z.wert > s.balance.minWert && !stabHaeltKuehlung(s, p, vorher)) {
      u.wert = Math.max(s.balance.minWert, z.wert - s.balance.uranKuehlung)
      buch.aendere(p, `−${z.wert - u.wert} ohne Impuls`, u.wert - z.wert)
      kuehlt++
      orte.push(p)
    }
  })
  const zeilen: Zeile[] = []
  if (steigt) zeilen.push({ text: `${steigt} Uran ${steigt === 1 ? 'steigt' : 'steigen'}.`, ton: 'info' })
  if (kuehlt) zeilen.push({ text: `${kuehlt} Uran ${kuehlt === 1 ? 'kühlt' : 'kühlen'} ab.`, ton: 'info' })
  buch.schritt('Uranreaktion', zeilen, orte, [], wirk)
  return impulse
}

function phaseUeberschuss(s: GameState, buch: Laufbuch, impulse: Map<number, number>): void {
  const b = s.balance
  const treffer: number[] = []
  let schaden = 0
  ;[...impulse.keys()].sort((a, c) => a - c).forEach((p) => {
    const n = impulse.get(p) ?? 0
    if (n <= 0 || !istUran(s.plaetze[p])) return
    const start = buch.konten[p]?.start ?? s.plaetze[p]!.wert
    const frei = Math.max(0, b.maxWert - start)
    const hebungen = b.uranSchub > 0 ? Math.min(n, Math.floor(frei / b.uranSchub)) : 0
    const extra = n - hebungen
    for (let i = 0; i < extra; i++) {
      schaden++
      s.schaden += 1
      treffer.push(p)
    }
  })
  const zeilen: Zeile[] = []
  if (schaden) {
    zeilen.push({ text: `${schaden} Heizimpuls${schaden === 1 ? '' : 'e'} über ${b.maxWert}. Schadensmarker ${s.schaden} von ${b.schadenGrenze}.`, ton: 'schlimm' })
    merke(s, `${schaden} Schadensmarker, weil Uran am Maximum weiter erhitzt wurde.`)
  }
  buch.schritt('Uran am Maximum', zeilen, treffer, treffer)
}

/** Ein Punkt nach dem anderen geht an den gerade niedrigsten Würfel. Bei gleichem Wert zuerst der kleinere Platz. */
function verteileHoch(plaetze: number[], start: Map<number, number>, budget: number, deckel: number): Map<number, number> {
  const stand = new Map(plaetze.map((p) => [p, start.get(p)!]))
  for (let i = 0; i < budget; i++) {
    let ziel = -1
    for (const p of plaetze) {
      const wert = stand.get(p)!
      if (wert >= deckel) continue
      if (ziel < 0 || wert < stand.get(ziel)! || (wert === stand.get(ziel) && p < ziel)) ziel = p
    }
    if (ziel < 0) break
    stand.set(ziel, stand.get(ziel)! + 1)
  }
  return stand
}

/** Uran hebt berührtes Wasser bis auf den eigenen Wert, nur wenn es höher ist. Die Erhöhung gilt einmal und verteilt sich auf die niedrigeren Wasserwürfel, Stufe für Stufe auf den gerade kühlsten. Danach sinkt das Uran um die Wärme, die seine berührten Wasserwürfel in diesem Schritt wirklich bekommen, nicht unter 1. */
function phaseWasserUran(s: GameState, buch: Laufbuch, geaendert: Set<number>): void {
  const vorher = s.plaetze.map((z) => (z ? { ...z } : null))
  const zug = new Map<number, number>()
  const gaben = new Map<number, Map<number, number>>()
  const wirk: Wirkung[] = []
  const orte: number[] = []
  vorher.forEach((z, u) => {
    if (!istUran(z)) return
    const wasser = offeneNachbarn(s.brett, u)
      .filter((p) => istWasser(vorher[p]) && vorher[p]!.wert < z.wert && vorher[p]!.wert < s.balance.maxWert)
      .sort((a, c) => a - c)
    if (!wasser.length) return
    const start = new Map(wasser.map((p) => [p, vorher[p]!.wert]))
    const budget = z.wert - Math.min(...wasser.map((p) => vorher[p]!.wert))
    const stand = verteileHoch(wasser, start, budget, Math.min(z.wert, s.balance.maxWert))
    const gabe = new Map<number, number>()
    for (const p of wasser) {
      const d = stand.get(p)! - vorher[p]!.wert
      if (d <= 0) continue
      gabe.set(p, d)
      zug.set(p, (zug.get(p) ?? 0) + d)
      wirk.push({ von: u, nach: p, art: 'uran' })
      orte.push(u, p)
    }
    if (gabe.size) gaben.set(u, gabe)
  })
  const bekommen = new Map<number, number>()
  let rauf = 0
  for (const p of [...zug.keys()].sort((a, c) => a - c)) {
    const alt = s.plaetze[p]!.wert
    const neu = Math.min(s.balance.maxWert, alt + zug.get(p)!)
    const d = neu - alt
    bekommen.set(p, Math.max(0, d))
    if (d <= 0) continue
    s.plaetze[p]!.wert = neu
    geaendert.add(p)
    buch.aendere(p, `+${d} durch Uran`, d)
    rauf++
  }
  let runter = 0
  for (const u of [...gaben.keys()].sort((a, c) => a - c)) {
    const gabe = gaben.get(u)!
    let waerme = 0
    for (const [p, geplant] of gabe) {
      const summe = zug.get(p) ?? 0
      const wirklich = bekommen.get(p) ?? 0
      waerme += summe > 0 ? Math.round((geplant * wirklich) / summe) : 0
    }
    if (waerme <= 0) continue
    const uran = s.plaetze[u]
    if (!istUran(uran)) continue
    const alt = uran.wert
    uran.wert = Math.max(s.balance.minWert, alt - waerme)
    const d = uran.wert - alt
    if (d === 0) continue
    buch.aendere(u, `−${-d} durch abgegebene Wärme`, d)
    orte.push(u)
    runter++
  }
  const zeilen: Zeile[] = []
  if (rauf) zeilen.push({ text: `${rauf} Wasser ${rauf === 1 ? 'steigt' : 'steigen'} durch Uran.`, ton: 'info' })
  if (runter) zeilen.push({ text: `${runter} Uran ${runter === 1 ? 'gibt' : 'geben'} Wärme ab und ${runter === 1 ? 'sinkt' : 'sinken'}.`, ton: 'info' })
  buch.schritt('Wasser am Uran', zeilen, orte, [], wirk)
}

/** Ein geänderter Würfel zieht nur seine direkten Nachbarn um 1 zu sich. Der gebende Würfel sinkt um die Stufen, um die die Nachbarn wirklich steigen, nicht unter 1. Die Änderung wandert einen Platz je Zug und entsteht nicht zusätzlich. */
function welle(
  s: GameState,
  buch: Laufbuch,
  geaendert: Set<number>,
  passt: (z: Stueck | null | undefined) => boolean,
  nachbarnVon: (p: number) => number[],
  art: Wirkung['art'],
  satz: string,
  waermeWandert = false,
  eigenerTitel?: string,
): number[] {
  const b = s.balance
  const wirk: Wirkung[] = []
  const orte: number[] = []
  const erreicht: number[] = []
  const rand = [...geaendert].sort((a, c) => a - c)
  const kandidaten = new Map<number, { von: number; diff: number }>()
  for (const von of rand) {
    const quelle = s.plaetze[von]
    if (!passt(quelle)) continue
    for (const nach of nachbarnVon(von)) {
      if (!passt(s.plaetze[nach]) || geaendert.has(nach)) continue
      const diff = Math.abs(quelle!.wert - s.plaetze[nach]!.wert)
      if (diff === 0) continue
      const alt = kandidaten.get(nach)
      if (!alt || diff > alt.diff || (diff === alt.diff && von < alt.von)) kandidaten.set(nach, { von, diff })
    }
  }
  const gaben = new Map<number, number>()
  for (const nach of [...kandidaten.keys()].sort((a, c) => a - c)) {
    const zug = kandidaten.get(nach)!
    const quelle = s.plaetze[zug.von]!.wert
    const wert = s.plaetze[nach]!.wert
    const d = wert < quelle ? 1 : -1
    const neu = wert + d
    if (neu < b.minWert || neu > b.maxWert) continue
    if (waermeWandert && d > 0) {
      const gegeben = gaben.get(zug.von) ?? 0
      if (quelle - gegeben <= b.minWert) continue
      gaben.set(zug.von, gegeben + 1)
    }
    s.plaetze[nach]!.wert = neu
    geaendert.add(nach)
    buch.aendere(nach, d > 0 ? `+1 von ${zug.von}` : `−1 zu ${zug.von}`, d)
    wirk.push({ von: zug.von, nach, art })
    orte.push(zug.von, nach)
    erreicht.push(nach)
  }
  for (const [von, summe] of [...gaben.entries()].sort((a, c) => a[0] - c[0])) {
    const z = s.plaetze[von]
    if (!z || summe <= 0) continue
    const alt = z.wert
    z.wert = Math.max(b.minWert, alt - summe)
    const d = z.wert - alt
    if (d === 0) continue
    buch.aendere(von, `−${-d} an Nachbarn`, d)
    orte.push(von)
  }
  if (wirk.length) {
    const zeilen = [{ text: satz, ton: 'info' as const }]
    if (eigenerTitel) buch.schritt(eigenerTitel, zeilen, orte, [], wirk)
    else buch.welleDazu(zeilen, orte, wirk)
  }
  return erreicht
}

function phaseWasserWelle(s: GameState, buch: Laufbuch, geaendert: Set<number>, eigenerTitel?: string): void {
  const erreicht = welle(s, buch, geaendert, istWasser, (p) => warmeNachbarn(s.brett, p), 'wasser', 'Die Änderung geht in diesem Zug nur zu den direkt angrenzenden Wasserwürfeln, auch durch einen Wärmetauscher. Erwärmt ein Wasser dabei ein benachbartes Wasser, kühlt es selbst um die Stufen, um die der Nachbar wirklich steigt. Im nächsten Zug kann der neu erwärmte Würfel einen Platz weitergeben.', true, eigenerTitel)
  s.welleWeiter.wasser.push(...erreicht)
}

function phaseTurbine(s: GameState, buch: Laufbuch): { wasser: Set<number>; frequenz: Set<number> } {
  const b = s.balance
  const wasserVor = s.plaetze.map((z) => (istWasser(z) ? z.wert : null))
  const freqVor = s.plaetze.map((z) => (istFreq(z) ? z.wert : null))
  const freqRaum = new Map<number, number>()
  freqVor.forEach((w, p) => {
    if (w !== null) freqRaum.set(p, b.maxWert - w)
  })
  type Angebot = { wasser: number; turbine: number; freq: number }
  const angebote: Angebot[] = []
  s.brett.turbinen.forEach((ecke, ti) => {
    const freq = frequenzOrte(s).filter((p) => beruehrtTurbine(ecke, p))
    for (const p of ecke) {
      if ((wasserVor[p] ?? 0) < b.minWert + b.turbinenLeistung) continue
      for (const f of freq) angebote.push({ wasser: p, turbine: ti, freq: f })
    }
  })
  angebote.sort((a, c) => (freqVor[a.freq]! - freqVor[c.freq]!) || a.freq - c.freq || a.wasser - c.wasser || a.turbine - c.turbine)
  const benutzt = new Set<number>()
  const wasserGeaendert = new Set<number>()
  const frequenzGeaendert = new Set<number>()
  const wirk: Wirkung[] = []
  const orte: number[] = []
  let n = 0
  for (const a of angebote) {
    if (benutzt.has(a.wasser)) continue
    if ((freqRaum.get(a.freq) ?? 0) < b.turbinenLeistung) continue
    if ((wasserVor[a.wasser] ?? 0) - b.turbinenLeistung < b.minWert) continue
    benutzt.add(a.wasser)
    freqRaum.set(a.freq, (freqRaum.get(a.freq) ?? 0) - b.turbinenLeistung)
    const w = s.plaetze[a.wasser]!
    const f = s.plaetze[a.freq]!
    w.wert -= b.turbinenLeistung
    f.wert += b.turbinenLeistung
    wasserGeaendert.add(a.wasser)
    frequenzGeaendert.add(a.freq)
    if (w.verseucht && !f.verseucht) f.verseucht = true
    buch.aendere(a.wasser, `−${b.turbinenLeistung} durch Turbine`, -b.turbinenLeistung)
    buch.aendere(a.freq, `+${b.turbinenLeistung} durch Turbine`, b.turbinenLeistung)
    wirk.push({ von: a.wasser, nach: a.freq, art: 'turbine' })
    orte.push(a.wasser, a.freq)
    n++
  }
  buch.schritt('Turbinen', n ? [{ text: `${n} Dampf ${n === 1 ? 'gibt' : 'geben'} Wärme an die Frequenz ab.`, ton: 'gut' }] : [], orte, [], wirk)
  return { wasser: wasserGeaendert, frequenz: frequenzGeaendert }
}

/** Verbraucher senken insgesamt um 1, nur Würfel, die mindestens eins höher sind. Die Senkung gilt einmal und geht an den höchsten solchen Würfel, bei gleichem Wert an den kleineren Platz. Sie heben nie. Ein Würfel ändert sich dabei höchstens einmal. */
function phaseVerbraucherZug(s: GameState, buch: Laufbuch, wurf: boolean, geaendert: Set<number>): void {
  const b = s.balance
  const kunden = verbraucherOrte(s)
    .filter((p) => offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q])))
    .sort((a, c) => a - c)
  const wirk: Wirkung[] = []
  const orte: number[] = []
  let summe = 0
  let versorgt = 0
  for (const kunde of kunden) {
    const ziel = s.plaetze[kunde]!.wert
    let gewaehlt = -1
    for (const q of offeneNachbarn(s.brett, kunde).filter((p) => istFreq(s.plaetze[p])).sort((a, c) => a - c)) {
      if (geaendert.has(q)) continue
      const wert = s.plaetze[q]!.wert
      if (ziel >= wert || wert <= b.minWert) continue
      if (gewaehlt < 0 || wert > s.plaetze[gewaehlt]!.wert || (wert === s.plaetze[gewaehlt]!.wert && q < gewaehlt)) gewaehlt = q
    }
    if (gewaehlt < 0) continue
    s.plaetze[gewaehlt]!.wert -= 1
    geaendert.add(gewaehlt)
    buch.aendere(gewaehlt, `−1 durch Verbraucher ${ziel}`, -1)
    wirk.push({ von: kunde, nach: gewaehlt, art: 'verbrauch' })
    orte.push(kunde, gewaehlt)
    versorgt++
    if (wurf) summe += ziel
  }
  if (wurf && summe) {
    s.schichtkasse += summe
    s.players[s.aktiv].strom += summe
    s.stats.strom += summe
    s.stats.lieferungen += 1
    if (s.stats.anfahrRunde === 0) s.stats.anfahrRunde = s.runde
  } else if (versorgt && s.stats.anfahrRunde === 0 && wurf) {
    s.stats.anfahrRunde = s.runde
  }
  const zeilen: Zeile[] = []
  if (versorgt && wurf) zeilen.push({ text: `${versorgt} Verbraucher ${versorgt === 1 ? 'senkt' : 'senken'} die Frequenz um 1: +${summe} Rubel.`, ton: 'gut' })
  else if (versorgt) zeilen.push({ text: `${versorgt} Verbraucher ${versorgt === 1 ? 'senkt' : 'senken'} die Frequenz um 1. Der neue Wurf ist noch unbekannt.`, ton: 'info' })
  else if (kunden.length) zeilen.push({ text: 'Kein Verbraucher senkt die Frequenz.', ton: 'warn' })
  buch.schritt('Verbraucher an der Frequenz', zeilen, orte, [], wirk)
}

/** Geänderte Frequenzwürfel ziehen nur direkte Nachbarn um 1. */
function phaseFrequenzWelle(s: GameState, buch: Laufbuch, geaendert: Set<number>): void {
  const erreicht = welle(s, buch, geaendert, istFreq, (p) => offeneNachbarn(s.brett, p), 'frequenz', 'Die Änderung geht in diesem Zug nur zu den direkt angrenzenden Frequenzwürfeln. Erhöht ein Frequenzwürfel dabei einen Nachbarn, sinkt er selbst um die Stufen, um die der Nachbar wirklich steigt. Im nächsten Zug kann der neu erhöhte Würfel einen Platz weitergeben.', true)
  s.welleWeiter.frequenz.push(...erreicht)
}

function phaseZerstoerung(s: GameState, buch: Laufbuch): void {
  const b = s.balance
  const tot = verbraucherOrte(s).filter((p) => offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q]) && (s.plaetze[q]!.wert <= b.zerstoerungUnten || s.plaetze[q]!.wert >= b.zerstoerungOben)))
  for (const p of tot) {
    s.plaetze[p] = null
    s.stats.zerstoert += 1
  }
  buch.schritt('Verbraucherschäden', tot.length ? [{ text: `${tot.length} Verbraucher ${tot.length === 1 ? 'ist' : 'sind'} zerstört. Die Frequenz stand auf ${b.zerstoerungUnten} oder ${b.zerstoerungOben}.`, ton: 'schlimm' }] : [], tot, tot)
}

function phaseUfer(s: GameState, buch: Laufbuch): Set<number> {
  const orte: number[] = []
  const geaendert = new Set<number>()
  let gruen = 0
  s.plaetze.forEach((z, p) => {
    if (!s.brett.ufer[p] || !istWasser(z) || z.wert <= s.balance.minWert) return
    z.wert -= 1
    geaendert.add(p)
    buch.aendere(p, '−1 am Ufer', -1)
    orte.push(p)
    if (z.verseucht) {
      s.fluss.gruen += 1
      gruen++
    }
  })
  const zeilen: Zeile[] = orte.length ? [{ text: `Am Ufer kühlen ${orte.length} Wasser um 1 ab.`, ton: 'info' }] : []
  if (gruen) zeilen.push({ text: `${gruen} grüne Scheibe${gruen === 1 ? '' : 'n'} gelangen in den Fluss.`, ton: 'warn' })
  buch.schritt('Ufer', zeilen, orte)
  return geaendert
}

function phaseVerseuchung(s: GameState, buch: Laufbuch): void {
  const neu = new Set<number>()
  const wirk: Wirkung[] = []
  s.plaetze.forEach((z, p) => {
    if (!z || !(z.verseucht || z.teil === 'uran')) return
    for (const q of offeneNachbarn(s.brett, p)) {
      const y = s.plaetze[q]
      if (!y || y.verseucht || y.teil === 'uran' || y.teil === 'stab' || y.teil === 'netz') continue
      neu.add(q)
      wirk.push({ von: p, nach: q, art: 'verseuchung' })
    }
  })
  for (const q of [...neu].sort((a, b) => a - b)) s.plaetze[q]!.verseucht = true
  s.stats.verseucht = s.plaetze.filter((z) => z?.verseucht).length
  buch.schritt('Verseuchung', neu.size ? [{ text: `Verseuchung breitet sich aus: ${neu.size} Teil${neu.size === 1 ? '' : 'e'} bekommen eine grüne Scheibe.`, ton: 'warn' }] : [], [...neu], [], wirk)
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
    buch.schritt('Natur', risiko > 0 ? [{ text: `Im Fluss liegen ${n} grüne Scheiben. Der Wurf ist noch offen.`, ton: 'warn' }] : [], [])
    return false
  }
  const muenzen = Array.from({ length: n }, () => nextInt(s, 2) === 1)
  const kopf = muenzen.filter(Boolean).length
  const verloren = kopf > grenze
  const bild = muenzen.map((m) => (m ? '●' : '○')).join(' ')
  const text = verloren
    ? `Die Natur wirft ${n} grüne Scheiben: ${bild}. ${kopf} zeigen Kopf, mehr als ${grenze}. Die Gegend ist verseucht, die Partie ist verloren.`
    : `Die Natur wirft ${n} grüne Scheiben: ${bild}. ${kopf} zeigen Kopf, höchstens ${grenze}. Noch einmal gut gegangen.`
  if (verloren) merke(s, `Die Natur warf ${n} grüne Scheiben, ${kopf} zeigten Kopf.`)
  buch.schritt('Natur', [{ text, ton: verloren ? 'schlimm' : 'warn' }], [], [], [], muenzen)
  return verloren
}

function phaseBrennstoff(s: GameState, buch: Laufbuch): number | null {
  const teiler = Math.max(1, s.balance.brennstoffTeiler)
  let verbraucht = 0
  while (s.brennstoffRest >= teiler) {
    s.brennstoffRest -= teiler
    s.stats.abbrand += 1
    verbraucht++
  }
  const zeilen: Zeile[] = []
  if (verbraucht) zeilen.push({ text: `${verbraucht} Brennstoff verbraucht. Restimpulse ${s.brennstoffRest}.`, ton: 'warn' })
  const geschmolzen = s.schaden >= s.balance.schadenGrenze ? (s.plaetze.findIndex((z) => z?.teil === 'uran') ?? 0) : null
  if (geschmolzen !== null) zeilen.push({ text: `${s.balance.schadenGrenze} Schadensmarker. Der Kern schmilzt.`, ton: 'schlimm' })
  buch.schritt('Brennstoff', zeilen, geschmolzen !== null ? [geschmolzen] : [], geschmolzen !== null ? [geschmolzen] : [])
  return geschmolzen
}

export interface TaktOpt {
  leise?: boolean
  wurf?: boolean
  /** Ab Verseuchung weiterrechnen. Nur für einen alten Spielstand, der mitten im Legen gespeichert wurde. */
  abVerseuchung?: boolean
}

/** Ein Simulationstakt. Dieselbe Funktion rechnet Vorschau und Rundenende. */
export function simulationsTakt(s0: GameState, opt: TaktOpt = {}): Lauf {
  const s = cloneState(s0)
  const leise = opt.leise ?? false
  const wurf = opt.wurf ?? true
  const buch = new Laufbuch(s, leise)
  s.plaetze.forEach((z, p) => {
    if (z) buch.konto(p, z.wert)
  })
  if (!opt.abVerseuchung) {
    const weiter = { wasser: [...s.welleWeiter.wasser], frequenz: [...s.welleWeiter.frequenz] }
    s.welleWeiter = { wasser: [], frequenz: [] }
    const impulse = phaseUran(s, buch)
    phaseUeberschuss(s, buch, impulse)
    const wasserGeaendert = new Set<number>()
    phaseWasserUran(s, buch, wasserGeaendert)
    for (const p of weiter.wasser) if (istWasser(s.plaetze[p])) wasserGeaendert.add(p)
    phaseWasserWelle(s, buch, wasserGeaendert, 'Wasser gibt Wärme weiter')
    const turbine = phaseTurbine(s, buch)
    phaseWasserWelle(s, buch, turbine.wasser)
    const frequenzGeaendert = new Set(turbine.frequenz)
    for (const p of weiter.frequenz) if (istFreq(s.plaetze[p])) frequenzGeaendert.add(p)
    phaseFrequenzWelle(s, buch, frequenzGeaendert)
    phaseBedarf(s, buch, wurf)
    const gesenkt = new Set<number>()
    phaseVerbraucherZug(s, buch, wurf, gesenkt)
    phaseFrequenzWelle(s, buch, gesenkt)
    phaseZerstoerung(s, buch)
    const ufer = phaseUfer(s, buch)
    phaseWasserWelle(s, buch, ufer)
  }
  phaseVerseuchung(s, buch)
  const verseucht = phaseNatur(s, buch, wurf)
  const geschmolzen = phaseBrennstoff(s, buch)
  return { state: s, steps: buch.steps, geschmolzen, verseucht, konten: buch.konten }
}

/** Summe der Würfelwerte einer Art, für Werterhaltungstests. */
export function wertSumme(s: GameState, teil: Stueck['teil']): number {
  return s.plaetze.reduce((n, z) => n + (z?.teil === teil ? z.wert : 0), 0)
}

export function freieNachbarn(s: GameState, p: number): number[] {
  return offeneNachbarn(s.brett, p).filter((q) => s.plaetze[q] === null)
}

/** Liegt irgendein Verbraucher an einer Frequenz? */
export function versorgtMoeglich(s: GameState): boolean {
  return verbraucherOrte(s).some((p) => offeneNachbarn(s.brett, p).some((q) => istFreq(s.plaetze[q])))
}
