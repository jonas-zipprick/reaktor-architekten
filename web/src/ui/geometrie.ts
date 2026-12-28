import type { Brett } from '../game/types.ts'

/** Spitze Sechsecke mit Radius 1. Ungerade Reihen sind um einen halben Platz nach rechts versetzt. */
export const BREITE = Math.sqrt(3)
export const REIHE = 1.5

export function mitte(b: { breite: number }, p: number): { x: number; y: number } {
  const r = Math.floor(p / b.breite)
  const c = p % b.breite
  return { x: (c + 0.5 * (r % 2) + 0.5) * BREITE, y: r * REIHE + 1 }
}

export function brettMass(b: { breite: number; hoehe: number }): { w: number; h: number } {
  return { w: (b.breite + 0.5) * BREITE, h: (b.hoehe - 1) * REIHE + 2 }
}

export function sechseck(x: number, y: number, r = 1): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30)
    pts.push(`${(x + r * Math.cos(a)).toFixed(3)},${(y + r * Math.sin(a)).toFixed(3)}`)
  }
  return pts.join(' ')
}

/** Die gemeinsame Seite zweier benachbarter Plätze. */
export function seite(b: Brett, p: number, q: number): { x1: number; y1: number; x2: number; y2: number } {
  const a = mitte(b, p)
  const c = mitte(b, q)
  const mx = (a.x + c.x) / 2
  const my = (a.y + c.y) / 2
  const d = Math.hypot(c.x - a.x, c.y - a.y) || 1
  const px = -(c.y - a.y) / d
  const py = (c.x - a.x) / d
  return { x1: mx + px * 0.5, y1: my + py * 0.5, x2: mx - px * 0.5, y2: my - py * 0.5 }
}

/** Die Ecke zwischen drei Plätzen. */
export function ecke(b: Brett, plaetze: number[]): { x: number; y: number } {
  const m = plaetze.map((p) => mitte(b, p))
  return { x: m.reduce((s, v) => s + v.x, 0) / m.length, y: m.reduce((s, v) => s + v.y, 0) / m.length }
}
