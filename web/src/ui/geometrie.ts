/** Quadratisches Raster. Norden ist oben. */
export const ZELLE = 1

export function mitte(b: { breite: number }, p: number): { x: number; y: number } {
  const r = Math.floor(p / b.breite)
  const c = p % b.breite
  return { x: c + 0.5, y: r + 0.5 }
}

export function brettMass(b: { breite: number; hoehe: number }): { w: number; h: number } {
  return { w: b.breite, h: b.hoehe }
}
