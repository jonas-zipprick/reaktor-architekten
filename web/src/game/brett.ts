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

/** Nachbarn über eine offene Kante, ohne Wand dazwischen. Ein Loch ist offen. Hier wandern Chips, Verseuchung und Uranwirkung. */
export const offeneNachbarn = (b: Brett, p: number): number[] => nachbarn(b, p).filter((q) => !balkenZwischen(b, p, q))

/** Nachbarn, mit denen sich Wasser angleicht: offen oder über einen Wärmetauscher. */
export const warmeNachbarn = (b: Brett, p: number): number[] => nachbarn(b, p).filter((q) => balkenZwischen(b, p, q) !== 'dicht')

export function mitte(b: { breite: number }, p: number): { x: number; y: number } {
  const reihe = Math.floor(p / b.breite)
  const spalte = p % b.breite
  return { x: spalte + (reihe % 2) * 0.5, y: reihe * 0.866 }
}

export const plaetzeZahl = (b: Brett): number => b.breite * b.hoehe

/** Zonen sind die Gebiete, die Wände voneinander trennen. Ein Handgriff bleibt in seiner Zone. */
export function zonen(b: Brett): number[] {
  const n = plaetzeZahl(b)
  const eltern = Array.from({ length: n }, (_, i) => i)
  const wurzel = (i: number): number => (eltern[i] === i ? i : (eltern[i] = wurzel(eltern[i])))
  for (let p = 0; p < n; p++) for (const q of offeneNachbarn(b, p)) eltern[wurzel(p)] = wurzel(q)
  return eltern.map((_, i) => wurzel(i))
}

/**
 * Uran, das Uran auf p hebt: direkte offene Nachbarn und im Kern entlang der sechs Linien bis zum nächsten Uran.
 * Ein Stab auf der Linie lässt nur Uran vorbei, das weniger zeigt als er.
 */
export function uranWirkt(b: Brett, plaetze: (Stueck | null)[], p: number): number[] {
  const out = new Set<number>()
  for (const r of RICHTUNGEN) {
    let von = p
    let schwelle = Infinity
    for (;;) {
      const q = schritt(b, von, r)
      if (q === null || balkenZwischen(b, von, q)) break
      const z = plaetze[q]
      if (z?.teil === 'uran') {
        if (z.wert < schwelle) out.add(q)
        break
      }
      // Außerhalb des Kerns wirkt Uran nur auf den direkten Nachbarn.
      if (!b.kern[p] || !b.kern[q]) break
      if (z?.teil === 'stab') schwelle = Math.min(schwelle, z.wert)
      von = q
    }
  }
  return [...out]
}

/** Ein Stab direkt daneben hält Uran auf, das so viel oder mehr zeigt wie er. */
export const stabHaelt = (b: Brett, plaetze: (Stueck | null)[], p: number): boolean => {
  const u = plaetze[p]
  if (!u) return false
  return offeneNachbarn(b, p).some((q) => plaetze[q]?.teil === 'stab' && u.wert >= plaetze[q]!.wert)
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
  tauscher?: string[]
  /** Gedruckte Löcher: offene Kanten in einer Wand. */
  loch?: string[]
  /** Das Netzteil: auf den Plätzen 0 bis 4 die Verbraucher, auf 5 die Netzlast. */
  netz?: boolean
  endlager?: boolean
  /** Die ummauerten Plätze des Lagerhofs. */
  lagerhof?: number[]
  lehre?: boolean
}

export interface TeilBauplan {
  id: string
  name: string
  seiten: [Seite, Seite]
}

/** Alle Kanten am Rand eines Teils. */
export const RAND = [
  '0:NW', '0:NO', '1:NW', '1:NO', '2:NW', '2:NO',
  '0:W', '0:SW', '3:W',
  '2:O', '5:O',
  '3:SW', '3:SO', '4:SW', '4:SO', '5:SW', '5:SO',
]

