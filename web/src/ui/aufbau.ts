import { n, plaetze } from '../game/anlage.ts'
import type { Chip, Fam, GameState, Tile } from '../game/types.ts'
import { gitterOrte } from '../game/gitter.ts'
import { gleicheWuerfe, istDampfChip, istWasserChip, wurfAmPlatz } from '../game/wasser.ts'

/** Ein gedruckter Kreis auf dem Feld, belegt oder leer. Koordinaten im Feld: Breite 200, Höhe 230, Mitte 0/0. */
export interface Platz {
  x: number
  y: number
  r: number
  chip: Chip | null
  fam: Fam | null
  ring: 'wasser' | 'uran' | 'absorption' | 'waerme' | 'dampf' | 'maschine' | 'gitter' | 'keiner'
  /** Gewürfelte Augenzahl, 0 wenn keine. */
  wurf?: number
  /** Platz im Kammergitter. */
  zelle?: number
}

function reihe(anzahl: number, y: number, breite: number, rMax: number): { x: number; y: number; r: number }[] {
  const schritt = Math.min(rMax * 2 + 5, breite / Math.max(1, anzahl))
  const r = Math.min(rMax, schritt / 2 - 1)
  return Array.from({ length: anzahl }, (_, i) => ({ x: (i - (anzahl - 1) / 2) * schritt, y, r }))
}

/** Verteilt Plätze auf ein bis drei Reihen. */
function block(anzahl: number, klein: boolean): { x: number; y: number; r: number }[] {
  const plus = klein ? 2 : 0
  if (anzahl <= 0) return []
  if (anzahl <= 2) return reihe(anzahl, 22, 150, 24 + plus)
  if (anzahl === 3) return reihe(3, 22, 172, 23 + plus)
  if (anzahl === 4) return reihe(4, 22, 184, 20 + plus)
  if (anzahl <= 6) {
    const oben = Math.ceil(anzahl / 2)
    return [...reihe(oben, 1, 170, 20 + plus), ...reihe(anzahl - oben, 46, 170, 20 + plus)]
  }
  if (anzahl <= 8) {
    const oben = Math.ceil(anzahl / 2)
    return [...reihe(oben, 1, 184, 19 + plus), ...reihe(anzahl - oben, 43, 176, 19 + plus)]
  }
  const je = Math.ceil(anzahl / 3)
  const oben = Math.min(je, anzahl)
  const mitte = Math.min(je, anzahl - oben)
  return [...reihe(oben, -8, 186, 16), ...reihe(mitte, 24, 186, 16), ...reihe(anzahl - oben - mitte, 56, 160, 16)]
}

const FAM: Record<Chip, Fam | null> = {
  wasser: 'wasser', schmutz: 'wasser', strahl: 'wasser', dampf: 'dampf', strahldampf: 'dampf', abdampf: 'dampf', strahlabdampf: 'dampf', uran: 'uran', xenon: 'uran',
  absorption: 'absorption', waerme: 'waerme', schwarz: 'schwarz', gruen: null, dreh: 'dreh', stecker: 'stecker', strom: 'strom',
}

function fuelle(orte: { x: number; y: number; r: number }[], inhalt: Chip[], schwarz: number, ring: Platz['ring']): Platz[] {
  return orte.map((o, i) => {
    const vonRechts = orte.length - 1 - i
    const chip = vonRechts < schwarz ? 'schwarz' : (inhalt[i] ?? null)
    return { ...o, chip, fam: chip ? FAM[chip] : null, ring }
  })
}

const mal = (t: Tile, c: Chip): Chip[] => Array.from({ length: n(t, c) }, () => c)
const wasserChips = (t: Tile): Chip[] => [...mal(t, 'wasser'), ...mal(t, 'strahl'), ...mal(t, 'schmutz')]

function mitWurf(t: Tile, plaetzeListe: Platz[]): Platz[] {
  const gesehen = { wasser: 0, dampf: 0, uran: 0 }
  return plaetzeListe.map((p) => {
    if (!p.chip) return p
    const wurf = wurfAmPlatz(t, p.chip, gesehen)
    return { ...p, wurf }
  })
}

