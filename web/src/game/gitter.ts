import type { Chip, GameState, Tile, Zelle } from './types.ts'

const n = (t: Tile, c: Chip): number => t.chips[c] ?? 0
const add = (t: Tile, c: Chip, k: number): void => {
  t.chips[c] = Math.max(0, n(t, c) + k)
}

export const KAMMER_PLAETZE = 10
/** Höher steigt kein Würfel in der Kammer. */
export const MAX_AUGE = 6

const WASSER: Chip[] = ['wasser', 'strahl', 'schmutz']
const DAMPF: Chip[] = ['strahldampf', 'dampf', 'strahlabdampf', 'abdampf']
const URAN: Chip[] = ['uran', 'xenon']
/** Alles, was in der Kammer einen Platz belegt. */
const BELEGT: Chip[] = [...URAN, 'absorption', ...WASSER, ...DAMPF, 'waerme', 'schwarz']

export const istUran = (c: Chip | undefined): boolean => c === 'uran' || c === 'xenon'
export const istNass = (c: Chip | undefined): boolean => c !== undefined && (WASSER.includes(c) || DAMPF.includes(c))

export interface Ort {
  reihe: number
  /** Spalte in halben Schritten, damit versetzte Reihen auf dasselbe Sechseckgitter passen. */
  x2: number
}

/** Reihen zu 3 und 4 Plätzen im Wechsel, die letzte Reihe so weit wie nötig. */
export function gitterOrte(laenge: number): Ort[] {
  const out: Ort[] = []
  for (let reihe = 0; out.length < laenge; reihe++) {
    const breit = reihe % 2 === 0 ? 3 : 4
    for (let i = 0; i < breit && out.length < laenge; i++) out.push({ reihe, x2: breit === 3 ? 1 + i * 2 : i * 2 })
  }
  return out
}

export function nachbarn(laenge: number, i: number): number[] {
  const orte = gitterOrte(laenge)
  const a = orte[i]
  if (!a) return []
  const out: number[] = []
  orte.forEach((b, j) => {
    if (j === i) return
    const dr = Math.abs(a.reihe - b.reihe)
    const dx = Math.abs(a.x2 - b.x2)
    if ((dr === 0 && dx === 2) || (dr === 1 && dx === 1)) out.push(j)
  })
  return out
}

export function abstand(laenge: number, i: number, j: number): number {
  const orte = gitterOrte(laenge)
  const a = orte[i]
  const b = orte[j]
  if (!a || !b) return 99
  const dr = Math.abs(a.reihe - b.reihe)
  return dr + Math.max(0, (Math.abs(a.x2 - b.x2) - dr) / 2)
}

export function laengeVon(t: Tile): number {
  return t.gitter?.length || KAMMER_PLAETZE
}

export function leereKammer(laenge = KAMMER_PLAETZE): (Zelle | null)[] {
  return Array.from({ length: Math.max(1, laenge) }, () => null)
}

function startWurf(chip: Chip): number {
  if (WASSER.includes(chip)) return 1
  if (DAMPF.includes(chip)) return 2
  if (URAN.includes(chip)) return 1
  return 0
}

/**
 * Hält das Gitter und die Zählung der Chips gleich. Die Zählung gilt.
 * Was fehlt, kommt auf einen freien Platz, was zu viel liegt, verschwindet von hinten.
 * Danach stehen die Augenzahlen in wurf, dampfWurf und uranWurf, Reihenfolge nach Sorte und Platz.
 */
export function ordneGitter(t: Tile, laenge = laengeVon(t)): void {
  if (t.kind !== 'kammer') return
  const g = (t.gitter ?? []).slice(0, laenge)
  while (g.length < laenge) g.push(null)
  for (let i = 0; i < g.length; i++) if (g[i] && !BELEGT.includes(g[i]!.chip)) g[i] = null
  for (const c of BELEGT) {
    let da = g.filter((z) => z?.chip === c).length
    const soll = n(t, c)
    for (let i = g.length - 1; i >= 0 && da > soll; i--) {
      if (g[i]?.chip === c) {
        g[i] = null
        da--
      }
    }
    while (da < soll) {
      const frei = g.findIndex((z) => z === null)
      if (frei < 0) break
      g[frei] = { chip: c, wurf: startWurf(c) }
      da++
    }
    if (da < soll) t.chips[c] = da
  }
  t.gitter = g
  const reihe = (sorten: Chip[]) => sorten.flatMap((c) => g.filter((z): z is Zelle => z?.chip === c).map((z) => z.wurf))
  t.wurf = reihe(WASSER)
  t.dampfWurf = reihe(DAMPF)
  t.uranWurf = reihe(URAN)
}

