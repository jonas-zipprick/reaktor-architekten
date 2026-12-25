import {
  ALL_CARDS,
  CORE_KINDS,
  DEFAULT_BALANCE,
  DEFAULT_MECHANICS,
  mergeBalance,
} from './config'
import {
  assignRods,
  axialNeighbors,
  fuelAmount,
  keyOf,
  labelTiles,
  makeTile,
  resetTileSeq,
} from './plant'
import { buildDemandQueue, drawDemand } from './demand'
import { drawRiver, putWater } from './fluids'
import { hashSeed, randInt, shuffle } from './rng'
import type {
  Balance,
  ComponentKind,
  GameState,
  Mechanics,
  NewGameOptions,
  Player,
  Tile,
} from './types'

export interface ScenarioDef {
  id: string
  name: string
  blurb: string
  extras: ComponentKind[] | 'random'
  faceDownExtras: boolean
  prepare?: (state: GameState) => void
  mechanics?: Partial<Mechanics>
  balance?: Partial<Balance>
}

const CORE_POS: { kind: ComponentKind; q: number; r: number }[] = [
  { kind: 'wasserzufuhr', q: 0, r: -1 },
  { kind: 'brennstabsteuerung', q: 1, r: -1 },
  { kind: 'dampferzeuger', q: -1, r: 0 },
  { kind: 'brennkammer', q: 0, r: 0 },
  { kind: 'dampfsammler', q: -1, r: 1 },
  { kind: 'turbine', q: 0, r: 1 },
  { kind: 'generator', q: 1, r: 0 },
  { kind: 'netzanschluss', q: 1, r: 1 },
]

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'klein',
    name: 'Kleine Anlage',
    blurb: 'Grundbauteile und ein Kontrollstab.',
    extras: [],
    faceDownExtras: false,
  },
  {
    id: 'zufall',
    name: 'Zufälliges Kraftwerk',
    blurb: 'Feste Grundbauteile und zwölf verdeckt gezogene Zusatzmodule.',
    extras: 'random',
    faceDownExtras: true,
  },
  {
    id: 'muster',
    name: 'Das Musterkraftwerk',
    blurb: 'Komfortable Anlage mit den grundlegenden Steuerungsmöglichkeiten.',
    extras: [
      'brennstabsteuerung',
      'kuehlwasserbecken',
      'wasserpumpe',
      'bypassventil',
      'turbinenventil',
      'kondensator',
      'kuehlturm',
      'werkstatt',
      'abfalllager',
      'druckbehaelter',
      'sicherheitsventil',
      'wasserfilter',
    ],
    faceDownExtras: false,
  },
  {
    id: 'plan',
    name: 'Sowjetische Planwirtschaft',
    blurb: 'Drei Brennkammern und ein Wasserbecken.',
    extras: [
      'brennkammer',
      'brennkammer',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'kuehlturm',
      'bypassventil',
      'turbinenventil',
      'abfalllager',
      'werkstatt',
      'wasserfilter',
      'druckbehaelter',
    ],
    faceDownExtras: false,
  },
  {
    id: 'direkt',
    name: 'Direktantrieb',
    blurb: 'Keine Bypassventile und keine Turbinenventile. Aller Dampf geht zur Turbine.',
    extras: [
      'brennstabsteuerung',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'kuehlturm',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
      'turbinenbremse',
      'synchronisationsautomatik',
      'notabschaltung',
      'kuehlwasserbecken',
    ],
    faceDownExtras: false,
  },
  {
    id: 'wasser',
    name: 'Wassermangel',
    blurb: 'Keine Kondensatoren, knappe Wasserreserven und mehrere Brennkammern.',
    extras: [
      'brennkammer',
      'brennkammer',
      'brennstabsteuerung',
      'wasserpumpe',
      'bypassventil',
      'turbinenventil',
      'kuehlturm',
      'sicherheitsventil',
      'druckbehaelter',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
    ],
    faceDownExtras: false,
    prepare: (state) => {
      const intake = state.tiles.find((tile) => tile.kind === 'wasserzufuhr')
      if (intake) {
        intake.water = 2
        intake.dirty = 0
      }
    },
    balance: { startWater: 2, pondStartWater: 3 },
  },
  {
    id: 'nacht',
    name: 'Die Nachtschicht',
    blurb: 'Laufendes, verschlissenes Kraftwerk mit wenig Wasser und drohenden Störfällen.',
    extras: [
      'brennkammer',
      'brennstabsteuerung',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'bypassventil',
      'turbinenventil',
      'druckbehaelter',
      'kuehlturm',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
    ],
    faceDownExtras: false,
    prepare: (state) => {
      for (const tile of state.tiles) {
        if (tile.kind === 'brennkammer') {
          tile.running = true
          tile.power = 3
          tile.heat = 4
          tile.fuel = 2
          tile.wear = 2
        }
        if (tile.kind === 'wasserpumpe') tile.wear = 2
        if (tile.kind === 'turbine') tile.wear = 1
        if (tile.kind === 'wasserzufuhr') {
          tile.water = 1
          tile.dirty = 1
        }
        if (tile.kind === 'kuehlwasserbecken') {
          tile.water = 1
          tile.dirty = 1
        }
        if (tile.kind === 'kondensator') tile.wear = 1
        if (tile.kind === 'dampferzeuger') {
          tile.water = 1
          tile.dirty = 0
        }
      }
      state.rpm = 7
      state.gridConnected = false
      state.gridPhase = 2
      state.generatorPhase = 5
    },
  },
  {
    id: 'sandkasten',
    name: 'Freier Sandkasten',
    blurb: 'Freie Maschine für Versuche. Aktionspunkte sind zunächst unbegrenzt.',
    extras: [
      'brennkammer',
      'brennstabsteuerung',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kuehlturm',
      'bypassventil',
      'turbinenventil',
      'druckbehaelter',
      'kondensator',
      'deaerator',
      'sicherheitsventil',
      'turbinenbremse',
      'werkstatt',
      'abfalllager',
      'synchronisationsautomatik',
      'notabschaltung',
      'wasserfilter',
    ],
    faceDownExtras: false,
    mechanics: { apLimit: false, aging: false },
    prepare: (state) => {
      for (const tile of state.tiles) {
        if (tile.kind === 'brennkammer') tile.fuel = state.balance.chamberFuelCapacity
        if (tile.kind === 'kuehlwasserbecken') tile.water = state.balance.pondCapacity
      }
      const intake = state.tiles.find((tile) => tile.kind === 'wasserzufuhr')
      if (intake) intake.water = 8
      state.actionsLeft = 99
    },
  },
  {
    id: 'ueberproduktion',
    name: 'Chronische Überproduktion',
    blurb: 'Mehrere Brennkammern, keine Brennstabsteuerung, kein Bypass und geringer Bedarf.',
    extras: [
      'brennkammer',
      'brennkammer',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'kuehlturm',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
      'turbinenventil',
      'druckbehaelter',
      'waermetauscher',
    ],
    faceDownExtras: false,
    prepare: (state) => {
      state.currentDemand = { level: 1, demand: 1, title: 'Landesweiter Feiertag' }
      state.nextDemand = { level: 1, demand: 1, title: 'Ruhige Nachtschicht im Ministerium' }
      state.demandActive = true
      state.everSynced = true
      state.gridConnected = true
      state.rpm = state.balance.syncRpm
    },
  },
  {
    id: 'traktoren',
    name: 'Die Traktorenfabrik',
    blurb: 'Geringe Leistung bei stark steigendem Energiebedarf.',
    extras: [
      'brennstabsteuerung',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'bypassventil',
      'turbinenventil',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
      'kuehlturm',
      'druckbehaelter',
      'sicherheitsventil',
    ],
    faceDownExtras: false,
    balance: { turbineEconomic: 3 },
    prepare: (state) => {
      state.currentDemand = { level: 3, demand: 6, title: 'Eröffnung einer neuen Traktorenfabrik' }
      state.nextDemand = { level: 3, demand: 7, title: 'Produktionssteigerung im Stahlwerk' }
      state.demandActive = true
      state.everSynced = true
      state.gridConnected = true
      state.rpm = state.balance.syncRpm
    },
  },
  {
    id: 'sauber',
    name: 'Der saubere Musterreaktor',
    blurb: 'Getrennte Kreisläufe, Wärmetauscher und Dekontamination.',
    extras: [
      'brennstabsteuerung',
      'waermetauscher',
      'dekontamination',
      'endlager',
      'rueckhaltebecken',
      'strahlenschutz',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'bypassventil',
      'turbinenventil',
      'wasserfilter',
    ],
    faceDownExtras: false,
  },
  {
    id: 'fische',
    name: 'Die Fische waren schon vorher tot',
    blurb: 'Offener Kreislauf ohne Trennung von Reaktor und Umwelt.',
    extras: [
      'brennkammer',
      'brennstabsteuerung',
      'wasserpumpe',
      'kuehlturm',
      'bypassventil',
      'turbinenventil',
      'werkstatt',
      'abfalllager',
      'sicherheitsventil',
      'kuehlwasserbecken',
      'druckbehaelter',
      'turbinenbremse',
    ],
    faceDownExtras: false,
  },
  {
    id: 'international',
    name: 'Internationale Aufmerksamkeit',
    blurb: 'Kontaminierter Fluss, beschädigte Maschinen, wenig Wasser und hohe Nachfrage.',
    extras: [
      'brennkammer',
      'kuehlwasserbecken',
      'wasserpumpe',
      'kondensator',
      'dekontamination',
      'endlager',
      'rueckhaltebecken',
      'werkstatt',
      'abfalllager',
      'wasserfilter',
      'turbinenventil',
      'bypassventil',
    ],
    faceDownExtras: false,
    prepare: (state) => {
      state.river = { clean: 4, dirty: 1, hot: 8, hotDirty: 2 }
      state.envStage = 2
      state.currentDemand = { level: 3, demand: 6, title: 'Internationale Delegation im Stahlwerk' }
      state.nextDemand = { level: 3, demand: 7, title: 'Festbeleuchtung zum Staatsbesuch' }
      state.demandActive = true
      state.everSynced = true
      state.gridConnected = true
      state.rpm = state.balance.syncRpm
      for (const tile of state.tiles) {
        if (tile.kind === 'wasserpumpe' || tile.kind === 'turbine') tile.wear = 2
        if (tile.kind === 'kondensator') {
          tile.radioactive = true
          tile.hot = 2
        }
        if (tile.kind === 'wasserzufuhr') {
          tile.water = 1
          tile.hot = 1
        }
      }
    },
  },
]

