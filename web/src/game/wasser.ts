import { add, n, wasser } from './anlage.ts'
import { nextInt } from './rng.ts'
import type { Chip, GameState, Tile } from './types.ts'

const WASSER: Chip[] = ['wasser', 'strahl', 'schmutz']
const DAMPF: Chip[] = ['strahldampf', 'dampf']

export const kocht = (t: Tile): boolean => t.kind === 'kammer' || t.kind === 'tauscher'

/** Hält die gewürfelten Augenzahlen so lang wie die liegenden Chips. Fehlende Würfe zählen als ungewürfelt. */
export function gleicheWuerfe(t: Tile): void {
  t.wurf = passe(t.wurf, wasser(t))
  t.dampfWurf = passe(t.dampfWurf, n(t, 'dampf') + n(t, 'strahldampf'))
}

function passe(liste: number[] | undefined, laenge: number): number[] {
  const out = (liste ?? []).slice(0, Math.max(0, laenge))
  while (out.length < laenge) out.push(0)
  return out
}

function indexVon(t: Tile, sorte: Chip, ordnung: Chip[]): number {
  let i = 0
  for (const c of ordnung) {
    if (c === sorte) return i
    i += n(t, c)
  }
  return -1
}

/** Nimmt den nächsten Wasserchip dieser Sorte und seine Augenzahl. */
export function nimmWasserChip(t: Tile, sorte: Chip): number {
  gleicheWuerfe(t)
  const i = indexVon(t, sorte, WASSER)
  const wurf = i >= 0 ? (t.wurf?.[i] ?? 0) : 0
  if (i >= 0) t.wurf?.splice(i, 1)
  add(t, sorte, -1)
  gleicheWuerfe(t)
  return wurf
}

/** Legt einen Wasserchip ab. Die Augenzahl 0 heißt: noch nicht gewürfelt. */
export function legeWasserChip(t: Tile, sorte: Chip, wurf = 0): void {
  gleicheWuerfe(t)
  const i = indexVon(t, sorte, WASSER) + n(t, sorte)
  add(t, sorte, 1)
  t.wurf = t.wurf ?? []
  t.wurf.splice(Math.max(0, i), 0, wurf)
  gleicheWuerfe(t)
}

export function nimmDampfChip(t: Tile, sorte: Chip): number {
  gleicheWuerfe(t)
  const i = DAMPF.includes(sorte) ? indexVon(t, sorte, DAMPF) : -1
  const wurf = i >= 0 ? (t.dampfWurf?.[i] ?? 0) : 0
  if (i >= 0) t.dampfWurf?.splice(i, 1)
  add(t, sorte, -1)
  gleicheWuerfe(t)
  return wurf
}

export function legeDampfChip(t: Tile, sorte: Chip, wurf = 0): void {
  if (!DAMPF.includes(sorte)) {
    add(t, sorte, 1)
    return
  }
  gleicheWuerfe(t)
  const i = indexVon(t, sorte, DAMPF) + n(t, sorte)
  add(t, sorte, 1)
  t.dampfWurf = t.dampfWurf ?? []
  t.dampfWurf.splice(Math.max(0, i), 0, wurf)
  gleicheWuerfe(t)
}

export interface WurfErgebnis {
  fluessig: number
  dampf: number
  wuerfe: number[]
}

/**
 * Würfelt ungewürfeltes Wasser in Kammer oder Wärmetauscher.
 * 1 bleibt flüssig. 2 oder 3 wird sofort Dampf. Die Zahl bleibt am Chip sichtbar.
 */
export function wuerfleWasser(s: GameState, t: Tile): WurfErgebnis {
  const leer = { fluessig: 0, dampf: 0, wuerfe: [] as number[] }
  if (!kocht(t)) return leer
  gleicheWuerfe(t)
  const chips: { sorte: Chip; wurf: number }[] = []
  let i = 0
  for (const sorte of WASSER) {
    for (let k = 0; k < n(t, sorte); k++) chips.push({ sorte, wurf: t.wurf?.[i++] ?? 0 })
  }
  if (chips.every((c) => c.wurf > 0)) return leer
  for (const sorte of WASSER) t.chips[sorte] = 0
  t.wurf = []
  const out: WurfErgebnis = { fluessig: 0, dampf: 0, wuerfe: [] }
  for (const chip of chips) {
    const wurf = chip.wurf > 0 ? chip.wurf : nextInt(s, 3) + 1
    out.wuerfe.push(wurf)
    if (wurf === 1) {
      legeWasserChip(t, chip.sorte === 'schmutz' ? 'wasser' : chip.sorte, 1)
      out.fluessig++
    } else {
      legeDampfChip(t, t.kind === 'kammer' && s.mechanics.strahlung ? 'strahldampf' : 'dampf', wurf)
      out.dampf++
    }
  }
  gleicheWuerfe(t)
  return out
}

export function wurfText(ziel: string, w: WurfErgebnis): string {
  if (w.wuerfe.length === 0) return ''
  const zahlen = w.wuerfe.join(', ')
  if (w.dampf === 0) return `Wasser gewürfelt: ${zahlen}. Es bleibt flüssig.`
  if (w.fluessig === 0) return `Wasser gewürfelt: ${zahlen}. Es wird sofort Dampf in ${ziel}.`
  return `Wasser gewürfelt: ${zahlen}. 1 bleibt flüssig, 2 oder 3 wird Dampf in ${ziel}.`
}

/** Dampf, der gerade erst aus dem Wasserwurf entstand und die Kammer noch kühlen muss. */
export function frischerDampf(t: Tile): number {
  gleicheWuerfe(t)
  return (t.dampfWurf ?? []).filter((w) => w > 0).length
}

/** Nach dem Kühlen ist der Würfeldampf gewöhnlicher Dampf und darf fort. */
export function kuehlungFertig(t: Tile): void {
  gleicheWuerfe(t)
  t.dampfWurf = (t.dampfWurf ?? []).map(() => 0)
}

/** Augenzahl des Chips an diesem Anzeigeplatz, sonst 0. */
export function wurfAmPlatz(t: Tile, chip: Chip | null, gesehen: { wasser: number; dampf: number }): number {
  if (!chip) return 0
  if (chip === 'wasser' || chip === 'strahl' || chip === 'schmutz') {
    const wurf = t.wurf?.[gesehen.wasser] ?? 0
    gesehen.wasser++
    return wurf
  }
  if (chip === 'dampf' || chip === 'strahldampf') {
    const wurf = t.dampfWurf?.[gesehen.dampf] ?? 0
    gesehen.dampf++
    return wurf
  }
  return 0
}
