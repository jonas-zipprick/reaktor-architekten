/** Überträgt Wärme vom wärmeren zum kälteren Würfel. Beide Seiten liefern dasselbe Ergebnis. */
export function tauscheWaerme(a: number, b: number, minDiff: number, maxMenge: number, minWert: number, maxWert: number): { a: number; b: number; menge: number } {
  const diff = Math.abs(a - b)
  if (diff < minDiff || maxMenge <= 0) return { a, b, menge: 0 }
  const sicher = Math.floor(diff / 2)
  let menge = Math.min(maxMenge, sicher)
  if (menge <= 0) return { a, b, menge: 0 }
  const warm = a > b ? a : b
  const kalt = a > b ? b : a
  let neuWarm = warm - menge
  let neuKalt = kalt + menge
  if (neuWarm < minWert) {
    menge -= minWert - neuWarm
    neuWarm = minWert
    neuKalt = kalt + menge
  }
  if (neuKalt > maxWert) {
    menge -= neuKalt - maxWert
    neuKalt = maxWert
    neuWarm = warm - menge
  }
  if (menge <= 0 || neuKalt > neuWarm) return { a, b, menge: 0 }
  return a > b ? { a: neuWarm, b: neuKalt, menge } : { a: neuKalt, b: neuWarm, menge }
}