function drawExtras(balance: Balance, count: number, rngState: number): { kinds: ComponentKind[]; state: number } {
  const bag: ComponentKind[] = []
  for (const [kind, amount] of Object.entries(balance.pool)) {
    for (let i = 0; i < amount; i++) bag.push(kind as ComponentKind)
  }
  const mixed = shuffle(bag, rngState)
  const take = Math.max(0, Math.min(count, mixed.items.length))
  return { kinds: mixed.items.slice(0, take), state: mixed.state }
}

function ensureControlRods(tiles: Tile[], rngState: number): number {
  assignRods(tiles)
  const chambers = tiles.filter((tile) => tile.kind === 'brennkammer')
  const linked = new Set(tiles.filter((tile) => tile.kind === 'brennstabsteuerung' && tile.linkedChamberId).map((tile) => tile.linkedChamberId))
  let state = rngState
  for (const chamber of chambers) {
    if (linked.has(chamber.id)) continue
    const spot = placeAround(tiles, state)
    state = spot.state
    tiles.push(makeTile('brennstabsteuerung', spot.q, spot.r))
  }
  return state
}

function parkUranium(state: GameState): void {
  assignRods(state.tiles)
  for (const chamber of state.tiles.filter((tile) => tile.kind === 'brennkammer')) {
    const rod = state.tiles.find((tile) => tile.kind === 'brennstabsteuerung' && tile.linkedChamberId === chamber.id)
    if (!rod) continue
    const parked = Math.max(0, state.balance.chamberFuelCapacity - fuelAmount(chamber))
    rod.fuel = parked
    rod.poisonedFuel = 0
    chamber.running = fuelAmount(chamber) > 0
    chamber.power = fuelAmount(chamber)
  }
}