export function aufbau(s: GameState, t: Tile, klein: boolean): Platz[] {
  if (t.kind === 'kammer') return kammerPlaetze(t, klein)
  return mitWurf(t, legePlaetze(s, t, klein))
}

/** Mittelpunkte der Kammerplätze im Feld. Benachbarte Plätze liegen gleich weit auseinander. */
export function kammerOrte(laenge: number, klein: boolean): { x: number; y: number; r: number }[] {
  const orte = gitterOrte(laenge)
  const reihen = Math.max(1, ...orte.map((o) => o.reihe + 1))
  const schritt = Math.min(klein ? 46 : 44, 92 / Math.max(1, reihen - 1) / 0.866, 184 / 4)
  const dy = schritt * 0.866
  const r = Math.min(klein ? 21 : 19.5, schritt / 2 - 1.5)
  const oben = 12 - ((reihen - 1) * dy) / 2
  return orte.map((o) => ({ x: (o.x2 - 3) * (schritt / 2), y: oben + o.reihe * dy, r }))
}

function kammerPlaetze(t: Tile, klein: boolean): Platz[] {
  gleicheWuerfe(t)
  const g = t.gitter ?? []
  return kammerOrte(g.length, klein).map((o, i) => {
    const z = g[i]
    if (!z) return { ...o, chip: null, fam: null, ring: 'gitter', zelle: i }
    const fam = FAM[z.chip]
    const ring: Platz['ring'] = fam === 'uran' ? 'uran' : fam === 'absorption' ? 'absorption' : fam === 'waerme' ? 'waerme' : fam === 'schwarz' ? 'maschine' : 'wasser'
    return { ...o, chip: z.chip, fam, ring, zelle: i, wurf: istWasserChip(z.chip) || istDampfChip(z.chip) || z.chip === 'uran' || z.chip === 'xenon' ? z.wurf : 0 }
  })
}

/** Der Kammerplatz unter dem Tipp, auch wenn er leer ist. */
export function zelleBei(plaetzeListe: Platz[], x: number, y: number): number | undefined {
  let best: { i: number; d: number } | null = null
  for (const p of plaetzeListe) {
    if (p.zelle === undefined) continue
    const d = Math.hypot(p.x - x, p.y - y)
    if (d <= p.r + 6 && (!best || d < best.d)) best = { i: p.zelle, d }
  }
  return best?.i
}