/**
 * Die Durchgänge: An diesen vier Randkanten hat ein normales Teil nie eine Wand. Oben rechts nach oben und nach rechts,
 * oben links nach links, unten rechts nach unten. Dieselbe Kante ist beim Nachbarn ebenfalls ein Durchgang, deshalb hängt
 * jedes Brett zusammen, wie man die Teile auch legt.
 */
export const DURCHGAENGE = { N: '2:NO', O: '2:O', W: '0:W', S: '5:SW' } as const
const DURCH = Object.values(DURCHGAENGE) as string[]

const ringsum = (offen: string[]): string[] => RAND.filter((k) => !offen.includes(k))

const LAGER_WAND = ['0:NW', '0:NO', '1:NW', '1:NO', '0:W', '0:SW', '3:W', '3:SW', '3:SO', '4:SW', '4:SO']

export const TEILE: TeilBauplan[] = [
  {
    id: 'K1',
    name: 'Kernteil 1',
    seiten: [
      { name: 'A', text: 'Reaktorkern, dichte Wand unten links, Wärmetauscher rechts.', kern: true, dicht: ['3:SW', '3:SO'], tauscher: ['5:O'] },
      { name: 'Lehrseite', text: 'Reaktorkern ohne Wand.', kern: true, lehre: true },
    ],
  },
  {
    id: 'K2',
    name: 'Kernteil 2',
    seiten: [
      { name: 'A', text: 'Reaktorkern, Wand mit Loch in der Mitte, Wärmetauscher links.', kern: true, dicht: ['1-2', '3-4'], loch: ['1-4'], tauscher: ['3:W'] },
      { name: 'B', text: 'Reaktorkern, dichte Wand nach unten mit Loch.', kern: true, dicht: ['3:SW', '3:SO', '4:SW', '4:SO'], loch: ['5:SW'] },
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
      { name: 'A', text: 'Trafo unten links, Turbine rechts, dichte Wand oben, Wärmetauscher rechts.', trafo: 3, turbine: [4, 5, 2], dicht: ['0:NW', '0:NO', '1:NO'], tauscher: ['5:O'] },
      { name: 'B', text: 'Trafo oben links, Turbine daneben, dichte Wand rechts mit Loch.', trafo: 0, turbine: [1, 2, 4], dicht: ['5:O', '5:SO'], loch: ['2:O'] },
    ],
  },
  {
    id: 'U1',
    name: 'Turbinenteil',
    seiten: [
      { name: 'A', text: 'Turbine unten, dichte Wand links mit Loch.', turbine: [3, 4, 1], dicht: ['0:SW', '3:W'], loch: ['0:W'] },
      { name: 'B', text: 'Turbine rechts, Wärmetauscher links.', turbine: [1, 2, 4], tauscher: ['0:SW', '3:W'], dicht: ['5:SO'] },
    ],
  },
  {
    id: 'P1',
    name: 'Rohrteil 1',
    seiten: [
      { name: 'A', text: 'Dichte Wand oben mit Loch, ein Wärmetauscher innen.', dicht: ['0:NO', '1:NW', '1:NO', '2:NW'], loch: ['2:NO'], tauscher: ['1-4'] },
      { name: 'Lehrseite', text: 'Halbe Wand nach rechts mit einem Loch.', dicht: ['5:O'], loch: ['2:O'], lehre: true },
    ],
  },
  {
    id: 'P2',
    name: 'Rohrteil 2',
    seiten: [
      { name: 'A', text: 'Dichte Wand rechts mit Loch.', dicht: ['5:O', '5:SO'], loch: ['2:O'] },
      { name: 'Lehrseite', text: 'Offen, mit Ufer.', lehre: true },
    ],
  },
  {
    id: 'P3',
    name: 'Rohrteil 3',
    seiten: [
      { name: 'A', text: 'Schräge dichte Wand innen, Wärmetauscher rechts.', dicht: ['0-3', '1-3', '1-4'], tauscher: ['5:O'] },
      { name: 'B', text: 'Dichte Wand unten mit Loch.', dicht: ['3:SW', '3:SO', '4:SW', '4:SO'], loch: ['5:SW'] },
    ],
  },
  {
    id: 'P4',
    name: 'Rohrteil 4',
    seiten: [
      { name: 'A', text: 'Dichte Wand links mit Loch, Wärmetauscher unten.', dicht: ['0:SW', '3:W'], loch: ['0:W'], tauscher: ['3:SW', '3:SO', '4:SW', '4:SO'] },
      { name: 'B', text: 'Dichter Winkel innen, Wärmetauscher oben.', dicht: ['2-5', '2-4'], tauscher: ['0:NW', '0:NO', '1:NW'] },
    ],
  },
  {
    id: 'N',
    name: 'Netzteil',
    seiten: [
      { name: 'A', text: 'Fünf Verbraucher und die Netzlast, ummauert, mit Löchern an den vier Durchgängen.', netz: true, dicht: ringsum(DURCH), loch: DURCH },
      { name: 'B', text: 'Fünf Verbraucher und die Netzlast, ummauert, mit Löchern an den vier Durchgängen.', netz: true, dicht: ringsum(DURCH), loch: DURCH },
    ],
  },
  {
    id: 'E',
    name: 'Endlagerteil',
    seiten: [
      { name: 'A', text: 'Sechs Plätze, ummauert, ein Loch oben und eins unten.', endlager: true, dicht: ringsum([DURCHGAENGE.N, DURCHGAENGE.S]), loch: [DURCHGAENGE.N, DURCHGAENGE.S] },
      { name: 'B', text: 'Sechs Plätze, ummauert, ein Loch oben und eins unten.', endlager: true, dicht: ringsum([DURCHGAENGE.N, DURCHGAENGE.S]), loch: [DURCHGAENGE.N, DURCHGAENGE.S] },
    ],
  },
  {
    id: 'L',
    name: 'Lagerhof',
    seiten: [
      { name: 'A', text: 'Vier Plätze hinter dichter Wand mit einem Loch, davor ein offener Gang.', lagerhof: [0, 1, 3, 4], dicht: [...LAGER_WAND, '1-2', '4-5'], loch: ['2-4'] },
      { name: 'B', text: 'Vier Plätze hinter dichter Wand mit einem Loch, davor ein offener Gang.', lagerhof: [0, 1, 3, 4], dicht: [...LAGER_WAND, '2-4', '4-5'], loch: ['1-2'] },
    ],
  },
]

