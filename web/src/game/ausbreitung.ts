export type Richtung = 'NS' | 'SN' | 'WO' | 'OW'

export const W8_PHASEN: Record<number, [Richtung, Richtung]> = {
  1: ['NS', 'WO'],
  2: ['NS', 'OW'],
  3: ['SN', 'WO'],
  4: ['SN', 'OW'],
  5: ['WO', 'NS'],
  6: ['WO', 'SN'],
  7: ['OW', 'NS'],
  8: ['OW', 'SN'],
}

export const RICHTUNG_TEXT: Record<Richtung, string> = {
  NS: 'Nord → Süd',
  SN: 'Süd → Nord',
  WO: 'West → Ost',
  OW: 'Ost → West',
}

export interface Kante {
  a: number
  b: number
  /** Reihe oder Spalte, die gerade ausgewertet wird. */
  linie: number[]
  richtung: Richtung
}

/**
 * Eine Richtung liefert jede Kante ihrer Achse genau einmal.
 * Zweite Leserichtung bleibt fest: Spalten von West nach Ost, Reihen von Nord nach Süd.
 */
export function kantenDerRichtung(breite: number, hoehe: number, richtung: Richtung): Kante[] {
  const out: Kante[] = []
  const zelle = (r: number, c: number) => r * breite + c
  if (richtung === 'NS' || richtung === 'SN') {
    const reihen = richtung === 'NS' ? [...Array(hoehe - 1).keys()] : [...Array(hoehe - 1).keys()].map((i) => hoehe - 1 - i)
    for (const r of reihen) {
      const sued = richtung === 'NS' ? r + 1 : r - 1
      const linie = Array.from({ length: breite }, (_, c) => zelle(r, c))
      for (let c = 0; c < breite; c++) out.push({ a: zelle(r, c), b: zelle(sued, c), linie, richtung })
    }
    return out
  }
  const spalten = richtung === 'WO' ? [...Array(breite - 1).keys()] : [...Array(breite - 1).keys()].map((i) => breite - 1 - i)
  for (const c of spalten) {
    const ost = richtung === 'WO' ? c + 1 : c - 1
    const linie = Array.from({ length: hoehe }, (_, r) => zelle(r, c))
    for (let r = 0; r < hoehe; r++) out.push({ a: zelle(r, c), b: zelle(r, ost), linie, richtung })
  }
  return out
}

export function kantenDerRunde(breite: number, hoehe: number, w8: number): Kante[] {
  const phasen = W8_PHASEN[w8]
  if (!phasen) throw new Error(`W8 ${w8} gibt es nicht.`)
  return [...kantenDerRichtung(breite, hoehe, phasen[0]), ...kantenDerRichtung(breite, hoehe, phasen[1])]
}
