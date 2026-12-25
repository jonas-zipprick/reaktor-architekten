import { randInt } from './rng'
import type { GameState, RiverBag, Tile } from './types'

export interface Fluid {
  clean: number
  dirty: number
  hot: number
  hotDirty: number
}

export function emptyFluid(): Fluid {
  return { clean: 0, dirty: 0, hot: 0, hotDirty: 0 }
}

export function fluidTotal(fluid: Fluid): number {
  return fluid.clean + fluid.dirty + fluid.hot + fluid.hotDirty
}

export function fluidRadio(fluid: Fluid): number {
  return fluid.hot + fluid.hotDirty
}

export function readWater(tile: Tile): Fluid {
  return { clean: tile.water, dirty: tile.dirty, hot: tile.hot, hotDirty: tile.hotDirty }
}

export function writeWater(tile: Tile, fluid: Fluid): void {
  tile.water = fluid.clean
  tile.dirty = fluid.dirty
  tile.hot = fluid.hot
  tile.hotDirty = fluid.hotDirty
}

export function readSteam(tile: Tile): Fluid {
  return { clean: tile.steam, dirty: tile.dirtySteam, hot: tile.hotSteam, hotDirty: tile.hotDirtySteam }
}

export function writeSteam(tile: Tile, fluid: Fluid): void {
  tile.steam = fluid.clean
  tile.dirtySteam = fluid.dirty
  tile.hotSteam = fluid.hot
  tile.hotDirtySteam = fluid.hotDirty
}

export function addFluid(target: Fluid, part: Fluid): void {
  target.clean += part.clean
  target.dirty += part.dirty
  target.hot += part.hot
  target.hotDirty += part.hotDirty
}

export function takeFluid(source: Fluid, amount: number): Fluid {
  const taken = emptyFluid()
  let left = Math.max(0, amount)
  const order: (keyof Fluid)[] = ['hotDirty', 'hot', 'dirty', 'clean']
  for (const key of order) {
    const use = Math.min(source[key], left)
    source[key] -= use
    taken[key] += use
    left -= use
  }
  return taken
}

export function takeWater(tile: Tile, amount: number): Fluid {
  const bag = readWater(tile)
  const taken = takeFluid(bag, amount)
  writeWater(tile, bag)
  return taken
}

export function putWater(tile: Tile, fluid: Fluid): void {
  const bag = readWater(tile)
  addFluid(bag, fluid)
  writeWater(tile, bag)
}

export function markRadioactive(state: GameState, tile: Tile): void {
  if (!state.mechanics.radiation || tile.radioactive) return
  tile.radioactive = true
  state.stats.contaminatedMachines = state.tiles.filter((item) => item.radioactive).length
}

export function riverTotal(river: RiverBag): number {
  return river.clean + river.dirty + river.hot + river.hotDirty
}

export function riverHot(river: RiverBag): number {
  return river.hot + river.hotDirty
}

export function drawRiver(state: GameState, amount: number): Fluid {
  const drawn = emptyFluid()
  for (let i = 0; i < amount; i++) {
    const total = riverTotal(state.river)
    if (total <= 0) break
    const roll = randInt(state.rngState, total)
    state.rngState = roll.state
    let cursor = roll.value
    const keys: (keyof RiverBag)[] = ['clean', 'dirty', 'hot', 'hotDirty']
    for (const key of keys) {
      if (cursor < state.river[key]) {
        state.river[key] -= 1
        drawn[key] += 1
        break
      }
      cursor -= state.river[key]
    }
  }
  return drawn
}

export function pourRiver(state: GameState, fluid: Fluid): void {
  state.river.clean += fluid.clean
  state.river.dirty += fluid.dirty
  state.river.hot += fluid.hot
  state.river.hotDirty += fluid.hotDirty
}

export function irradiate(fluid: Fluid): Fluid {
  return {
    clean: 0,
    dirty: 0,
    hot: fluid.clean + fluid.hot,
    hotDirty: fluid.dirty + fluid.hotDirty,
  }
}

export function cleanBlack(fluid: Fluid, amount: number): { fluid: Fluid; cleaned: number } {
  const next = { ...fluid }
  const fromDirty = Math.min(next.dirty, amount)
  next.dirty -= fromDirty
  next.clean += fromDirty
  const rest = amount - fromDirty
  const fromHot = Math.min(next.hotDirty, rest)
  next.hotDirty -= fromHot
  next.hot += fromHot
  return { fluid: next, cleaned: fromDirty + fromHot }
}

export function stripGreen(fluid: Fluid, amount: number): { fluid: Fluid; removed: number } {
  const next = { ...fluid }
  const fromHot = Math.min(next.hot, amount)
  next.hot -= fromHot
  next.clean += fromHot
  const rest = amount - fromHot
  const fromBoth = Math.min(next.hotDirty, rest)
  next.hotDirty -= fromBoth
  next.dirty += fromBoth
  return { fluid: next, removed: fromHot + fromBoth }
}