/** Netzteil, Endlagerteil und Lagerhof. Für sie gelten die Durchgänge nicht. */
export const SONDERTEILE = ['N', 'E', 'L']

export const teilPlan = (id: string): TeilBauplan | undefined => TEILE.find((t) => t.id === id)

export function seiteVon(lage: TeilLage): Seite | undefined {
  return teilPlan(lage.id)?.seiten.find((s) => s.name === lage.seite)
}

/** Globale Platznummer eines örtlichen Platzes 0 bis 5 eines Teils. */
export const ortVon = (breite: number, lage: { x: number; y: number }, lokal: number): number =>
  (lage.y * 2 + Math.floor(lokal / 3)) * breite + lage.x * 3 + (lokal % 3)

/** Die Kante zu einer Angabe „a-b“ oder „a:Richtung“ eines Teils, oder null am Brettrand. */
export function kanteVon(b: { breite: number; hoehe: number }, lage: { x: number; y: number }, spec: string): string | null {
  let a: number
  let c: number | null
  if (spec.includes(':')) {
    const [l, r] = spec.split(':')
    a = ortVon(b.breite, lage, Number(l))
    c = schritt(b, a, r as Richtung)
  } else {
    const [l1, l2] = spec.split('-').map(Number)
    a = ortVon(b.breite, lage, l1)
    c = ortVon(b.breite, lage, l2)
  }
  return c === null ? null : kante(a, c)
}

