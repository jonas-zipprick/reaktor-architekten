import { CORE_KINDS, KIND_LABEL } from './config'
import type { Balance, ComponentKind, GameState, Tile } from './types'

export function cloneState(state: GameState): GameState {
  return structuredClone(state)
}

export function tileById(state: GameState, id: string): Tile | undefined {
  return state.tiles.find((tile) => tile.id === id)
}

export function tilesOf(state: GameState, kind: ComponentKind): Tile[] {
  return state.tiles.filter((tile) => tile.kind === kind)
}

export function isCore(kind: ComponentKind): boolean {
  return CORE_KINDS.includes(kind)
}

let tileSeq = 1

export function resetTileSeq(value = 1): void {
  tileSeq = value
}

export function makeTile(kind: ComponentKind, q: number, r: number, label?: string): Tile {
  const id = `${kind}-${tileSeq++}`
  return {
    id,
    kind,
    q,
    r,
    label: label ?? KIND_LABEL[kind],
    faceDown: false,
    wear: 0,
    running: false,
    power: 0,
    fuel: 0,
    poisonedFuel: 0,
    heat: 0,
    water: 0,
    dirty: 0,
    steam: 0,
    dirtySteam: 0,
    hot: 0,
    hotDirty: 0,
    hotSteam: 0,
    hotDirtySteam: 0,
    radioactive: false,
    radioWaste: 0,
    endBonus: 0,
    filterLoad: 0,
    waste: 0,
    linkedChamberId: null,
    usedThisRound: 0,
    ignoreWear: false,
  }
}

export function baseCapacity(tile: Tile, balance: Balance): number {
  switch (tile.kind) {
    case 'brennkammer':
      return balance.chamberHeatCapacity
    case 'dampferzeuger':
      return balance.generatorWaterCapacity
    case 'wasserzufuhr':
      return balance.intakeStorage
    case 'kuehlwasserbecken':
      return balance.pondCapacity
    case 'wasserpumpe':
      return balance.pumpCapacity
    case 'bypassventil':
      return balance.bypassCapacity
    case 'turbinenventil':
      return balance.turbineEconomic
    case 'druckbehaelter':
      return balance.vesselCapacity
    case 'kondensator':
      return balance.condenserCapacity
    case 'deaerator':
      return balance.deaeratorClean
    case 'sicherheitsventil':
      return balance.safetyCapacity
    case 'turbinenbremse':
      return balance.brakeAmount
    case 'werkstatt':
      return balance.workshopRepair
    case 'abfalllager':
      return balance.wasteCapacity
    case 'wasserfilter':
      return balance.filterCapacity
    case 'kuehlturm':
      return balance.coolingTowerHeat
    case 'turbine':
      return balance.turbineEconomic
    case 'dampfsammler':
      return balance.collectorBuffer
    case 'waermetauscher':
      return balance.exchangerCapacity
    case 'dekontamination':
      return balance.deconCapacity
    case 'rueckhaltebecken':
      return balance.retentionCapacity
    case 'endlager':
      return balance.endCapacity + tile.endBonus
    default:
      return balance.defaultDurability
  }
}

export function effectiveWear(tile: Tile): number {
  return tile.ignoreWear ? 0 : tile.wear
}

export function usableCapacity(tile: Tile, balance: Balance): number {
  return Math.max(0, baseCapacity(tile, balance) - effectiveWear(tile))
}

export function isBroken(tile: Tile, balance: Balance): boolean {
  return usableCapacity(tile, balance) <= 0
}

export function waterAmount(tile: Tile): number {
  return tile.water + tile.dirty + tile.hot + tile.hotDirty
}

export function steamAmount(tile: Tile): number {
  return tile.steam + tile.dirtySteam + tile.hotSteam + tile.hotDirtySteam
}

export function fuelAmount(tile: Tile): number {
  return tile.fuel + tile.poisonedFuel
}

