import { add, n, wasser } from './anlage.ts'
import { nextInt } from './rng.ts'
import type { Chip, GameState, Tile } from './types.ts'

const WASSER: Chip[] = ['wasser', 'strahl', 'schmutz']
const DAMPF: Chip[] = ['strahldampf', 'dampf', 'strahlabdampf', 'abdampf']
const URAN: Chip[] = ['uran', 'xenon']

export const istWasserChip = (chip: Chip | null): boolean => chip === 'wasser' || chip === 'strahl' || chip === 'schmutz'
export const istDampfChip = (chip: Chip | null): boolean =>
  chip === 'dampf' || chip === 'strahldampf' || chip === 'abdampf' || chip === 'strahlabdampf'
export const istUranChip = (chip: Chip | null): boolean => chip === 'uran' || chip === 'xenon'
export const istWuerfelChip = (chip: Chip | null): boolean => istWasserChip(chip) || istDampfChip(chip) || istUranChip(chip)

const KAMMER_WASSER: Chip[] = ['wasser', 'strahl', 'schmutz']
const KAMMER_DAMPF: Chip[] = ['strahldampf', 'dampf', 'strahlabdampf', 'abdampf']

function kammerZahl(t: Tile): number {
  return wasser(t) + dampfZahl(t)
}

function lagePasst(t: Tile): boolean {
  const lage = t.lage
  if (!lage || lage.length !== kammerZahl(t)) return false
  const zahl: Partial<Record<Chip, number>> = {}
  for (const w of lage) {
    if (!istWasserChip(w.chip) && !istDampfChip(w.chip)) return false
    zahl[w.chip] = (zahl[w.chip] ?? 0) + 1
  }
  for (const c of [...KAMMER_WASSER, ...KAMMER_DAMPF]) {
    if ((zahl[c] ?? 0) !== n(t, c)) return false
  }
  return true
}

function lageAusWuerfen(t: Tile): { chip: Chip; wurf: number }[] {
  const lage: { chip: Chip; wurf: number }[] = []
  let wi = 0
  for (const chip of KAMMER_WASSER) {
    for (let k = 0; k < n(t, chip); k++) lage.push({ chip, wurf: t.wurf?.[wi++] ?? 1 })
  }
  let di = 0
  for (const chip of KAMMER_DAMPF) {
    for (let k = 0; k < n(t, chip); k++) lage.push({ chip, wurf: t.dampfWurf?.[di++] ?? 2 })
  }
  return lage
}

/** Schreibt die Kammerreihe zurück in die Würfel-Listen. */
export function schreibeLage(t: Tile): void {
  if (t.kind !== 'kammer') return
  const lage = t.lage ?? []
  for (const c of [...KAMMER_WASSER, ...KAMMER_DAMPF]) t.chips[c] = 0
  const wurf: number[] = []
  const dampfWurf: number[] = []
  for (const chip of KAMMER_WASSER) {
    for (const w of lage) {
      if (w.chip !== chip) continue
      add(t, chip, 1)
      wurf.push(Math.max(1, w.wurf))
    }
  }
  for (const chip of KAMMER_DAMPF) {
    for (const w of lage) {
      if (w.chip !== chip) continue
      add(t, chip, 1)
      dampfWurf.push(Math.max(1, w.wurf))
    }
  }
  t.wurf = wurf
  t.dampfWurf = dampfWurf
  t.lage = lage.map((w) => ({ chip: w.chip, wurf: Math.max(1, w.wurf) }))
}

