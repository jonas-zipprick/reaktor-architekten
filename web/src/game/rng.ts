export function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function nextUint(state: number): { state: number; value: number } {
  let t = (state + 0x6d2b79f5) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296
  return { state: t >>> 0, value }
}

export function randInt(state: number, maxExclusive: number): { state: number; value: number } {
  if (maxExclusive <= 0) return { state, value: 0 }
  const step = nextUint(state)
  return { state: step.state, value: Math.floor(step.value * maxExclusive) }
}

export function shuffle<T>(items: T[], state: number): { items: T[]; state: number } {
  const copy = items.slice()
  let s = state
  for (let i = copy.length - 1; i > 0; i--) {
    const roll = randInt(s, i + 1)
    s = roll.state
    const j = roll.value
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return { items: copy, state: s }
}