export function fuelCapacity(tile: Tile, balance: Balance): number {
  if (tile.kind === 'brennkammer' || tile.kind === 'brennstabsteuerung') return balance.chamberFuelCapacity
  return 0
}

export function freeFuelSpace(tile: Tile, balance: Balance): number {
  return Math.max(0, fuelCapacity(tile, balance) - fuelAmount(tile))
}

export function storageCapacity(tile: Tile, balance: Balance): number {
  if (tile.kind === 'kondensator') return Math.max(0, balance.condenserWaterStorage - effectiveWear(tile))
  if (tile.kind === 'druckbehaelter') return usableCapacity(tile, balance)
  if (tile.kind === 'dampfsammler') return usableCapacity(tile, balance)
  if (
    tile.kind === 'wasserzufuhr' ||
    tile.kind === 'kuehlwasserbecken' ||
    tile.kind === 'dampferzeuger' ||
    tile.kind === 'rueckhaltebecken' ||
    tile.kind === 'waermetauscher' ||
    tile.kind === 'brennkammer'
  ) {
    return usableCapacity(tile, balance)
  }
  return 0
}

export function freeWaterSpace(tile: Tile, balance: Balance): number {
  return Math.max(0, storageCapacity(tile, balance) - waterAmount(tile))
}

export function freeSteamSpace(tile: Tile, balance: Balance): number {
  if (tile.kind !== 'dampfsammler' && tile.kind !== 'druckbehaelter') return 0
  return Math.max(0, usableCapacity(tile, balance) - steamAmount(tile))
}

export function labelTiles(tiles: Tile[]): void {
  const counts: Partial<Record<ComponentKind, number>> = {}
  const seen: Partial<Record<ComponentKind, number>> = {}
  for (const tile of tiles) counts[tile.kind] = (counts[tile.kind] ?? 0) + 1
  for (const tile of tiles) {
    const total = counts[tile.kind] ?? 1
    if (total <= 1) {
      tile.label = KIND_LABEL[tile.kind]
      continue
    }
    const n = (seen[tile.kind] ?? 0) + 1
    seen[tile.kind] = n
    tile.label = `${KIND_LABEL[tile.kind]} ${n}`
  }
}

export function assignRods(tiles: Tile[]): void {
  const chambers = tiles.filter((tile) => tile.kind === 'brennkammer')
  const rods = tiles.filter((tile) => tile.kind === 'brennstabsteuerung')
  for (const rod of rods) rod.linkedChamberId = null
  const claimed = new Set<string>()
  for (const rod of rods) {
    const chamber = chambers.find((item) => !claimed.has(item.id))
    if (!chamber) break
    rod.linkedChamberId = chamber.id
    claimed.add(chamber.id)
  }
}

export function chamberHasRods(state: GameState, chamberId: string): boolean {
  return state.tiles.some(
    (tile) =>
      tile.kind === 'brennstabsteuerung' &&
      tile.linkedChamberId === chamberId &&
      !isBroken(tile, state.balance),
  )
}

export function heatCapacity(tile: Tile, state: GameState): number {
  return Math.max(0, state.balance.chamberHeatCapacity - effectiveWear(tile))
}

export function log(
  state: GameState,
  text: string,
  tone: GameState['log'][number]['tone'] = 'info',
): void {
  state.log.push({ round: state.round, shift: state.shift, text, tone })
  if (state.log.length > 400) state.log.splice(0, state.log.length - 400)
}

export function noteUse(state: GameState, kind: ComponentKind): void {
  state.stats.componentUses[kind] = (state.stats.componentUses[kind] ?? 0) + 1
}

export function axialNeighbors(q: number, r: number): { q: number; r: number }[] {
  return [
    { q: q + 1, r },
    { q: q + 1, r: r - 1 },
    { q, r: r - 1 },
    { q: q - 1, r },
    { q: q - 1, r: r + 1 },
    { q, r: r + 1 },
  ]
}

export function keyOf(q: number, r: number): string {
  return `${q},${r}`
}
