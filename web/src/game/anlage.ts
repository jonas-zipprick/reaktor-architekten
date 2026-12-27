import { TILE_INFO, istSlot } from './tiles.ts'
import type { Chip, GameState, Tile, TileKind } from './types.ts'

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    tiles: s.tiles.map((t) => ({ ...t, chips: { ...t.chips }, wurf: t.wurf?.slice(), dampfWurf: t.dampfWurf?.slice(), uranWurf: t.uranWurf?.slice(), lage: t.lage?.map((w) => ({ ...w })) })),
    players: s.players.map((p) => ({ ...p, hand: p.hand.slice() })),
    bedarf: s.bedarf.slice(),
    bedarfStapel: s.bedarfStapel.slice(),
    verschleissStapel: s.verschleissStapel.slice(),
    kartenStapel: s.kartenStapel.slice(),
    log: s.log.slice(),
    kette: s.kette.slice(),
    stats: {
      ...s.stats,
      nutzung: { ...s.stats.nutzung },
      karten: { ...s.stats.karten },
      schichtBuch: s.stats.schichtBuch.slice(),
    },
  }
}

export const n = (t: Tile, c: Chip): number => t.chips[c] ?? 0

export function add(t: Tile, c: Chip, k: number): void {
  t.chips[c] = Math.max(0, (t.chips[c] ?? 0) + k)
}

export const wasser = (t: Tile): number => n(t, 'wasser') + n(t, 'schmutz') + n(t, 'strahl')
export const frisch = (t: Tile): number => n(t, 'dampf') + n(t, 'strahldampf')
export const abdampf = (t: Tile): number => n(t, 'abdampf') + n(t, 'strahlabdampf')
export const dampf = (t: Tile): number => frisch(t) + abdampf(t)
export const uranAuf = (t: Tile): number => n(t, 'uran') + n(t, 'xenon')

export const absorptionAuf = (t: Tile): number => n(t, 'absorption')

export function uranInKammern(s: GameState): number {
  return alle(s, 'kammer').reduce((a, k) => a + uranAuf(k), 0)
}

/** Summe der gewürfelten Uran-Augenzahlen in allen Kammern. Ungewürfeltes zählt noch nicht. */
export function uranAugenInKammern(s: GameState): number {
  return alle(s, 'kammer').reduce((a, k) => {
    const zahl = uranAuf(k)
    let summe = 0
    for (let i = 0; i < zahl; i++) summe += Math.max(0, k.uranWurf?.[i] ?? 0)
    return a + summe
  }, 0)
}

export function absorptionImReaktor(s: GameState): number {
  return alle(s, 'kammer').reduce((a, k) => a + absorptionAuf(k), 0)
}

/** Nächster Balkenstand, bevor die Hitze daraus wird. */
export function naechsteKritikalitaet(s: GameState, extra = 0): number {
  if (uranInKammern(s) <= 0) return 0
  return Math.max(0, s.kritikalitaet + uranAugenInKammern(s) - absorptionImReaktor(s) + extra)
}

export function plaetze(s: GameState, t: Tile): number {
  return istSlot(t.kind) ? Math.max(0, s.balance.plaetze[t.kind]) : 0
}

/** Plätze, die nicht schwarz belegt sind. */
export function heil(s: GameState, t: Tile): number {
  return Math.max(0, plaetze(s, t) - n(t, 'schwarz'))
}

export function kaputt(s: GameState, t: Tile): boolean {
  return istSlot(t.kind) && heil(s, t) <= 0
}

export function freiWasser(s: GameState, t: Tile): number {
  if (t.kind === 'fluss') return 99
  if (t.kind === 'kammer') return Math.max(0, s.balance.kammerWasser - wasser(t) - dampf(t))
  if (t.kind === 'tauscher') return Math.max(0, heil(s, t) - wasser(t) - dampf(t) - n(t, 'waerme'))
  if (t.kind === 'kondensator') return Math.max(0, heil(s, t) - wasser(t) - dampf(t))
  if (t.kind === 'becken') return Math.max(0, heil(s, t) - wasser(t))
  return 0
}

export function freiDampf(s: GameState, t: Tile): number {
  if (t.kind === 'entgaser') return kaputt(s, t) ? 0 : Math.max(0, 1 - dampf(t))
  if (t.kind === 'turbine') return Math.max(0, heil(s, t) - dampf(t) - wasser(t))
  return Math.max(0, heil(s, t) - dampf(t))
}

export const alle = (s: GameState, kind: TileKind): Tile[] => s.tiles.filter((t) => t.kind === kind)

export function eins(s: GameState, kind: TileKind): Tile {
  const t = s.tiles.find((x) => x.kind === kind)
  if (!t) throw new Error(`Feld fehlt: ${kind}`)
  return t
}

export const feld = (s: GameState, id: string): Tile | undefined => s.tiles.find((t) => t.id === id)

export const amNetz = (s: GameState): boolean => s.gekoppelt

/** Drehzahl, ab der die Kopplung zum ersten Mal erlaubt ist. */
export function koppelSchwelle(s: GameState): number {
  if (alle(s, 'automatik').some((a) => !kaputt(s, a))) return Math.min(6, s.balance.syncDrehzahl)
  return s.balance.syncDrehzahl
}

export function bedarfJetzt(s: GameState, i = 0): number {
  const roh = s.bedarf[i] ?? 0
  const kammern = alle(s, 'kammer').length
  const basis = roh + Math.max(0, kammern - 1) * s.balance.bedarfProKammer + Math.min(s.balance.bedarfMaxZuwachs, s.bedarfStufe * s.balance.bedarfZuwachs)
  return Math.max(0, i === 0 ? basis + s.bedarfKorrektur : basis)
}

export function handgriffeFuer(s: GameState, rundenInSchicht: number): number {
  const b = s.balance
  if (!s.mechanics.muedigkeit) return b.handgriffe
  const muede = Math.max(0, rundenInSchicht - b.frischeRunden + 1)
  return Math.max(b.minHandgriffe, b.handgriffe - muede)
}

/** „Kammer 1“, „Kammer 2“ nur, wenn es mehrere gibt. */
export function benennen(tiles: Tile[]): void {
  const zahl: Partial<Record<TileKind, number>> = {}
  for (const t of tiles) zahl[t.kind] = (zahl[t.kind] ?? 0) + 1
  const lauf: Partial<Record<TileKind, number>> = {}
  for (const t of tiles) {
    lauf[t.kind] = (lauf[t.kind] ?? 0) + 1
    t.name = (zahl[t.kind] ?? 0) > 1 ? `${TILE_INFO[t.kind].name} ${lauf[t.kind]}` : TILE_INFO[t.kind].name
  }
}
