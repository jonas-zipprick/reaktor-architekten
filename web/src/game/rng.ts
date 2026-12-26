export function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Zustand liegt im Spielstand. So liefert Rückgängig und erneutes Ausführen dasselbe Ergebnis. */
export function nextInt(holder: { rng: number }, max: number): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0
  let t = holder.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296
  return Math.floor(value * Math.max(1, max))
}

export function shuffled<T>(holder: { rng: number }, items: readonly T[]): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(holder, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
