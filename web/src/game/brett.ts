import { nextInt, shuffled } from './rng.ts'
import type { Balken, Brett, Stueck, TeilLage } from './types.ts'

/**
 * Das Brett ist ein Sechseckgitter mit versetzten Reihen: Jede ungerade Reihe ist um einen halben Platz nach rechts verschoben.
 * Ein Platz hat die Nummer reihe * breite + spalte.
 */
export type Richtung = 'O' | 'W' | 'NO' | 'NW' | 'SO' | 'SW'
export const RICHTUNGEN: Richtung[] = ['O', 'SO', 'SW', 'W', 'NW', 'NO']

export function schritt(b: { breite: number; hoehe: number }, p: number, r: Richtung): number | null {
  const reihe = Math.floor(p / b.breite)
  const spalte = p % b.breite
  const ungerade = reihe % 2 === 1
  let rr = reihe
  let ss = spalte
  if (r === 'O') ss += 1
  else if (r === 'W') ss -= 1
  else {
    rr += r[0] === 'N' ? -1 : 1
    if (r[1] === 'O') ss += ungerade ? 1 : 0
    else ss += ungerade ? 0 : -1
  }
  if (rr < 0 || rr >= b.hoehe || ss < 0 || ss >= b.breite) return null
  return rr * b.breite + ss
}

export function nachbarn(b: { breite: number; hoehe: number }, p: number): number[] {
  const out: number[] = []
  for (const r of RICHTUNGEN) {
    const q = schritt(b, p, r)
    if (q !== null) out.push(q)
  }
  return out
}