function legePlaetze(s: GameState, t: Tile, klein: boolean): Platz[] {
  const p = plaetze(s, t)
  const schwarz = n(t, 'schwarz')
  switch (t.kind) {
    case 'stab':
      return fuelle(block(p, klein), mal(t, 'absorption'), schwarz, 'absorption')
    case 'kondensator':
      return fuelle(block(p, klein), [...wasserChips(t), ...mal(t, 'strahlabdampf'), ...mal(t, 'abdampf')], schwarz, 'wasser')
    case 'becken':
      return fuelle(block(p, klein), wasserChips(t), schwarz, 'wasser')
    case 'tauscher':
      return fuelle(block(p, klein), [...wasserChips(t), ...mal(t, 'strahldampf'), ...mal(t, 'dampf'), ...mal(t, 'waerme')], schwarz, 'wasser')
    case 'trommel':
    case 'bypass':
    case 'druck':
    case 'sicherheit':
    case 'entgaser':
      return fuelle(block(p, klein), [...mal(t, 'dampf'), ...mal(t, 'strahldampf'), ...mal(t, 'abdampf'), ...mal(t, 'strahlabdampf')], schwarz, 'dampf')
    case 'kuehlturm':
      return fuelle(block(p, klein), mal(t, 'waerme'), schwarz, 'waerme')
    case 'filter':
    case 'endlager':
      return fuelle(block(p, klein), mal(t, 'schwarz'), 0, 'maschine')
    case 'turbine': {
      const chips = fuelle(reihe(p, 62, 132, 10.5), [...mal(t, 'wasser'), ...mal(t, 'strahl'), ...mal(t, 'schmutz'), ...mal(t, 'strahldampf'), ...mal(t, 'dampf'), ...mal(t, 'strahlabdampf'), ...mal(t, 'abdampf')], schwarz, 'dampf')
      if (s.gekoppelt && n(t, 'dreh') > 0) chips.push({ x: -72, y: 8, r: 13, chip: 'strom', fam: 'strom', ring: 'keiner' })
      return chips
    }
    case 'generator': {
      const oben = Math.ceil(p / 2)
      const orte = [...reihe(oben, 41, 170, 11), ...reihe(p - oben, 65, 116, 11)]
      const stecker: Platz[] = n(t, 'stecker') > 0 ? [{ x: 0, y: -4, r: 23, chip: 'stecker', fam: 'stecker', ring: 'keiner' }] : [{ x: 0, y: -4, r: 23, chip: null, fam: null, ring: 'keiner' }]
      return [...stecker, ...fuelle(orte, [], schwarz, 'maschine')]
    }
    case 'netz': {
      const chips = mal(t, 'strom').slice(0, 4)
      if (chips.length === 0) return []
      return fuelle(reihe(chips.length, 78, 120, 11), chips, 0, 'keiner')
    }
    case 'fluss': {
      const marken = [...mal(t, 'schwarz'), ...mal(t, 'gruen')]
      const zeigen = marken.slice(0, 8)
      return [
        { x: -52, y: 14, r: klein ? 27 : 25, chip: 'wasser', fam: 'wasser', ring: 'keiner' },
        ...zeigen.map((chip, i): Platz => ({ x: 6 + (i % 4) * 25 - (i > 3 ? 6 : 0), y: i < 4 ? 2 : 32, r: 12.5, chip, fam: chip === 'schwarz' ? 'schwarz' : null, ring: 'keiner' })),
      ]
    }
    case 'lager': {
      const da = n(t, 'uran')
      if (da <= 0) return [{ x: 0, y: 20, r: 22, chip: null, fam: null, ring: 'uran' }]
      return fuelle(block(da, klein), mal(t, 'uran'), 0, 'uran')
    }
    default:
      return fuelle(block(p, klein), t.kind === 'bremse' ? mal(t, 'dreh') : [], schwarz, 'maschine')
  }
}

/**
 * Der Chip unter dem Tipp. Liegt der Punkt auf einem Chip, gilt genau dieser.
 * Ohne klare Wahl gilt die Vorgabe, sonst der nächste Chip, den man nehmen darf.
 */
export function naechsteFam(plaetzeListe: Platz[], x: number, y: number, erlaubt: Fam[], dreh: boolean, fluss = false, vorgabe: Fam | null = null): Fam | null {
  let klar: Platz | null = null
  let klarD = Infinity
  for (const p of plaetzeListe) {
    if (!p.chip) continue
    const d = Math.hypot(p.x - x, p.y - y)
    if (d <= p.r + 1 && d < klarD) {
      klar = p
      klarD = d
    }
  }
  if (klar) return klar.fam && erlaubt.includes(klar.fam) ? klar.fam : null
  if (vorgabe && erlaubt.includes(vorgabe)) return vorgabe
  let best: { fam: Fam; d: number } | null = null
  for (const p of plaetzeListe) {
    if (!p.fam || !erlaubt.includes(p.fam)) continue
    let d = Math.hypot((p.x - x) * 0.6, p.y - y) - p.r
    // Der Fluss dient fast immer als Wasserquelle. Altlasten bekommt nur, wer sie wirklich antippt.
    if (fluss && p.fam === 'schwarz' && Math.hypot(p.x - x, p.y - y) > p.r + 3) d += 60
    if (!best || d < best.d) best = { fam: p.fam, d }
  }
  if (dreh && erlaubt.includes('dreh')) {
    const d = Math.hypot(x * 0.6, y - 10) - 40
    if (!best || d < best.d) best = { fam: 'dreh', d }
  }
  return best?.fam ?? null
}
