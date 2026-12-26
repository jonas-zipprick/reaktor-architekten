import type { Tile } from '../game/types.ts'
import type { Lage } from './layout.ts'

/** Dieselbe Silhouette wie das gezeichnete Sechseck, in Feldkoordinaten. */
const ECKEN: [number, number][] = [
  [0, -113],
  [98, -57],
  [98, 57],
  [0, 113],
  [-98, 57],
  [-98, -57],
]

function imSechseck(x: number, y: number): boolean {
  let drin = false
  for (let i = 0, j = ECKEN.length - 1; i < ECKEN.length; j = i++) {
    const [xi, yi] = ECKEN[i]
    const [xj, yj] = ECKEN[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin
  }
  return drin
}

/** Feldkoordinaten eines Bildschirmpunkts auf einem Feld. Entspricht der Lage des gezeichneten Sechsecks. */
export function feldPunkt(lage: Lage, index: number, px: number, py: number): { x: number; y: number } | null {
  const p = lage.punkte[index]
  if (!p || lage.w <= 0) return null
  const breite = lage.w * 0.975
  const hoehe = breite * 1.19
  const links = p.x - lage.w * 0.4875
  const oben = p.y - lage.w * 0.4875 * 1.16
  return { x: ((px - links) / breite) * 200 - 100, y: ((py - oben) / hoehe) * 238 - 116 }
}

/**
 * Das sichtbare Feld unter dem Punkt. Die rechteckigen Feldflächen überlappen,
 * deshalb zählt nur das Sechseck. Liegen zwei übereinander, gewinnt das obere.
 */
export function feldUnter(tiles: Pick<Tile, 'id'>[], lage: Lage, px: number, py: number): { index: number; x: number; y: number } | null {
  let treffer: { index: number; x: number; y: number } | null = null
  for (let i = 0; i < tiles.length; i++) {
    const punkt = feldPunkt(lage, i, px, py)
    if (!punkt || !imSechseck(punkt.x, punkt.y)) continue
    treffer = { index: i, x: punkt.x, y: punkt.y }
  }
  return treffer
}