export function freiePlaetze(t: Tile): number {
  ordneGitter(t)
  return (t.gitter ?? []).filter((z) => z === null).length
}

/** Der freie Platz, der am nächsten an `nach` liegt. Ohne Wunsch der beste Platz für diesen Chip. */
export function freierPlatz(t: Tile, chip: Chip, nach?: number): number {
  ordneGitter(t)
  const g = t.gitter ?? []
  const frei = g.map((z, i) => (z === null ? i : -1)).filter((i) => i >= 0)
  if (frei.length === 0) return -1
  if (nach !== undefined && nach >= 0 && nach < g.length) {
    return frei.sort((a, b) => abstand(g.length, nach, a) - abstand(g.length, nach, b) || a - b)[0]
  }
  return frei.sort((a, b) => wertFuer(t, chip, b) - wertFuer(t, chip, a) || a - b)[0]
}

/** Wie gut ein freier Platz für diesen Chip ist, wenn niemand einen bestimmten wählt. */
function wertFuer(t: Tile, chip: Chip, i: number): number {
  const g = t.gitter ?? []
  const um = nachbarn(g.length, i).map((j) => g[j])
  const uran = um.filter((z) => istUran(z?.chip)).length
  const nass = um.filter((z) => istNass(z?.chip)).length
  const offen = um.filter((z) => z === null).length
  if (istUran(chip)) return nass * 3 + offen - uran * 8 - um.filter((z) => z?.chip === 'absorption').length
  if (chip === 'absorption') return um.filter((z) => istUran(z?.chip) && z!.wurf > 1).length * 4 + uran * 2 - nass
  if (istNass(chip)) return uran * 4 + um.filter((z) => z?.chip === 'waerme').length
  return offen
}

/** Legt einen Chip ins Gitter, auf `nach` oder den nächsten freien Platz. Gibt den Platz zurück, -1 wenn keiner frei ist. */
export function legeInsGitter(t: Tile, zelle: Zelle, nach?: number): number {
  const i = freierPlatz(t, zelle.chip, nach)
  if (i < 0) return -1
  t.gitter![i] = { ...zelle }
  add(t, zelle.chip, 1)
  ordneGitter(t)
  return i
}

/** Nimmt einen Chip der genannten Sorten, zuerst von `von`, sonst vom nächsten passenden Platz. */
export function nimmAusGitter(t: Tile, sorten: Chip[], von?: number, passt: (z: Zelle) => boolean = () => true): Zelle | null {
  ordneGitter(t)
  const g = t.gitter ?? []
  const kandidaten = g.map((z, i) => (z && sorten.includes(z.chip) && passt(z) ? i : -1)).filter((i) => i >= 0)
  if (kandidaten.length === 0) return null
  const start = von !== undefined && von >= 0 && von < g.length ? von : undefined
  const i = start === undefined
    ? kandidaten.sort((a, b) => sorten.indexOf(g[a]!.chip) - sorten.indexOf(g[b]!.chip) || a - b)[0]
    : kandidaten.sort((a, b) => abstand(g.length, start, a) - abstand(g.length, start, b) || a - b)[0]
  const z = g[i]!
  g[i] = null
  add(t, z.chip, -1)
  ordneGitter(t)
  return z
}

/** Ein Handgriff innerhalb der Kammer: ein Chip wechselt auf einen freien Platz. */
export function umlagern(t: Tile, von: number, nach: number): boolean {
  ordneGitter(t)
  const g = t.gitter ?? []
  if (!g[von] || g[von]!.chip === 'schwarz' || nach < 0 || nach >= g.length || g[nach] !== null) return false
  g[nach] = g[von]
  g[von] = null
  ordneGitter(t)
  return true
}

export const zelleAn = (t: Tile, i: number | undefined): Zelle | null => (i === undefined ? null : (t.gitter?.[i] ?? null))

export interface KammerErgebnis {
  dampf: number
  stein: number
  /** Wärme, die auf einen freien Platz gefallen ist. */
  waerme: number
  /** Wärme, die keinen Platz mehr gefunden hat. Dann schmilzt der Kern. */
  ohnePlatz: number
  uranHoch: number[]
  uranAufEins: number
}

