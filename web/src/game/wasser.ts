import { add, n, wasser } from './anlage.ts'
import { legeInsGitter, nimmAusGitter, ordneGitter } from './gitter.ts'
import type { Chip, GameState, Tile } from './types.ts'

const WASSER: Chip[] = ['wasser', 'strahl', 'schmutz']
const DAMPF: Chip[] = ['strahldampf', 'dampf', 'strahlabdampf', 'abdampf']
const URAN: Chip[] = ['uran', 'xenon']

export const istWasserChip = (chip: Chip | null): boolean => chip === 'wasser' || chip === 'strahl' || chip === 'schmutz'
export const istDampfChip = (chip: Chip | null): boolean =>
  chip === 'dampf' || chip === 'strahldampf' || chip === 'abdampf' || chip === 'strahlabdampf'
export const istUranChip = (chip: Chip | null): boolean => chip === 'uran' || chip === 'xenon'
export const istWuerfelChip = (chip: Chip | null): boolean => istWasserChip(chip) || istDampfChip(chip) || istUranChip(chip)

/** Hält die Augenzahlen so lang wie die liegenden Würfel. Wasser startet bei 1, Dampf bei 2, Uran ungewürfelt bei 0. */
export function gleicheWuerfe(t: Tile): void {
  if (t.kind === 'kammer') {
    ordneGitter(t)
    return
  }
  t.wurf = passe(t.wurf, wasser(t), 1)
  t.dampfWurf = passe(t.dampfWurf, dampfZahl(t), 2)
  t.uranWurf = passe(t.uranWurf, n(t, 'uran') + n(t, 'xenon'), 0)
}

function dampfZahl(t: Tile): number {
  return n(t, 'dampf') + n(t, 'strahldampf') + n(t, 'abdampf') + n(t, 'strahlabdampf')
}

function passe(liste: number[] | undefined, laenge: number, fuell: number): number[] {
  const out = (liste ?? []).slice(0, Math.max(0, laenge))
  while (out.length < laenge) out.push(fuell)
  return out.map((w) => (Number.isFinite(w) ? w : fuell))
}

function indexVon(t: Tile, sorte: Chip, ordnung: Chip[]): number {
  let i = 0
  for (const c of ordnung) {
    if (c === sorte) return i
    i += n(t, c)
  }
  return -1
}

function nimm(t: Tile, sorte: Chip, ordnung: Chip[], liste: 'wurf' | 'dampfWurf' | 'uranWurf', fuell: number, platz?: number): number {
  if (t.kind === 'kammer') return nimmAusGitter(t, [sorte], platz)?.wurf ?? fuell
  gleicheWuerfe(t)
  const i = indexVon(t, sorte, ordnung)
  const wurf = i >= 0 ? (t[liste]?.[i] ?? fuell) : fuell
  if (i >= 0) t[liste]?.splice(i, 1)
  add(t, sorte, -1)
  gleicheWuerfe(t)
  return wurf
}

function lege(t: Tile, sorte: Chip, ordnung: Chip[], liste: 'wurf' | 'dampfWurf' | 'uranWurf', wurf: number, platz?: number): void {
  if (t.kind === 'kammer') {
    legeInsGitter(t, { chip: sorte, wurf }, platz)
    return
  }
  gleicheWuerfe(t)
  const i = indexVon(t, sorte, ordnung) + n(t, sorte)
  add(t, sorte, 1)
  t[liste] = t[liste] ?? []
  t[liste]!.splice(Math.max(0, i), 0, wurf)
  gleicheWuerfe(t)
}

/** Nimmt den nächsten Wasserwürfel dieser Sorte und seine Augenzahl. */
export function nimmWasserChip(t: Tile, sorte: Chip, platz?: number): number {
  return nimm(t, sorte, WASSER, 'wurf', 1, platz)
}

/** Legt einen Wasserwürfel ab. Frisches Wasser zeigt 1. */
export function legeWasserChip(t: Tile, sorte: Chip, wurf = 1, platz?: number): void {
  lege(t, sorte, WASSER, 'wurf', Math.max(1, wurf), platz)
}

