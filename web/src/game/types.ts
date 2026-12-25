export type ComponentKind =
  | 'brennkammer'
  | 'dampferzeuger'
  | 'wasserzufuhr'
  | 'turbine'
  | 'generator'
  | 'netzanschluss'
  | 'dampfsammler'
  | 'brennstabsteuerung'
  | 'kuehlwasserbecken'
  | 'wasserpumpe'
  | 'kuehlturm'
  | 'bypassventil'
  | 'turbinenventil'
  | 'druckbehaelter'
  | 'kondensator'
  | 'deaerator'
  | 'sicherheitsventil'
  | 'turbinenbremse'
  | 'werkstatt'
  | 'abfalllager'
  | 'synchronisationsautomatik'
  | 'notabschaltung'
  | 'wasserfilter'
  | 'waermetauscher'
  | 'dekontamination'
  | 'rueckhaltebecken'
  | 'endlager'
  | 'strahlenschutz'

export type Phase =
  | 'reveal'
  | 'control'
  | 'distribution'
  | 'shift'
  | 'handoff'
  | 'ended'

export type CardId =
  | 'see'
  | 'express'
  | 'held'
  | 'budget'
  | 'muell'
  | 'militaer'
  | 'statistik'
  | 'partei'
  | 'ueberstunden'
  | 'general'
  | 'unbedenklich'
  | 'grenzwerte'
  | 'moskau'
  | 'stromausfall'
  | 'sperrstunde'
  | 'export'
  | 'parteitag'
  | 'netzgrenzen'
  | 'importe'
  | 'fische'
  | 'messgeraete'
  | 'nebenfluss'
  | 'sperrgebiet'
  | 'gewaesser'
  | 'staatsgeheimnis'
  | 'endlagerkarte'

export interface Tile {
  id: string
  kind: ComponentKind
  q: number
  r: number
  label: string
  faceDown: boolean
  wear: number
  /** Brennkammer eingeschaltet. Andere Bauteile gelten als aktiv, solange sie nicht defekt sind. */
  running: boolean
  power: number
  fuel: number
  poisonedFuel: number
  heat: number
  water: number
  dirty: number
  steam: number
  dirtySteam: number
  hot: number
  hotDirty: number
  hotSteam: number
  hotDirtySteam: number
  radioactive: boolean
  radioWaste: number
  endBonus: number
  filterLoad: number
  waste: number
  linkedChamberId: string | null
  usedThisRound: number
  ignoreWear: boolean
}

export interface Player {
  id: string
  name: string
  money: number
  hand: CardId[]
  energyLifetime: number
  contactsEarnedSteps: number
  income: number
  energyProduced: number
  repairs: number
}

export interface Mechanics {
  aging: boolean
  contamination: boolean
  fuel: boolean
  manualSync: boolean
  cards: boolean
  overspeed: boolean
  localDamage: boolean
  randomPlant: boolean
  apLimit: boolean
  neighbors: boolean
  demand: boolean
  radiation: boolean
}

export interface Balance {
  randomHexCount: number
  startMoney: number
  actionsPerRound: number
  minRoundsPerShift: number
  overtimeRounds: number
  fuelPerActiveRound: number
  heatAtFull: number
  chamberFuelCapacity: number
  chamberHeatCapacity: number
  chamberDurability: number
  startWater: number
  intakeDraw: number
  intakeStorage: number
  pondCapacity: number
  pondStartWater: number
  pumpCapacity: number
  manualWaterMove: number
  generatorWaterCapacity: number
  collectorBuffer: number
  bypassCapacity: number
  safetyCapacity: number
  vesselCapacity: number
  condenserCapacity: number
  condenserWaterStorage: number
  deaeratorClean: number
  deaeratorSteam: number
  coolingTowerHeat: number
  workshopRepair: number
  repairCost: number
  wasteCapacity: number
  filterCapacity: number
  turbineEconomic: number
  syncRpm: number
  overspeedRpm: number
  friction: number
  brakeAmount: number
  phaseCount: number
  gridPhaseStep: number
  contaminationWearChance: number
  agingPerRound: number
  emergencyWear: number
  incomePerSteam: number
  energyPerContact: number
  handLimit: number
  startContacts: number
  meltdownPenalty: number
  overspeedFine: number
  overloadWear: number
  syncFailFine: number
  syncFailWear: number
  pressureFine: number
  pressureWear: number
  defaultDurability: number
  pool: Record<string, number>
  voltageMin: number
  voltageMax: number
  voltageStart: number
  demandLevels: number
  demandPreview: number
  demandNeedsSync: number
  collapseFine: number
  collapseWear: number
  riverStart: number
  radiationChance: number
  radioRepairExtra: number
  radioReplaceCost: number
  envLimit1: number
  envLimit2: number
  envLimit3: number
  envLimit4: number
  envFine1: number
  envFine2: number
  envFine3: number
  envFine4: number
  deconCapacity: number
  endCapacity: number
  exchangerCapacity: number
  retentionCapacity: number
  wideLimit: number
  exportCap: number
  importFeed: number
  partyDemand: number
  outageDemand: number
  sideRiverWater: number
  envAward: number
  endCardBonus: number
  inspectRounds: number
  demandDeck: number[][]
}

