import type { Fam, GameState, Tile, TileKind } from './types.ts'

export interface Weg {
  fam: Fam
  von: string
  nach: string
}

const WASSER_QUELLE: TileKind[] = ['fluss', 'kammer', 'kondensator', 'becken', 'tauscher', 'turbine']
const WASSER_ZIEL: TileKind[] = ['fluss', 'kammer', 'kondensator', 'becken', 'tauscher']
const DAMPF_ZIEL: TileKind[] = ['turbine', 'trommel', 'bypass', 'druck', 'sicherheit', 'entgaser', 'kondensator', 'fluss']
const DAMPF_QUELLE: TileKind[] = ['kammer', 'trommel', 'druck', 'bypass', 'tauscher', 'turbine', 'entgaser', 'sicherheit']
const WAERME_QUELLE: TileKind[] = ['kammer', 'tauscher', 'kuehlturm']

/** Chiparten, die von diesem Feld überhaupt fortgetragen werden dürfen. */
export function familienVon(kind: TileKind): Fam[] {
  switch (kind) {
    case 'fluss':
      return ['wasser', 'schwarz']
    case 'lager':
      return ['uran']
    case 'kammer':
      return ['wasser', 'dampf', 'uran', 'absorption', 'waerme']
    case 'stab':
      return ['absorption', 'schwarz']
    case 'kondensator':
    case 'becken':
      return ['wasser', 'schwarz']
    case 'tauscher':
      return ['wasser', 'dampf', 'waerme', 'schwarz']
    case 'trommel':
    case 'druck':
    case 'bypass':
    case 'entgaser':
    case 'sicherheit':
      return ['dampf', 'schwarz']
    case 'turbine':
      return ['wasser', 'dampf', 'dreh', 'strom', 'schwarz']
    case 'generator':
      return ['stecker', 'schwarz']
    case 'netz':
      return ['strom']
    case 'filter':
    case 'endlager':
      return ['schwarz']
    case 'kuehlturm':
      return ['waerme', 'schwarz']
    case 'bremse':
      return ['dreh', 'schwarz']
    default:
      return ['schwarz']
  }
}

/**
 * Ob die Regeln diesen Weg überhaupt vorsehen.
 * Füllstand, leere Quelle und ein klemmendes Feld ändern daran nichts:
 * die Leitung gehört zur Anlage, nicht zum gerade möglichen Zug.
 */
export function darfWeg(_s: GameState, fam: Fam, from: Tile, to: Tile): boolean {
  if (from.id === to.id) return false
  switch (fam) {
    case 'wasser':
      return WASSER_QUELLE.includes(from.kind) && WASSER_ZIEL.includes(to.kind)
    case 'uran':
      return uranWeg(from, to)
    case 'absorption':
      return absorptionWeg(from, to)
    case 'dampf':
      return DAMPF_QUELLE.includes(from.kind) && DAMPF_ZIEL.includes(to.kind)
    case 'waerme':
      if (!WAERME_QUELLE.includes(from.kind)) return false
      if (to.kind === 'kuehlturm') return from.kind !== 'kuehlturm'
      if (to.kind === 'tauscher') return true
      return from.kind === 'kuehlturm' && to.kind === 'fluss'
    case 'schwarz':
      if (from.kind === 'lager' || from.kind === 'netz' || from.kind === 'kammer') return false
      if (to.kind === 'fluss') return true
      return to.kind === 'endlager' && from.kind !== 'endlager'
    case 'dreh':
      if (from.kind === 'turbine' && to.kind === 'bremse') return true
      return from.kind === 'bremse' && (to.kind === 'turbine' || to.kind === 'fluss')
    case 'stecker':
      return (from.kind === 'generator' && to.kind === 'netz') || (from.kind === 'netz' && to.kind === 'generator')
    case 'strom':
      return (from.kind === 'turbine' && to.kind === 'netz') || (from.kind === 'netz' && to.kind === 'turbine')
  }
}

function uranWeg(from: Tile, to: Tile): boolean {
  if (from.kind === 'lager' && to.kind === 'kammer') return true
  if (from.kind === 'kammer' && (to.kind === 'lager' || to.kind === 'notaus')) return true
  return false
}

function absorptionWeg(from: Tile, to: Tile): boolean {
  return (from.kind === 'stab' && to.kind === 'kammer') || (from.kind === 'kammer' && to.kind === 'stab')
}

/** Jeder Weg, den ein Klick heute als Leitung zeigen würde, unabhängig vom Füllstand. */
export function anlagenWege(s: GameState): Weg[] {
  const out: Weg[] = []
  for (const from of s.tiles) {
    for (const fam of familienVon(from.kind)) {
      for (const to of s.tiles) {
        if (darfWeg(s, fam, from, to)) out.push({ fam, von: from.id, nach: to.id })
      }
    }
  }
  return out
}