export function nimmDampfChip(t: Tile, sorte: Chip, platz?: number): number {
  if (!DAMPF.includes(sorte)) {
    add(t, sorte, -1)
    return 2
  }
  return nimm(t, sorte, DAMPF, 'dampfWurf', 2, platz)
}

export function legeDampfChip(t: Tile, sorte: Chip, wurf = 2, platz?: number): void {
  if (!DAMPF.includes(sorte)) {
    add(t, sorte, 1)
    return
  }
  lege(t, sorte, DAMPF, 'dampfWurf', Math.max(1, wurf), platz)
}

export function nimmUranChip(t: Tile, sorte: Chip = 'uran', platz?: number): number {
  return nimm(t, sorte, URAN, 'uranWurf', 0, platz)
}

export function legeUranChip(t: Tile, sorte: Chip, wurf = 0, platz?: number): void {
  lege(t, sorte, URAN, 'uranWurf', Math.max(0, wurf), platz)
}

/** Summe der Uran-Augenzahlen auf diesem Feld. Ungewürfeltes zählt noch nicht. */
export function uranAugen(t: Tile): number {
  gleicheWuerfe(t)
  return (t.uranWurf ?? []).reduce((a, w) => a + Math.max(0, w), 0)
}

export interface HitzeErgebnis {
  dampf: number
  stein: number
  zahlen: number[]
}

/**
 * Jede Hitze hebt einen flüssigen Wasserwürfel um 1.
 * Ab 2 wird daraus Dampf. Der Würfel bleibt und zeigt die neue Zahl.
 * So arbeitet der Wärmetauscher.
 */
export function hebeMitHitze(s: GameState, t: Tile): HitzeErgebnis {
  gleicheWuerfe(t)
  const out: HitzeErgebnis = { dampf: 0, stein: 0, zahlen: [] }
  while (n(t, 'waerme') > 0 && wasser(t) > 0) {
    const sorte: Chip = n(t, 'strahl') > 0 ? 'strahl' : n(t, 'wasser') > 0 ? 'wasser' : 'schmutz'
    const bisher = nimmWasserChip(t, sorte)
    const zahl = Math.min(3, Math.max(1, bisher) + 1)
    add(t, 'waerme', -1)
    const dampf: Chip = t.kind === 'kammer' && s.mechanics.strahlung ? 'strahldampf' : sorte === 'strahl' && s.mechanics.strahlung ? 'strahldampf' : 'dampf'
    legeDampfChip(t, dampf, zahl)
    out.dampf++
    out.zahlen.push(zahl)
    if (sorte === 'schmutz') out.stein++
  }
  gleicheWuerfe(t)
  return out
}

/**
 * Frischer Dampf auf der Turbine zeigt danach 1 weniger.
 * Zeigt der Würfel 1, ist er wieder Wasser und bleibt auf der Turbine.
 * Nur ein Würfel über 1 bleibt Dampf.
 */
export function frischZuAbdampf(t: Tile): void {
  gleicheWuerfe(t)
  const zahlen = t.dampfWurf ?? []
  const strahlFrisch = n(t, 'strahldampf')
  const sauberFrisch = n(t, 'dampf')
  const strahlAlt = n(t, 'strahlabdampf')
  const sauberAlt = n(t, 'abdampf')
  const strahlZahlen = zahlen.slice(0, strahlFrisch)
  const sauberZahlen = zahlen.slice(strahlFrisch, strahlFrisch + sauberFrisch)
  const altStrahl = zahlen.slice(strahlFrisch + sauberFrisch, strahlFrisch + sauberFrisch + strahlAlt)
  const altSauber = zahlen.slice(strahlFrisch + sauberFrisch + strahlAlt, strahlFrisch + sauberFrisch + strahlAlt + sauberAlt)
  t.chips.dampf = 0
  t.chips.strahldampf = 0
  t.chips.abdampf = 0
  t.chips.strahlabdampf = 0
  const dampfZahlen: number[] = []
  const kuehle = (wurf: number, strahlend: boolean) => {
    const zahl = Math.max(1, wurf - 1)
    if (zahl <= 1) legeWasserChip(t, strahlend ? 'strahl' : 'wasser', 1)
    else {
      add(t, strahlend ? 'strahlabdampf' : 'abdampf', 1)
      dampfZahlen.push(zahl)
    }
  }
  for (const wurf of strahlZahlen) kuehle(wurf, true)
  for (const wurf of sauberZahlen) kuehle(wurf, false)
  for (const wurf of altStrahl) {
    if (wurf <= 1) legeWasserChip(t, 'strahl', 1)
    else {
      add(t, 'strahlabdampf', 1)
      dampfZahlen.push(wurf)
    }
  }
  for (const wurf of altSauber) {
    if (wurf <= 1) legeWasserChip(t, 'wasser', 1)
    else {
      add(t, 'abdampf', 1)
      dampfZahlen.push(wurf)
    }
  }
  t.dampfWurf = dampfZahlen
  gleicheWuerfe(t)
}

