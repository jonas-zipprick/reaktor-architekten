import { DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance } from './config'
import { buildDemandQueue } from './demand'
import type { GameState, Player, Stats, Tile } from './types'

export function migrateState(raw: GameState): GameState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Der Spielstand ist unlesbar.')
  }
  const state = structuredClone(raw)
  if (!Array.isArray(state.tiles) || !Array.isArray(state.players) || state.players.length === 0) {
    throw new Error('Der Spielstand ist unvollständig.')
  }
  state.balance = mergeBalance(DEFAULT_BALANCE, state.balance && typeof state.balance === 'object' ? state.balance : undefined)
  state.mechanics = { ...DEFAULT_MECHANICS, ...(state.mechanics && typeof state.mechanics === 'object' ? state.mechanics : {}) }
  state.rngState = Number.isFinite(state.rngState) ? state.rngState : 1
  state.gridVoltage = state.gridVoltage ?? state.balance.voltageStart
  state.demandActive = state.demandActive ?? false
  state.everSynced = state.everSynced ?? Boolean(state.gridConnected)
  state.demandQueue = Array.isArray(state.demandQueue) ? state.demandQueue : []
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
  state.log = Array.isArray(state.log) ? state.log : []
  state.warnings = Array.isArray(state.warnings) ? state.warnings : []
  state.winnerIds = Array.isArray(state.winnerIds) ? state.winnerIds : []
  state.deck = Array.isArray(state.deck) ? state.deck : []
  state.activePlayer = Number.isInteger(state.activePlayer) && state.players[state.activePlayer] ? state.activePlayer : 0
  state.players = state.players.map((player, index) => migratePlayer(player, index))
  if (!state.currentDemand) {
    const built = buildDemandQueue(state.balance, state.rngState)
    state.rngState = built.state
    state.demandQueue = built.queue
    state.currentDemand = state.demandQueue.shift() ?? null
    state.nextDemand = state.demandQueue.shift() ?? null
  }
  if (state.phase === 'distribution') state.phase = 'control'
  state.stats = migrateStats(state.stats)
  state.tiles = state.tiles.filter((tile): tile is Tile => Boolean(tile) && typeof tile === 'object')
  for (const tile of state.tiles) migrateTile(tile)
  return state
}

function migratePlayer(player: Player, index: number): Player {
  const safe = player && typeof player === 'object' ? player : ({} as Player)
  return {
    id: safe.id || `spieler-${index + 1}`,
    name: safe.name || `Schicht ${index + 1}`,
    money: Number.isFinite(safe.money) ? safe.money : 0,
    hand: Array.isArray(safe.hand) ? safe.hand : [],
    energyLifetime: safe.energyLifetime ?? 0,
    contactsEarnedSteps: safe.contactsEarnedSteps ?? 0,
    income: safe.income ?? 0,
    energyProduced: safe.energyProduced ?? 0,
    repairs: safe.repairs ?? 0,
  }
}

function migrateStats(stats: Stats | undefined): Stats {
  const source = stats && typeof stats === 'object' ? stats : ({} as Stats)
  return {
    rounds: source.rounds ?? 0,
    shifts: source.shifts ?? 1,
    startedAt: source.startedAt ?? Date.now(),
    incidents: source.incidents ?? 0,
    repairs: source.repairs ?? 0,
    wearCreated: source.wearCreated ?? 0,
    componentUses: source.componentUses && typeof source.componentUses === 'object' ? source.componentUses : {},
    cardsUsed: source.cardsUsed && typeof source.cardsUsed === 'object' ? source.cardsUsed : {},
    meltdownCause: source.meltdownCause ?? null,
    eventChain: Array.isArray(source.eventChain) ? source.eventChain : [],
    demandTotal: source.demandTotal ?? 0,
    feedTotal: source.feedTotal ?? 0,
    deviationSum: source.deviationSum ?? 0,
    maxOver: source.maxOver ?? 0,
    maxUnder: source.maxUnder ?? 0,
    collapses: source.collapses ?? 0,
    collapseBlame: Array.isArray(source.collapseBlame) ? source.collapseBlame : [],
    radioactiveWaterSeen: source.radioactiveWaterSeen ?? 0,
    envByShift: source.envByShift && typeof source.envByShift === 'object' ? source.envByShift : {},
    contaminatedMachines: source.contaminatedMachines ?? 0,
    envFines: source.envFines ?? 0,
    envFineTotal: source.envFineTotal ?? 0,
    deconUses: source.deconUses ?? 0,
  }
}

function migrateTile(tile: Tile): void {
  tile.hot = tile.hot ?? 0
  tile.hotDirty = tile.hotDirty ?? 0
  tile.hotSteam = tile.hotSteam ?? 0
  tile.hotDirtySteam = tile.hotDirtySteam ?? 0
  tile.radioactive = tile.radioactive ?? false
  tile.radioWaste = tile.radioWaste ?? 0
  tile.endBonus = tile.endBonus ?? 0
  tile.water = tile.water ?? 0
  tile.dirty = tile.dirty ?? 0
  tile.steam = tile.steam ?? 0
  tile.dirtySteam = tile.dirtySteam ?? 0
  tile.heat = tile.heat ?? 0
  tile.fuel = tile.fuel ?? 0
  tile.poisonedFuel = tile.poisonedFuel ?? 0
  tile.wear = tile.wear ?? 0
  tile.filterLoad = tile.filterLoad ?? 0
  tile.waste = tile.waste ?? 0
  tile.faceDown = Boolean(tile.faceDown)
}