/** Baut aus gelegten Teilen das Brett. Seiten, die nicht in TEILE stehen, kann man direkt mitgeben. */
export function baueBrett(spalten: number, reihen: number, teile: TeilLage[], seiten?: Map<TeilLage, Seite>): Brett {
  const breite = spalten * 3
  const hoehe = reihen * 2
  const n = breite * hoehe
  const b: Brett = {
    breite,
    hoehe,
    kern: Array(n).fill(false),
    ufer: Array.from({ length: n }, (_, p) => Math.floor(p / breite) === hoehe - 1),
    balken: {},
    loecher: [],
    endlager: Array(n).fill(false),
    lagerhof: Array(n).fill(false),
    turbinen: [],
    teile,
  }
  const setze = (spec: string, lage: TeilLage, art: Balken) => {
    const k = kanteVon(b, lage, spec)
    if (k !== null && b.balken[k] !== 'dicht') b.balken[k] = art
  }
  for (const lage of teile) {
    const seite = seiten?.get(lage) ?? seiteVon(lage)
    if (!seite) continue
    for (let l = 0; l < 6; l++) {
      const p = ortVon(breite, lage, l)
      if (seite.kern) b.kern[p] = true
      if (seite.endlager) b.endlager[p] = true
    }
    for (const l of seite.lagerhof ?? []) b.lagerhof[ortVon(breite, lage, l)] = true
    if (seite.turbine) b.turbinen.push(seite.turbine.map((l) => ortVon(breite, lage, l)).sort((x, y) => x - y))
    for (const s of seite.dicht ?? []) setze(s, lage, 'dicht')
    for (const s of seite.tauscher ?? []) setze(s, lage, 'tauscher')
  }
  for (const lage of teile) {
    const seite = seiten?.get(lage) ?? seiteVon(lage)
    for (const s of seite?.loch ?? []) {
      const k = kanteVon(b, lage, s)
      if (k !== null && !b.balken[k] && !b.loecher.includes(k)) b.loecher.push(k)
    }
  }
  return b
}

export function trafoOrte(teile: TeilLage[], breite: number): number[] {
  return teile.flatMap((lage) => {
    const t = seiteVon(lage)?.trafo
    return t === undefined ? [] : [ortVon(breite, lage, t)]
  })
}

/** Die sechs Plätze des Netzteils: fünf Verbraucher, dann die Netzlast. */
export function netzOrte(teile: TeilLage[], breite: number): number[] {
  const lage = teile.find((l) => seiteVon(l)?.netz)
  return lage ? [0, 1, 2, 3, 4, 5].map((l) => ortVon(breite, lage, l)) : []
}

/** Die Lehranlage: zwei mal drei Teile, immer gleich gelegt. Oben Endlager und Netz, darunter Kern und Trafo, unten zwei Rohrteile am Ufer. */
export const LEHR_TEILE: TeilLage[] = [
  { id: 'E', seite: 'A', x: 0, y: 0 },
  { id: 'N', seite: 'A', x: 1, y: 0 },
  { id: 'K1', seite: 'Lehrseite', x: 0, y: 1 },
  { id: 'T1', seite: 'Lehrseite', x: 1, y: 1 },
  { id: 'P1', seite: 'Lehrseite', x: 0, y: 2 },
  { id: 'P2', seite: 'Lehrseite', x: 1, y: 2 },
]

/** Die Zweite Anlage: drei mal drei Teile, immer gleich. Der Wärmetauscher am Kern bringt die Wärme sauber an die Turbine. */
export const ZWEITE_TEILE: TeilLage[] = [
  { id: 'L', seite: 'A', x: 0, y: 0 },
  { id: 'N', seite: 'A', x: 1, y: 0 },
  { id: 'E', seite: 'A', x: 2, y: 0 },
  { id: 'K1', seite: 'A', x: 0, y: 1 },
  { id: 'T1', seite: 'A', x: 1, y: 1 },
  { id: 'U1', seite: 'B', x: 2, y: 1 },
  { id: 'P3', seite: 'A', x: 0, y: 2 },
  { id: 'P2', seite: 'A', x: 1, y: 2 },
  { id: 'P4', seite: 'A', x: 2, y: 2 },
]