/**
 * Am Rundenende senkt der Kondensator jeden Dampfwürfel um 1.
 * Zeigt er dann 1, ist er wieder Wasser. Wasser zeigt schon 1 und bleibt so.
 */
export function kuehleImKondensator(t: Tile): { wasser: number; dampf: number[] } {
  gleicheWuerfe(t)
  const zahlen = t.dampfWurf ?? []
  const sorten: Chip[] = []
  for (const c of DAMPF) for (let k = 0; k < n(t, c); k++) sorten.push(c)
  for (const c of DAMPF) t.chips[c] = 0
  t.dampfWurf = []
  const out = { wasser: 0, dampf: [] as number[] }
  sorten.forEach((sorte, i) => {
    const strahlend = sorte === 'strahldampf' || sorte === 'strahlabdampf'
    const zahl = Math.max(1, (zahlen[i] ?? 2) - 1)
    if (zahl <= 1) {
      legeWasserChip(t, strahlend ? 'strahl' : 'wasser', 1)
      out.wasser++
    } else {
      legeDampfChip(t, strahlend ? 'strahlabdampf' : 'abdampf', zahl)
      out.dampf.push(zahl)
    }
  })
  gleicheWuerfe(t)
  return out
}

/** Augenzahl des Würfels an diesem Anzeigeplatz. */
export function wurfAmPlatz(t: Tile, chip: Chip | null, gesehen: { wasser: number; dampf: number; uran: number }): number {
  if (!chip) return 0
  gleicheWuerfe(t)
  if (istWasserChip(chip)) {
    const wurf = t.wurf?.[gesehen.wasser] ?? 1
    gesehen.wasser++
    return wurf
  }
  if (istDampfChip(chip)) {
    const wurf = t.dampfWurf?.[gesehen.dampf] ?? 2
    gesehen.dampf++
    return wurf
  }
  if (istUranChip(chip)) {
    const wurf = t.uranWurf?.[gesehen.uran] ?? 0
    gesehen.uran++
    return wurf
  }
  return 0
}

/** Augenzahlen der Würfel, in derselben Reihenfolge wie die Chips in der Hand. */
export function handWuerfe(t: Tile, chips: Chip[]): number[] {
  gleicheWuerfe(t)
  if (t.kind === 'fluss') return chips.map((c) => (istWasserChip(c) ? 1 : 0))
  const nehmen = (ordnung: Chip[], zahlen: number[] | undefined, fuell: number) => {
    const rest: Partial<Record<Chip, number[]>> = {}
    let i = 0
    for (const sorte of ordnung) {
      rest[sorte] = []
      for (let k = 0; k < n(t, sorte); k++) rest[sorte]!.push(zahlen?.[i++] ?? fuell)
    }
    return rest
  }
  const wasserRest = nehmen(WASSER, t.wurf, 1)
  const dampfRest = nehmen(DAMPF, t.dampfWurf, 2)
  const uranRest = nehmen(URAN, t.uranWurf, 0)
  return chips.map((chip) => {
    if (istWasserChip(chip)) return wasserRest[chip]?.shift() ?? 1
    if (istDampfChip(chip)) return dampfRest[chip]?.shift() ?? 2
    if (istUranChip(chip)) return uranRest[chip]?.shift() ?? 0
    return 0
  })
}