function placeAround(existing: Tile[], rngState: number): { q: number; r: number; state: number } {
  const occupied = new Set(existing.map((tile) => keyOf(tile.q, tile.r)))
  const frontier: { q: number; r: number }[] = []
  const seen = new Set<string>()
  for (const tile of existing) {
    for (const next of axialNeighbors(tile.q, tile.r)) {
      const key = keyOf(next.q, next.r)
      if (occupied.has(key) || seen.has(key)) continue
      seen.add(key)
      frontier.push(next)
    }
  }
  frontier.sort((a, b) => a.q - b.q || a.r - b.r)
  const pick = randInt(rngState, Math.max(1, frontier.length))
  const spot = frontier[pick.value] ?? { q: existing.length, r: 0 }
  return { q: spot.q, r: spot.r, state: pick.state }
}

function freshPlayers(names: string[], money: number, cards: boolean, startContacts: number, rngState: number): { players: Player[]; state: number; deck: CardIdDeck } {
  let state = rngState
  let deck = shuffle(ALL_CARDS.slice(), state)
  state = deck.state
  const players: Player[] = names.map((name, index) => {
    const hand: typeof ALL_CARDS = []
    if (cards) {
      for (let i = 0; i < startContacts; i++) {
        if (deck.items.length === 0) {
          deck = shuffle(ALL_CARDS.slice(), state)
          state = deck.state
        }
        const card = deck.items.pop()
        if (card) hand.push(card)
      }
    }
    return {
      id: `p${index + 1}`,
      name: name.trim() || `Schicht ${index + 1}`,
      money,
      hand,
      energyLifetime: 0,
      contactsEarnedSteps: 0,
      income: 0,
      energyProduced: 0,
      repairs: 0,
    }
  })
  return { players, state, deck }
}