/** Fünfjahresplan: alle zwölf Teile verdeckt gemischt, in drei mal vier gelegt und je mit einer zufälligen Seite nach oben. Lehrteile liegen mit Seite A oben. */
export function zufallsTeile(holder: { rng: number }): TeilLage[] {
  const gemischt = shuffled(holder, TEILE)
  return gemischt.map((t, i) => {
    const lehr = t.seiten.some((s) => s.lehre)
    const seite = lehr ? 'A' : t.seiten[nextInt(holder, 2)].name
    return { id: t.id, seite, x: i % 3, y: Math.floor(i / 3) }
  })
}

/* ---------- Ist ein Brett spielbar? ---------- */

/** Innere Kanten eines Teils. */
export const INNEN = ['0-1', '1-2', '3-4', '4-5', '0-3', '1-3', '1-4', '2-4', '2-5']

/** Fehler einer Seite eines normalen Teils: eine Wand auf einem Durchgang oder Plätze, die innen nicht zusammenhängen. */
export function pruefeSeite(seite: Seite): string[] {
  const fehler: string[] = []
  const zu = [...(seite.dicht ?? []), ...(seite.tauscher ?? [])]
  for (const d of DURCH) if (zu.includes(d)) fehler.push(`Wand auf dem Durchgang ${d}`)
  const eltern = [0, 1, 2, 3, 4, 5]
  const w = (i: number): number => (eltern[i] === i ? i : (eltern[i] = w(eltern[i])))
  for (const k of INNEN) if (!zu.includes(k)) {
    const [a, c] = k.split('-').map(Number)
    eltern[w(a)] = w(c)
  }
  if (new Set([0, 1, 2, 3, 4, 5].map(w)).size > 1) fehler.push('Plätze hängen innen nicht zusammen')
  if (seite.trafo !== undefined && seite.turbine) {
    const t = seite.trafo
    const an = seite.turbine.some((l) => {
      const k = l < t ? `${l}-${t}` : `${t}-${l}`
      return INNEN.includes(k) && !zu.includes(k)
    })
    if (!an) fehler.push('Kein Turbinenplatz direkt am Trafo')
  }
  return fehler
}

/**
 * Prüft ein Brett mit seinen festen Teilen (Trafos, Netz): Alle freien Plätze müssen in einer Zone liegen, also jeder Kern,
 * jede Turbine, jeder Trafo, das Endlager und der Lagerhof. Und es muss einen freien Uferplatz geben, an dem Wasser ankommt.
 */
export function pruefeBrett(b: Brett, fest: Set<number>, trafos: number[]): string[] {
  const fehler: string[] = []
  const z = zonen(b)
  const frei = Array.from({ length: plaetzeZahl(b) }, (_, p) => p).filter((p) => !fest.has(p))
  const groesse = new Map<number, number>()
  for (const p of frei) groesse.set(z[p], (groesse.get(z[p]) ?? 0) + 1)
  const haupt = [...groesse.entries()].sort((x, y) => y[1] - x[1])[0]?.[0]
  const abseits = frei.filter((p) => z[p] !== haupt)
  if (abseits.length) fehler.push(`Plätze abseits: ${abseits.join(', ')}`)
  if (!frei.some((p) => b.ufer[p] && z[p] === haupt)) fehler.push('Kein freier Uferplatz')
  for (const t of trafos) {
    if (!offeneNachbarn(b, t).some((q) => !fest.has(q) && z[q] === haupt)) fehler.push(`Trafo ${t} ist eingemauert`)
  }
  return fehler
}