/**
 * Rundenende in der Kammer. Alles geht vom Stand vor dem Rundenende aus.
 * Jedes Uran hebt jeden Wasserwürfel neben sich um seine Augenzahl und jedes Uran neben sich um 1.
 * Liegt Absorption neben einem Uran, wird es nicht gehoben. Uran, das nicht gehoben wurde, fällt auf 1.
 * Ein Wasserwürfel steigt höchstens auf 6, jede Stufe darüber wird Wärme auf einem freien Platz.
 * Liegende Wärme hebt danach einen Wasserwürfel neben sich um 1 und ist verbraucht.
 */
export function heizeKammer(s: GameState, t: Tile): KammerErgebnis {
  ordneGitter(t)
  const g = t.gitter ?? []
  const L = g.length
  const vor = g.map((z) => (z ? { ...z } : null))
  const out: KammerErgebnis = { dampf: 0, stein: 0, waerme: 0, ohnePlatz: 0, uranHoch: [], uranAufEins: 0 }
  const hebNass = Array.from({ length: L }, () => 0)
  const hebUran = Array.from({ length: L }, () => 0)
  const gebremst = (i: number) => nachbarn(L, i).some((j) => vor[j]?.chip === 'absorption')
  for (let u = 0; u < L; u++) {
    const z = vor[u]
    if (!z || !istUran(z.chip)) continue
    for (const j of nachbarn(L, u)) {
      const nb = vor[j]
      if (!nb) continue
      if (istNass(nb.chip)) hebNass[j] += Math.max(1, z.wurf)
      else if (istUran(nb.chip) && !gebremst(j)) hebUran[j] += 1
    }
  }
  const ueber: { i: number; k: number }[] = []
  for (let i = 0; i < L; i++) {
    const z = vor[i]
    if (!z) continue
    if (istUran(z.chip)) {
      if (hebUran[i] > 0) {
        g[i] = { chip: z.chip, wurf: Math.min(MAX_AUGE, Math.max(1, z.wurf) + hebUran[i]) }
        out.uranHoch.push(g[i]!.wurf)
      } else {
        if (z.wurf > 1) out.uranAufEins++
        g[i] = { chip: z.chip, wurf: 1 }
      }
    } else if (istNass(z.chip) && hebNass[i] > 0) {
      ueber.push(...hebe(s, g, i, hebNass[i], out))
    }
  }
  for (let i = 0; i < L; i++) {
    if (vor[i]?.chip !== 'waerme' || g[i]?.chip !== 'waerme') continue
    const ziel = nachbarn(L, i).find((j) => istNass(g[j]?.chip) && g[j]!.wurf < MAX_AUGE)
    if (ziel === undefined) continue
    g[i] = null
    ueber.push(...hebe(s, g, ziel, 1, out))
  }
  for (const { i, k } of ueber) {
    for (let w = 0; w < k; w++) {
      const frei = g.map((z, j) => (z === null ? j : -1)).filter((j) => j >= 0).sort((a, b) => abstand(L, i, a) - abstand(L, i, b) || a - b)[0]
      if (frei === undefined) {
        out.ohnePlatz++
        continue
      }
      g[frei] = { chip: 'waerme', wurf: 0 }
      out.waerme++
    }
  }
  for (let st = 0; st < out.stein; st++) {
    const frei = g.findIndex((z) => z === null)
    if (frei >= 0) g[frei] = { chip: 'schwarz', wurf: 0 }
  }
  for (const c of BELEGT) t.chips[c] = g.filter((z) => z?.chip === c).length
  t.gitter = g
  ordneGitter(t)
  return out
}

/** Hebt einen Wasserwürfel. Ab 2 ist er Dampf. Was über 6 hinausgeht, kommt als Wärme zurück. */
function hebe(s: GameState, g: (Zelle | null)[], i: number, k: number, out: KammerErgebnis): { i: number; k: number }[] {
  const z = g[i]!
  const roh = Math.max(1, z.wurf) + k
  const wurf = Math.min(MAX_AUGE, roh)
  let chip = z.chip
  if (WASSER.includes(chip) && wurf >= 2) {
    if (chip === 'schmutz') out.stein++
    chip = s.mechanics.strahlung ? 'strahldampf' : 'dampf'
    out.dampf++
  }
  g[i] = { chip, wurf }
  return roh > MAX_AUGE ? [{ i, k: roh - MAX_AUGE }] : []
}