/** Hält die Augenzahlen so lang wie die liegenden Würfel. Wasser startet bei 1, Dampf bei 2, Uran ungewürfelt bei 0. */
export function gleicheWuerfe(t: Tile): void {
  t.wurf = passe(t.wurf, wasser(t), 1)
  t.dampfWurf = passe(t.dampfWurf, dampfZahl(t), 2)
  t.uranWurf = passe(t.uranWurf, n(t, 'uran') + n(t, 'xenon'), 0)
  if (t.kind !== 'kammer') {
    t.lage = undefined
    return
  }
  if (!lagePasst(t)) t.lage = lageAusWuerfen(t)
  else schreibeLage(t)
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

function nimm(t: Tile, sorte: Chip, ordnung: Chip[], liste: 'wurf' | 'dampfWurf' | 'uranWurf', fuell: number): number {
  gleicheWuerfe(t)
  if (t.kind === 'kammer' && t.lage && (istWasserChip(sorte) || istDampfChip(sorte))) {
    const i = t.lage.findIndex((w) => w.chip === sorte)
    const wurf = i >= 0 ? t.lage[i].wurf : fuell
    if (i >= 0) t.lage.splice(i, 1)
    schreibeLage(t)
    gleicheWuerfe(t)
    return wurf
  }
  const i = indexVon(t, sorte, ordnung)
  const wurf = i >= 0 ? (t[liste]?.[i] ?? fuell) : fuell
  if (i >= 0) t[liste]?.splice(i, 1)
  add(t, sorte, -1)
  gleicheWuerfe(t)
  return wurf
}

function lege(t: Tile, sorte: Chip, ordnung: Chip[], liste: 'wurf' | 'dampfWurf' | 'uranWurf', wurf: number): void {
  gleicheWuerfe(t)
  if (t.kind === 'kammer' && (istWasserChip(sorte) || istDampfChip(sorte))) {
    t.lage = t.lage ?? []
    t.lage.push({ chip: sorte, wurf })
    schreibeLage(t)
    gleicheWuerfe(t)
    return
  }
  const i = indexVon(t, sorte, ordnung) + n(t, sorte)
  add(t, sorte, 1)
  t[liste] = t[liste] ?? []
  t[liste]!.splice(Math.max(0, i), 0, wurf)
  gleicheWuerfe(t)
}

/** Nimmt den nächsten Wasserwürfel dieser Sorte und seine Augenzahl. */
export function nimmWasserChip(t: Tile, sorte: Chip): number {
  return nimm(t, sorte, WASSER, 'wurf', 1)
}

/** Legt einen Wasserwürfel ab. Frisches Wasser zeigt 1. */
export function legeWasserChip(t: Tile, sorte: Chip, wurf = 1): void {
  lege(t, sorte, WASSER, 'wurf', Math.max(1, wurf))
}

export function nimmDampfChip(t: Tile, sorte: Chip): number {
  if (!DAMPF.includes(sorte)) {
    add(t, sorte, -1)
    return 2
  }
  return nimm(t, sorte, DAMPF, 'dampfWurf', 2)
}

export function legeDampfChip(t: Tile, sorte: Chip, wurf = 2): void {
  if (!DAMPF.includes(sorte)) {
    add(t, sorte, 1)
    return
  }
  lege(t, sorte, DAMPF, 'dampfWurf', Math.max(1, wurf))
}

export function nimmUranChip(t: Tile, sorte: Chip = 'uran'): number {
  return nimm(t, sorte, URAN, 'uranWurf', 0)
}

export function legeUranChip(t: Tile, sorte: Chip, wurf = 0): void {
  lege(t, sorte, URAN, 'uranWurf', Math.max(0, wurf))
}

/** Summe der Uran-Augenzahlen auf diesem Feld. Ungewürfeltes zählt noch nicht. */
export function uranAugen(t: Tile): number {
  gleicheWuerfe(t)
  return (t.uranWurf ?? []).reduce((a, w) => a + Math.max(0, w), 0)
}

/** Würfelt jedes noch ungewürfelte Uran in der Kammer mit 1, 2 oder 3. */
export function wuerfleUran(s: GameState, t: Tile): number[] {
  if (t.kind !== 'kammer') return []
  gleicheWuerfe(t)
  const gewuerfelt: number[] = []
  t.uranWurf = (t.uranWurf ?? []).map((w) => {
    if (w > 0) return w
    const wurf = nextInt(s, 3) + 1
    gewuerfelt.push(wurf)
    return wurf
  })
  return gewuerfelt
}

export interface HitzeErgebnis {
  dampf: number
  stein: number
  zahlen: number[]
}

/** So weit darf dieser Uranwürfel den Würfel unter sich erhitzen. Wasser zeigt 1, Dampf beginnt bei 2. */
function deckel(auge: number): number {
  if (auge <= 1) return 2
  return Math.min(3, auge)
}

/**
 * Die Uranwürfel verteilen die Hitze in der Kammer.
 * Der Würfel darüber zählt: zuerst der Würfel darunter, bis zu seiner Augenzahl, höchstens 3.
 * Was von der Augenzahl übrig ist, geht zum Würfel rechts daneben.
 * Übrige Hitze des Balkens läuft danach von links nach rechts, ein Würfel steigt höchstens auf 3.
 */
export function hebeNachUran(s: GameState, t: Tile): HitzeErgebnis {
  gleicheWuerfe(t)
  const out: HitzeErgebnis = { dampf: 0, stein: 0, zahlen: [] }
  if (t.kind !== 'kammer') return hebeMitHitze(s, t)
  const lage = t.lage ?? []
  const uran = t.uranWurf ?? []

  const hebe = (i: number): boolean => {
    const w = lage[i]
    if (!w || w.wurf >= 3 || n(t, 'waerme') <= 0) return false
    const warWasser = istWasserChip(w.chip)
    w.wurf = Math.min(3, Math.max(1, w.wurf) + 1)
    add(t, 'waerme', -1)
    if (warWasser && w.wurf >= 2) {
      const dampfChip: Chip = s.mechanics.strahlung ? 'strahldampf' : 'dampf'
      if (w.chip === 'schmutz') out.stein++
      w.chip = dampfChip
      out.dampf++
    }
    out.zahlen.push(w.wurf)
    return true
  }

  for (let u = 0; u < uran.length; u++) {
    let punkte = Math.max(0, uran[u] ?? 0)
    const ziel = deckel(uran[u] ?? 0)
    let i = u
    while (punkte > 0 && n(t, 'waerme') > 0 && i < lage.length) {
      if (lage[i].wurf >= ziel || lage[i].wurf >= 3) {
        i++
        continue
      }
      if (!hebe(i)) break
      punkte--
    }
  }

  let i = 0
  while (n(t, 'waerme') > 0 && i < lage.length) {
    if (lage[i].wurf >= 3) {
      i++
      continue
    }
    if (!hebe(i)) break
  }

  t.lage = lage
  schreibeLage(t)
  gleicheWuerfe(t)
  return out
}

/**
 * Jede Hitze hebt einen flüssigen Wasserwürfel um 1.
 * Ab 2 wird daraus Dampf. Der Würfel bleibt und zeigt die neue Zahl.
 * In der Kammer ohne Uran bleibt diese alte Verteilung, der Wärmetauscher nutzt sie immer.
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
