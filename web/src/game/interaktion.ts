import type { Richtung } from './ausbreitung.ts'
import { balkenZwischen } from './brett.ts'
import type { GameState } from './types.ts'

export interface WirkungKante {
  text: string
  geaendert: number[]
  schaden: number
  gestiegen: number[]
}

/** Früher für Stabpaare. Die Neutronenregel braucht keine Kantenmerkung mehr. */
export interface KantenKontext {
  verbunden: Set<string>
}

export const neuerKontext = (): KantenKontext => ({ verbunden: new Set() })

const leer: WirkungKante = { text: '', geaendert: [], schaden: 0, gestiegen: [] }

function setze(s: GameState, p: number, wert: number): void {
  const z = s.plaetze[p]
  if (!z) return
  z.wert = Math.max(s.balance.minWert, Math.min(s.balance.maxWert, wert))
}

/** Eine Kante, eine Regel. Leere Felder und abgeschaltete Stoffe tun nichts. Uran steigt nicht mehr über die Kante. */
export function werteKante(s: GameState, a: number, b: number, _kontext: KantenKontext = neuerKontext()): WirkungKante {
  if (s.brett.balken[a < b ? `${a}-${b}` : `${b}-${a}`] === 'dicht') return leer
  const za = s.plaetze[a]
  const zb = s.plaetze[b]
  if (!za || !zb) return leer
  return leer
}

const SCHRITT: Record<Richtung, [number, number]> = {
  NS: [1, 0],
  SN: [-1, 0],
  WO: [0, 1],
  OW: [0, -1],
}

const WORT: Record<Richtung, string> = {
  NS: 'Süden',
  SN: 'Norden',
  WO: 'Osten',
  OW: 'Westen',
}

export interface FrequenzFlug {
  von: number
  nach: number
  text: string
  menge: number
}

/** Frequenzwürfel in der gewählten Richtung. Dieselbe Leserichtung wie die Wärme. */
export function frequenzQuellen(s: GameState, richtung: Richtung): number[] {
  const { breite, hoehe } = s.brett
  const zelle = (r: number, c: number) => r * breite + c
  const out: number[] = []
  if (richtung === 'NS' || richtung === 'SN') {
    const reihen = richtung === 'NS' ? [...Array(hoehe).keys()] : [...Array(hoehe).keys()].map((i) => hoehe - 1 - i)
    for (const r of reihen) for (let c = 0; c < breite; c++) if (s.plaetze[zelle(r, c)]?.teil === 'elektrizitaet') out.push(zelle(r, c))
    return out
  }
  const spalten = richtung === 'WO' ? [...Array(breite).keys()] : [...Array(breite).keys()].map((i) => breite - 1 - i)
  for (const c of spalten) for (let r = 0; r < hoehe; r++) if (s.plaetze[zelle(r, c)]?.teil === 'elektrizitaet') out.push(zelle(r, c))
  return out
}

function nachbarInRichtung(s: GameState, p: number, richtung: Richtung): number | null {
  const [dr, dc] = SCHRITT[richtung]
  const r = Math.floor(p / s.brett.breite) + dr
  const c = (p % s.brett.breite) + dc
  if (r < 0 || c < 0 || r >= s.brett.hoehe || c >= s.brett.breite) return null
  const q = r * s.brett.breite + c
  if (balkenZwischen(s.brett, p, q) === 'dicht') return null
  return q
}

/** Eine höhere Frequenz gibt 1 in Flugrichtung an eine niedrigere. Umgekehrt passiert nichts. */
export function sendeFrequenz(s: GameState, von: number, richtung: Richtung): FrequenzFlug | null {
  if (!s.balance.frequenzTausch) return null
  const quelle = s.plaetze[von]
  if (!quelle || quelle.teil !== 'elektrizitaet') return null
  const nach = nachbarInRichtung(s, von, richtung)
  if (nach === null) return null
  const ziel = s.plaetze[nach]
  if (!ziel || ziel.teil !== 'elektrizitaet') return null
  const vorherVon = quelle.wert
  const vorherNach = ziel.wert
  if (vorherVon <= vorherNach || vorherVon - 1 < s.balance.minWert || vorherNach + 1 > s.balance.maxWert) {
    return {
      von,
      nach,
      menge: 0,
      text: `Frequenz ${vorherVon} sendet nach ${WORT[richtung]} auf Frequenz ${vorherNach}.\nÜbertragung: 0\nErgebnis: Frequenz ${vorherVon} und Frequenz ${vorherNach}`,
    }
  }
  setze(s, von, vorherVon - 1)
  setze(s, nach, vorherNach + 1)
  return {
    von,
    nach,
    menge: 1,
    text: `Frequenz ${vorherVon} sendet nach ${WORT[richtung]} auf Frequenz ${vorherNach}.\nÜbertragung: 1\nErgebnis: Frequenz ${s.plaetze[von]!.wert} und Frequenz ${s.plaetze[nach]!.wert}`,
  }
}