export const kante = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`)

export const balkenZwischen = (b: Brett, p: number, q: number): Balken | undefined => b.balken[kante(p, q)]

/** Nachbarn ohne Balken dazwischen. Hier wandern Chips, Verseuchung und Uranwirkung. */
export const offeneNachbarn = (b: Brett, p: number): number[] => nachbarn(b, p).filter((q) => !balkenZwischen(b, p, q))

/** Nachbarn, zu denen Wasser Wärme abgibt: offen oder über einen Wärmebalken. */
export const warmeNachbarn = (b: Brett, p: number): number[] => nachbarn(b, p).filter((q) => balkenZwischen(b, p, q) !== 'dicht')

export function mitte(b: { breite: number }, p: number): { x: number; y: number } {
  const reihe = Math.floor(p / b.breite)
  const spalte = p % b.breite
  return { x: spalte + (reihe % 2) * 0.5, y: reihe * 0.866 }
}

export const plaetzeZahl = (b: Brett): number => b.breite * b.hoehe

/** Zonen sind die Gebiete, die Balken voneinander trennen. Ein Handgriff bleibt in seiner Zone. */
export function zonen(b: Brett): number[] {
  const n = plaetzeZahl(b)
  const eltern = Array.from({ length: n }, (_, i) => i)
  const wurzel = (i: number): number => (eltern[i] === i ? i : (eltern[i] = wurzel(eltern[i])))
  for (let p = 0; p < n; p++) for (const q of offeneNachbarn(b, p)) eltern[wurzel(p)] = wurzel(q)
  return eltern.map((_, i) => wurzel(i))
}

/** Uran, das Uran auf p hebt: direkte offene Nachbarn und im Kern entlang der sechs Linien bis zum nächsten Uran. */
export function uranWirkt(b: Brett, plaetze: (Stueck | null)[], p: number): number[] {
  const out = new Set<number>()
  for (const r of RICHTUNGEN) {
    let von = p
    for (;;) {
      const q = schritt(b, von, r)
      if (q === null || balkenZwischen(b, von, q)) break
      const z = plaetze[q]
      if (z?.teil === 'uran') {
        out.add(q)
        break
      }
      // Außerhalb des Kerns wirkt Uran nur auf den direkten Nachbarn. Im Kern hält nur Absorption die Linie auf.
      if (!b.kern[p] || !b.kern[q] || z?.teil === 'absorption') break
      von = q
    }
  }
  return [...out]
}

/** Die Linie im Kern von p in Richtung r: alle Plätze bis vor das Ende. */
export function kernLinie(b: Brett, p: number, r: Richtung): number[] {
  const out: number[] = []
  let von = p
  for (;;) {
    const q = schritt(b, von, r)
    if (q === null || balkenZwischen(b, von, q) || !b.kern[q] || !b.kern[p]) return out
    out.push(q)
    von = q
  }
}

/* ---------- Brettteile ---------- */

/** Ein Teil hat 3 × 2 Plätze. Örtliche Nummern: obere Reihe 0 1 2, untere Reihe 3 4 5 (um einen halben Platz nach rechts versetzt). */
export interface Seite {
  name: string
  text: string
  kern?: boolean
  trafo?: number
  turbine?: [number, number, number]
  /** Kanten innen „a-b“ oder zum Nachbarteil „a:Richtung“. */
  dicht?: string[]
  waerme?: string[]
  lehre?: boolean
}

export interface TeilBauplan {
  id: string
  name: string
  seiten: [Seite, Seite]
}

export const TEILE: TeilBauplan[] = [
  {
    id: 'K1',
    name: 'Kernteil 1',
    seiten: [
      { name: 'A', text: 'Reaktorkern mit Wärmebalken nach rechts.', kern: true, waerme: ['2:O', '5:O'], dicht: ['3:SW', '3:SO'] },
      { name: 'Lehrseite', text: 'Reaktorkern ohne Balken.', kern: true, lehre: true },
    ],
  },
  {
    id: 'K2',
    name: 'Kernteil 2',
    seiten: [
      { name: 'A', text: 'Reaktorkern, ein dichter Balken teilt die Mitte.', kern: true, dicht: ['1-4'], waerme: ['0:W', '3:W'] },
      { name: 'B', text: 'Reaktorkern mit dichter Wand nach unten.', kern: true, dicht: ['3:SO', '4:SW', '4:SO', '5:SW'] },
    ],
  },
  {
    id: 'T1',
    name: 'Trafoteil 1',
    seiten: [
      { name: 'A', text: 'Trafo mit Turbine daneben, dichte Wand unten links.', trafo: 2, turbine: [0, 1, 3], dicht: ['3:SW', '3:SO', '4:SO'] },
      { name: 'Lehrseite', text: 'Trafo mit Turbine daneben.', trafo: 2, turbine: [0, 1, 3], lehre: true },
    ],
  },
  {
    id: 'T2',
    name: 'Trafoteil 2',
    seiten: [
      { name: 'A', text: 'Trafo unten links, Turbine rechts, dichte Wand oben.', trafo: 3, turbine: [4, 5, 2], dicht: ['0:NW', '0:NO', '1:NO'], waerme: ['2:O'] },
      { name: 'B', text: 'Trafo oben links, Turbine daneben, dichte Wand rechts.', trafo: 0, turbine: [1, 2, 4], dicht: ['5:O', '5:SO'] },
    ],
  },
  {
    id: 'U1',
    name: 'Turbinenteil',
    seiten: [
      { name: 'A', text: 'Turbine unten, dichte Wand links.', turbine: [3, 4, 1], dicht: ['0:W', '3:W', '3:SW'] },
      { name: 'B', text: 'Turbine rechts, Wärmebalken links.', turbine: [1, 2, 4], waerme: ['0:W', '3:W'], dicht: ['5:SO'] },
    ],
  },
  {
    id: 'P1',
    name: 'Rohrteil 1',
    seiten: [
      { name: 'A', text: 'Dichte Wand oben, ein Wärmebalken innen.', dicht: ['0:NO', '1:NO', '2:NO'], waerme: ['1-4'] },
      { name: 'Lehrseite', text: 'Halbe Wand aus zwei dichten Balken nach rechts, mit einer Lücke.', dicht: ['2:O', '5:O'], lehre: true },
    ],
  },
  {
    id: 'P2',
    name: 'Rohrteil 2',
    seiten: [
      { name: 'A', text: 'Dichte Wand rechts.', dicht: ['2:O', '5:O', '5:SO'] },
      { name: 'Lehrseite', text: 'Offen, mit Ufer.', lehre: true },
    ],
  },
  {
    id: 'P3',
    name: 'Rohrteil 3',
    seiten: [
      { name: 'A', text: 'Schräge dichte Wand innen, Wärmebalken rechts.', dicht: ['0-3', '1-3', '1-4'], waerme: ['2:O'] },
      { name: 'B', text: 'Dichte Wand unten.', dicht: ['3:SW', '4:SW', '5:SW'] },
    ],
  },
  {
    id: 'P4',
    name: 'Rohrteil 4',
    seiten: [
      { name: 'A', text: 'Dichte Wand links, Wärmebalken unten.', dicht: ['0:W', '3:W'], waerme: ['3:SO', '4:SO'] },
      { name: 'B', text: 'Dichter Winkel innen, ein Wärmebalken oben.', dicht: ['2-5', '2-4'], waerme: ['0:NW'] },
    ],
  },
]

export const teilPlan = (id: string): TeilBauplan | undefined => TEILE.find((t) => t.id === id)

export function seiteVon(lage: TeilLage): Seite | undefined {
  return teilPlan(lage.id)?.seiten.find((s) => s.name === lage.seite)
}

/** Globale Platznummer eines örtlichen Platzes 0 bis 5 eines Teils. */
export const ortVon = (breite: number, lage: { x: number; y: number }, lokal: number): number =>
  (lage.y * 2 + Math.floor(lokal / 3)) * breite + lage.x * 3 + (lokal % 3)

/** Baut aus gelegten Teilen das Brett. */
export function baueBrett(spalten: number, reihen: number, teile: TeilLage[]): Brett {
  const breite = spalten * 3
  const hoehe = reihen * 2
  const n = breite * hoehe
  const b: Brett = {
    breite,
    hoehe,
    kern: Array(n).fill(false),
    ufer: Array.from({ length: n }, (_, p) => Math.floor(p / breite) === hoehe - 1),
    balken: {},
    turbinen: [],
    teile,
  }
  const setze = (spec: string, lage: TeilLage, art: Balken) => {
    let a: number
    let c: number | null
    if (spec.includes(':')) {
      const [l, r] = spec.split(':')
      a = ortVon(breite, lage, Number(l))
      c = schritt(b, a, r as Richtung)
    } else {
      const [l1, l2] = spec.split('-').map(Number)
      a = ortVon(breite, lage, l1)
      c = ortVon(breite, lage, l2)
    }
    if (c === null) return
    const k = kante(a, c)
    if (b.balken[k] !== 'dicht') b.balken[k] = art
  }
  for (const lage of teile) {
    const seite = seiteVon(lage)
    if (!seite) continue
    if (seite.kern) for (let l = 0; l < 6; l++) b.kern[ortVon(breite, lage, l)] = true
    if (seite.turbine) b.turbinen.push(seite.turbine.map((l) => ortVon(breite, lage, l)).sort((x, y) => x - y))
    for (const s of seite.dicht ?? []) setze(s, lage, 'dicht')
    for (const s of seite.waerme ?? []) setze(s, lage, 'waerme')
  }
  return b
}

export function trafoOrte(teile: TeilLage[], breite: number): number[] {
  return teile.flatMap((lage) => {
    const t = seiteVon(lage)?.trafo
    return t === undefined ? [] : [ortVon(breite, lage, t)]
  })
}

/** Die Lehranlage: vier Teile mit ihrer Lehrseite, immer gleich gelegt. */
export const LEHR_TEILE: TeilLage[] = [
  { id: 'K1', seite: 'Lehrseite', x: 0, y: 0 },
  { id: 'T1', seite: 'Lehrseite', x: 1, y: 0 },
  { id: 'P1', seite: 'Lehrseite', x: 0, y: 1 },
  { id: 'P2', seite: 'Lehrseite', x: 1, y: 1 },
]

/** Fünfjahresplan: alle neun Teile verdeckt gemischt, in drei mal drei gelegt und je mit einer zufälligen Seite nach oben. Lehrteile liegen mit Seite A oben. */
export function zufallsTeile(holder: { rng: number }): TeilLage[] {
  const gemischt = shuffled(holder, TEILE)
  return gemischt.map((t, i) => {
    const lehr = t.seiten.some((s) => s.lehre)
    const seite = lehr ? 'A' : t.seiten[nextInt(holder, 2)].name
    return { id: t.id, seite, x: i % 3, y: Math.floor(i / 3) }
  })
}