type CardIdDeck = { items: typeof ALL_CARDS; state: number }

export function createGame(options: NewGameOptions): GameState {
  resetTileSeq(1)
  const scenario = SCENARIOS.find((item) => item.id === options.scenarioId) ?? SCENARIOS[0]
  const balance = mergeBalance(DEFAULT_BALANCE, { ...scenario.balance, ...options.balance })
  if (options.startMoney !== undefined) balance.startMoney = options.startMoney
  const mechanics: Mechanics = {
    ...DEFAULT_MECHANICS,
    ...scenario.mechanics,
    ...options.mechanics,
  }
  if (scenario.extras !== 'random') mechanics.randomPlant = false

  let rngState = hashSeed(options.seed || 'reaktor')
  const tiles: Tile[] = CORE_POS.map((item) => makeTile(item.kind, item.q, item.r))

  let extras: ComponentKind[] = []
  if (scenario.extras === 'random' && mechanics.randomPlant) {
    const drawn = drawExtras(balance, balance.randomHexCount, rngState)
    extras = drawn.kinds
    rngState = drawn.state
  } else if (scenario.extras === 'random') {
    extras = SCENARIOS[1].extras as ComponentKind[]
  } else {
    extras = scenario.extras.slice()
  }

  for (const kind of extras) {
    const spot = placeAround(tiles, rngState)
    rngState = spot.state
    const tile = makeTile(kind, spot.q, spot.r)
    tile.faceDown = scenario.faceDownExtras
    tiles.push(tile)
  }

  for (const tile of tiles) {
    if (tile.kind === 'kuehlwasserbecken') tile.water = Math.min(balance.pondStartWater, balance.pondCapacity)
    if (tile.kind === 'wasserzufuhr') tile.water = balance.startWater
  }

  rngState = ensureControlRods(tiles, rngState)
  assignRods(tiles)
  labelTiles(tiles)

  const names = options.playerNames.length > 0 ? options.playerNames : ['Schicht 1']
  const built = freshPlayers(names, balance.startMoney, mechanics.cards, balance.startContacts, rngState)
  rngState = built.state
  const deck = built.deck.items

  const state: GameState = {
    version: 1,
    seed: options.seed || 'reaktor',
    rngState,
    scenarioId: scenario.id,
    solo: options.solo || names.length === 1,
    phase: scenario.faceDownExtras ? 'reveal' : 'control',
    round: 1,
    shift: 1,
    roundsThisShift: 0,
    minRoundsThisShift: balance.minRoundsPerShift,
    activePlayer: 0,
    players: built.players,
    tiles,
    coolingOrder: tiles.filter((tile) => tile.kind === 'brennkammer').map((tile) => tile.id),
    actionsLeft: mechanics.apLimit ? balance.actionsPerRound : 99,
    cardsPlayedThisRound: 0,
    incomeMultiplier: 1,
    ignoreFine: false,
    overtimeForNext: false,
    gridConnected: false,
    rpm: 0,
    gridPhase: 0,
    generatorPhase: 0,
    expertAlign: false,
    agingDisabled: false,
    balance,
    mechanics,
    log: [],
    stats: {
      rounds: 0,
      shifts: 1,
      startedAt: Date.now(),
      incidents: 0,
      repairs: 0,
      wearCreated: 0,
      componentUses: {},
      cardsUsed: {},
      meltdownCause: null,
      eventChain: [],
      demandTotal: 0,
      feedTotal: 0,
      deviationSum: 0,
      maxOver: 0,
      maxUnder: 0,
      collapses: 0,
      collapseBlame: [],
      radioactiveWaterSeen: 0,
      envByShift: {},
      contaminatedMachines: 0,
      envFines: 0,
      envFineTotal: 0,
      deconUses: 0,
    },
    warnings: [],
    lastDistribution: null,
    winnerIds: [],
    revealIndex: 0,
    deck,
    gridVoltage: balance.voltageStart,
    demandActive: mechanics.demand && balance.demandNeedsSync === 0,
    everSynced: false,
    currentDemand: null,
    nextDemand: null,
    demandQueue: [],
    demandLevel: 1,
    roundFeed: 0,
    roundDemandAdjust: 0,
    demandFactor: 1,
    feedBonus: 0,
    exportSale: 0,
    wideLimits: false,
    river: { clean: balance.riverStart, dirty: 0, hot: 0, hotDirty: 0 },
    envStage: 0,
    ignoreEnvFine: false,
    envShieldRounds: 0,
    inspectShield: 0,
  }

  const intake = state.tiles.find((tile) => tile.kind === 'wasserzufuhr')
  if (intake && intake.water > 0) {
    const pulled = drawRiver(state, intake.water)
    intake.water = 0
    putWater(intake, pulled)
  }
  if (mechanics.demand) {
    const built = buildDemandQueue(balance, state.rngState)
    state.rngState = built.state
    state.demandQueue = built.queue
    state.currentDemand = drawDemand(state)
    state.nextDemand = balance.demandPreview > 0 ? drawDemand(state) : null
  }
  scenario.prepare?.(state)
  parkUranium(state)
  state.log.push({
    round: 1,
    shift: 1,
    text: `Anlage „${scenario.name}“ mit Seed ${state.seed} aufgebaut.`,
    tone: 'info',
  })
  return state
}

export function scenarioById(id: string): ScenarioDef {
  return SCENARIOS.find((item) => item.id === id) ?? SCENARIOS[0]
}

export { CORE_KINDS }
