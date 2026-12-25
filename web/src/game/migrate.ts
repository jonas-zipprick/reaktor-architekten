import { DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance } from './config'
import { buildDemandQueue } from './demand'
import type { GameState, Tile } from './types'

export function migrateState(raw: GameState): GameState {
  const state = structuredClone(raw)
  state.balance = mergeBalance(DEFAULT_BALANCE, state.balance)
  state.mechanics = { ...DEFAULT_MECHANICS, ...state.mechanics }
  state.gridVoltage = state.gridVoltage ?? state.balance.voltageStart
  state.demandActive = state.demandActive ?? false
  state.everSynced = state.everSynced ?? Boolean(state.gridConnected)
  state.demandQueue = state.demandQueue ?? []
  state.demandLevel = state.demandLevel ?? 1
  state.roundFeed = state.roundFeed ?? 0
  state.roundDemandAdjust = state.roundDemandAdjust ?? 0
  state.demandFactor = state.demandFactor ?? 1
  state.feedBonus = state.feedBonus ?? 0
  state.exportSale = state.exportSale ?? 0
  state.wideLimits = state.wideLimits ?? false
  state.river = state.river ?? { clean: state.balance.riverStart, dirty: 0, hot: 0, hotDirty: 0 }
  state.envStage = state.envStage ?? 0
  state.ignoreEnvFine = state.ignoreEnvFine ?? false
  state.envShieldRounds = state.envShieldRounds ?? 0
  state.inspectShield = state.inspectShield ?? 0
  if (!state.currentDemand) {
    const built = buildDemandQueue(state.balance, state.rngState)
    state.rngState = built.state
    state.demandQueue = built.queue
    state.currentDemand = state.demandQueue.shift() ?? null
    state.nextDemand = state.demandQueue.shift() ?? null
  }
  state.stats.demandTotal = state.stats.demandTotal ?? 0
  state.stats.feedTotal = state.stats.feedTotal ?? 0
  state.stats.deviationSum = state.stats.deviationSum ?? 0
  state.stats.maxOver = state.stats.maxOver ?? 0
  state.stats.maxUnder = state.stats.maxUnder ?? 0
  state.stats.collapses = state.stats.collapses ?? 0
  state.stats.collapseBlame = state.stats.collapseBlame ?? []
  state.stats.radioactiveWaterSeen = state.stats.radioactiveWaterSeen ?? 0
  state.stats.envByShift = state.stats.envByShift ?? {}
  state.stats.contaminatedMachines = state.stats.contaminatedMachines ?? 0
  state.stats.envFines = state.stats.envFines ?? 0
  state.stats.envFineTotal = state.stats.envFineTotal ?? 0
  state.stats.deconUses = state.stats.deconUses ?? 0
  for (const tile of state.tiles) migrateTile(tile)
  return state
}

function migrateTile(tile: Tile): void {
  tile.hot = tile.hot ?? 0
  tile.hotDirty = tile.hotDirty ?? 0
  tile.hotSteam = tile.hotSteam ?? 0
  tile.hotDirtySteam = tile.hotDirtySteam ?? 0
  tile.radioactive = tile.radioactive ?? false
  tile.radioWaste = tile.radioWaste ?? 0
  tile.endBonus = tile.endBonus ?? 0
}