export interface DistributionPlan {
  release: number
  bypass: number
  vent: number
  deaerator: number
  store: number
  turbine: number
  deaeratorTargetId: string | null
}

export interface LogEntry {
  round: number
  shift: number
  text: string
  tone: 'info' | 'warn' | 'bad' | 'good'
}

export interface Stats {
  rounds: number
  shifts: number
  startedAt: number
  incidents: number
  repairs: number
  wearCreated: number
  componentUses: Record<string, number>
  cardsUsed: Record<string, number>
  meltdownCause: string | null
  eventChain: string[]
  demandTotal: number
  feedTotal: number
  deviationSum: number
  maxOver: number
  maxUnder: number
  collapses: number
  collapseBlame: string[]
  radioactiveWaterSeen: number
  envByShift: Record<string, number>
  contaminatedMachines: number
  envFines: number
  envFineTotal: number
  deconUses: number
}

export interface DemandCard {
  level: number
  demand: number
  title: string
}

export interface RiverBag {
  clean: number
  dirty: number
  hot: number
  hotDirty: number
}

export interface GameState {
  version: 1
  seed: string
  rngState: number
  scenarioId: string
  solo: boolean
  phase: Phase
  round: number
  shift: number
  roundsThisShift: number
  minRoundsThisShift: number
  activePlayer: number
  players: Player[]
  tiles: Tile[]
  coolingOrder: string[]
  actionsLeft: number
  cardsPlayedThisRound: number
  incomeMultiplier: number
  ignoreFine: boolean
  overtimeForNext: boolean
  gridConnected: boolean
  rpm: number
  gridPhase: number
  generatorPhase: number
  expertAlign: boolean
  agingDisabled: boolean
  balance: Balance
  mechanics: Mechanics
  log: LogEntry[]
  stats: Stats
  warnings: string[]
  lastDistribution: DistributionPlan | null
  winnerIds: string[]
  revealIndex: number
  deck: CardId[]
  gridVoltage: number
  demandActive: boolean
  everSynced: boolean
  currentDemand: DemandCard | null
  nextDemand: DemandCard | null
  demandQueue: DemandCard[]
  demandLevel: number
  roundFeed: number
  roundDemandAdjust: number
  demandFactor: number
  feedBonus: number
  exportSale: number
  wideLimits: boolean
  river: RiverBag
  envStage: number
  ignoreEnvFine: boolean
  envShieldRounds: number
  inspectShield: number
}

export interface NewGameOptions {
  seed: string
  scenarioId: string
  playerNames: string[]
  solo: boolean
  startMoney?: number
  balance?: Partial<Balance>
  mechanics?: Partial<Mechanics>
}

export type Action =
  | { type: 'revealNext' }
  | { type: 'revealAll' }
  | { type: 'startChamber'; tileId: string }
  | { type: 'adjustRods'; tileId: string; delta: 1 | -1 }
  | { type: 'drawWater' }
  | { type: 'moveWater'; fromId: string; toId: string; amount: number; viaFilter: boolean }
  | { type: 'moveSteam'; fromId: string; toId: string; amount: number }
  | { type: 'cool'; chamberId: string; amount: number }
  | { type: 'brake'; amount: number }
  | { type: 'closeGrid' }
  | { type: 'openGrid' }
  | { type: 'correctPhase'; delta: 1 | -1 }
  | { type: 'reloadFuel'; chamberId: string; amount: number }
  | { type: 'repair'; tileId: string; amount: number }
  | { type: 'cleanFilter'; tileId: string }
  | { type: 'emergencyStop' }
  | { type: 'setCoolingOrder'; order: string[] }
  | { type: 'playCard'; card: CardId; tileId?: string; tileIds?: string[] }
  | { type: 'beginRound' }
  | { type: 'distribute'; plan: DistributionPlan }
  | { type: 'endShift' }
  | { type: 'acceptHandoff' }
  | { type: 'continueShift' }
  | { type: 'decontaminate'; tileId: string; amount: number }
  | { type: 'returnRiver'; tileId: string; amount: number }
  | { type: 'dev'; patch: DevPatch }

export interface DevPatch {
  money?: { player: number; value: number }
  activePlayer?: number
  rpm?: number
  gridConnected?: boolean
  gridPhase?: number
  generatorPhase?: number
  agingDisabled?: boolean
  tile?: Partial<Tile> & { id: string }
  addTileKind?: ComponentKind
  removeTileId?: string
  replaceTile?: { id: string; kind: ComponentKind }
  moveTile?: { id: string; q: number; r: number }
  trigger?: 'overspeed' | 'overload' | 'pressure' | 'syncFail' | 'meltdown' | 'pump'
  skipRound?: boolean
  regenerate?: boolean
  hand?: { player: number; cards: CardId[] }
  gridVoltage?: number
  demandActive?: boolean
  everSynced?: boolean
  river?: Partial<RiverBag>
  envStage?: number
  currentDemand?: number
  nextDemand?: number
  roundFeed?: number
  envShieldRounds?: number
  inspectShield?: number
}

export interface ActionResult {
  ok: boolean
  reason?: string
  state: GameState
}
