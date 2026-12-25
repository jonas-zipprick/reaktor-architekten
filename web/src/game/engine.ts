import { ALL_CARDS, CARD_INFO, isCoreKind } from './cards-meta'
import {
  ENV_TEXT,
  drawDemand,
  effectiveDemand,
  envStageFor,
  predictedVoltage,
  voltageLimits,
} from './demand'
import {
  addFluid,
  cleanBlack,
  drawRiver,
  fluidRadio,
  fluidTotal,
  irradiate,
  markRadioactive,
  pourRiver,
  putWater as putFluid,
  readSteam,
  readWater,
  riverHot,
  stripGreen,
  takeFluid,
  takeWater as takeFluidWater,
  writeSteam,
  type Fluid,
} from './fluids'
import { cloneBalance } from './config'
import {
  assignRods,
  cloneState,
  freeFuelSpace,
  freeSteamSpace,
  freeWaterSpace,
  fuelAmount,
  heatCapacity,
  isBroken,
  labelTiles,
  log,
  makeTile,
  noteUse,
  steamAmount,
  storageCapacity,
  tileById,
  tilesOf,
  usableCapacity,
  waterAmount,
} from './plant'
import { randInt, shuffle } from './rng'
import { createGame } from './setup'
import type {
  Action,
  ActionResult,
  CardId,
  ComponentKind,
  GameState,
  Tile,
} from './types'

function fail(state: GameState, reason: string): ActionResult {
  return { ok: false, reason, state }
}

function succeed(state: GameState): ActionResult {
  refreshWarnings(state)
  return { ok: true, state }
}

function spend(state: GameState, cost: number): string | null {
  if (!state.mechanics.apLimit) return null
  if (state.actionsLeft < cost) return `Nicht genug Aktionspunkte. Benötigt: ${cost}.`
  state.actionsLeft -= cost
  return null
}

function mod(value: number, size: number): number {
  const n = size <= 0 ? 1 : size
  return ((value % n) + n) % n
}

function active(state: GameState) {
  return state.players[state.activePlayer]
}

function addWear(state: GameState, tile: Tile, amount: number, why: string): void {
  if (amount <= 0 || !state.mechanics.localDamage) return
  tile.wear += amount
  state.stats.wearCreated += amount
  log(state, `${tile.label} erhält ${amount} Verschleiß (${why}).`, 'warn')
}

function fine(state: GameState, amount: number, why: string, bureaucratic = false): void {
  if (amount <= 0) return
  if (state.ignoreFine) {
    state.ignoreFine = false
    log(state, `Geldstrafe entfällt: ${why}.`, 'info')
    return
  }
  if (bureaucratic && state.ignoreFine) return
  const player = active(state)
  player.money -= amount
  log(state, `${player.name} zahlt ${amount} Rubel Strafe: ${why}.`, 'bad')
}

function drawCard(state: GameState, playerIndex: number): void {
  if (!state.mechanics.cards) return
  const player = state.players[playerIndex]
  if (player.hand.length >= state.balance.handLimit) return
  if (state.deck.length === 0) {
    const mixed = shuffle(ALL_CARDS.slice(), state.rngState)
    state.deck = mixed.items
    state.rngState = mixed.state
  }
  const card = state.deck.pop()
  if (card) player.hand.push(card)
}

function grantContacts(state: GameState, playerIndex: number): void {
  if (!state.mechanics.cards) return
  const player = state.players[playerIndex]
  const step = state.balance.energyPerContact
  if (step <= 0) return
  const earned = Math.floor(player.energyLifetime / step)
  while (player.contactsEarnedSteps < earned) {
    player.contactsEarnedSteps += 1
    const before = player.hand.length
    drawCard(state, playerIndex)
    if (player.hand.length > before) {
      log(state, `${player.name} erhält einen neuen Regierungskontakt.`, 'good')
    }
  }
}

function takeWater(tile: Tile, amount: number): Fluid {
  return takeFluidWater(tile, amount)
}

function putWater(tile: Tile, fluid: Fluid): void {
  putFluid(tile, fluid)
}

function hasExchanger(state: GameState): boolean {
  return state.mechanics.radiation && tilesOf(state, 'waermetauscher').some((tile) => !isBroken(tile, state.balance))
}

function watersClash(left: Fluid, right: Fluid): boolean {
  return fluidTotal(left) > 0 && fluidTotal(right) > 0 && fluidRadio(left) > 0 !== fluidRadio(right) > 0
}

function splitCompatible(existing: Fluid, incoming: Fluid): { kept: Fluid; returned: Fluid } {
  const kept = { clean: 0, dirty: 0, hot: 0, hotDirty: 0 }
  const returned = { clean: 0, dirty: 0, hot: 0, hotDirty: 0 }
  if (watersClash(existing, incoming) && !(incoming.clean + incoming.dirty > 0 && fluidRadio(incoming) > 0)) {
    return { kept, returned: { ...incoming } }
  }
  const keepHot =
    fluidTotal(existing) > 0 ? fluidRadio(existing) > 0 : fluidRadio(incoming) > 0 && incoming.clean + incoming.dirty === 0
  if (keepHot) {
    kept.hot = incoming.hot
    kept.hotDirty = incoming.hotDirty
    returned.clean = incoming.clean
    returned.dirty = incoming.dirty
  } else {
    kept.clean = incoming.clean
    kept.dirty = incoming.dirty
    returned.hot = incoming.hot
    returned.hotDirty = incoming.hotDirty
  }
  return { kept, returned }
}

function circuitProblem(state: GameState, from: Tile, to: Tile): string | null {
  if (!hasExchanger(state)) return null
  if (fluidRadio(readWater(from)) <= 0) return null
  if (to.kind === 'brennkammer' || to.kind === 'waermetauscher' || to.kind === 'rueckhaltebecken') return null
  return 'Radioaktives Primärwasser bleibt bei Kammer, Wärmetauscher und Rückhaltebecken.'
}

function discharge(state: GameState, fluid: Fluid, why: string): void {
  if (fluidTotal(fluid) <= 0) return
  pourRiver(state, fluid)
  log(state, `${fluidTotal(fluid)} Wasser gehen in den Fluss (${why}).`, fluidRadio(fluid) > 0 ? 'bad' : 'warn')
  noteEnvironment(state)
}

function noteEnvironment(state: GameState): void {
  if (!state.mechanics.radiation) return
  const hot = riverHot(state.river)
  state.stats.envByShift[String(state.shift)] = hot
  const stage = envStageFor(hot, state.balance)
  if (stage <= state.envStage) return
  const fines = [0, state.balance.envFine1, state.balance.envFine2, state.balance.envFine3, state.balance.envFine4]
  for (let next = state.envStage + 1; next <= stage; next++) {
    log(state, ENV_TEXT[next], 'bad')
    state.stats.eventChain.push(`Runde ${state.round}: ${ENV_TEXT[next]}`)
    const blocked = state.ignoreEnvFine || state.envShieldRounds > 0 || state.inspectShield > 0
    if (!blocked) {
      const player = active(state)
      player.money -= fines[next]
      state.stats.envFines += 1
      state.stats.envFineTotal += fines[next]
      log(state, `${player.name} zahlt ${fines[next]} Rubel Umweltstrafe.`, 'bad')
    } else {
      log(state, 'Die Umweltstrafe entfällt, die Belastung bleibt.', 'warn')
      state.ignoreEnvFine = false
    }
  }
  state.envStage = stage
}

function pumpAllowance(state: GameState): { max: number; pump: Tile | null } {
  const pumps = tilesOf(state, 'wasserpumpe').filter((tile) => !isBroken(tile, state.balance))
  let best: Tile | null = null
  let remain = 0
  for (const pump of pumps) {
    const left = Math.max(0, usableCapacity(pump, state.balance) - pump.usedThisRound)
    if (left > remain) {
      remain = left
      best = pump
    }
  }
  if (best && remain > 0) return { max: remain, pump: best }
  return { max: state.balance.manualWaterMove, pump: null }
}

function wasteSpace(state: GameState): number {
  const stores = tilesOf(state, 'abfalllager').filter((tile) => !isBroken(tile, state.balance))
  if (stores.length === 0) return 99
  return stores.reduce((sum, tile) => sum + Math.max(0, usableCapacity(tile, state.balance) - tile.waste), 0)
}

function depositWaste(state: GameState, amount: number, requireStore: boolean): boolean {
  if (amount <= 0) return true
  const stores = tilesOf(state, 'abfalllager').filter((tile) => !isBroken(tile, state.balance))
  if (stores.length === 0) {
    if (requireStore) return false
    state.stats.wearCreated += 0
    log(state, `${amount} schwarze Chips liegen auf dem Hof, weil kein Abfalllager da ist.`, 'warn')
    return true
  }
  let left = amount
  for (const store of stores) {
    const space = Math.max(0, usableCapacity(store, state.balance) - store.waste)
    const put = Math.min(space, left)
    store.waste += put
    left -= put
  }
  return left === 0
}

function contaminationRisk(state: GameState, tile: Tile, why: string): void {
  if (!state.mechanics.contamination || !state.mechanics.localDamage) return
  const roll = randInt(state.rngState, 1000)
  state.rngState = roll.state
  if (roll.value < Math.round(state.balance.contaminationWearChance * 1000)) {
    addWear(state, tile, 1, why)
  }
}

function chamberOrder(state: GameState): Tile[] {
  const chambers = tilesOf(state, 'brennkammer')
  const ordered: Tile[] = []
  for (const id of state.coolingOrder) {
    const tile = chambers.find((item) => item.id === id)
    if (tile) ordered.push(tile)
  }
  for (const tile of chambers) {
    if (!ordered.includes(tile)) ordered.push(tile)
  }
  return ordered
}

function syncReady(state: GameState): { ok: boolean; reason: string } {
  if (state.rpm !== state.balance.syncRpm) {
    return { ok: false, reason: `Drehzahl muss ${state.balance.syncRpm} sein, aktuell ${state.rpm}.` }
  }
  const auto = tilesOf(state, 'synchronisationsautomatik').some((tile) => !isBroken(tile, state.balance))
  if (!state.mechanics.manualSync || auto || state.expertAlign) return { ok: true, reason: '' }
  if (state.gridPhase !== state.generatorPhase) {
    return { ok: false, reason: 'Die Phasenanzeigen stimmen nicht überein.' }
  }
  return { ok: true, reason: '' }
}

function collector(state: GameState): Tile | undefined {
  return tilesOf(state, 'dampfsammler')[0]
}

function condense(state: GameState, fluid: Fluid): void {
  const left = { ...fluid }
  const condensers = tilesOf(state, 'kondensator').filter((tile) => !isBroken(tile, state.balance))
  if (condensers.length === 0) {
    discharge(state, left, 'offener Kreislauf ohne Kondensator')
    return
  }
  for (const condenser of condensers) {
    const cap = Math.max(0, usableCapacity(condenser, state.balance) - condenser.usedThisRound)
    const room = freeWaterSpace(condenser, state.balance)
    const can = Math.min(cap, room, fluidTotal(left))
    const taken = takeFluid(left, can)
    const split = splitCompatible(readWater(condenser), taken)
    putWater(condenser, split.kept)
    addFluid(left, split.returned)
    const placed = fluidTotal(split.kept)
    condenser.usedThisRound += placed
    if (split.kept.dirty + split.kept.hotDirty > 0) contaminationRisk(state, condenser, 'verunreinigter Dampf')
    if (fluidRadio(split.kept) > 0) markRadioactive(state, condenser)
    if (placed > 0) {
      noteUse(state, 'kondensator')
      log(state, `${condenser.label} gewinnt ${placed} Wasser zurück.`, 'info')
    }
  }
  if (fluidTotal(left) > 0) discharge(state, left, 'Kondensator voll')
}

function meltdownIfNeeded(state: GameState, cause: string): boolean {
  for (const chamber of tilesOf(state, 'brennkammer')) {
    const cap = heatCapacity(chamber, state)
    if (chamber.heat > cap) {
      state.phase = 'ended'
      state.stats.meltdownCause = `${chamber.label}: ${chamber.heat} Wärme bei Kapazität ${cap}. ${cause}`
      state.stats.eventChain.push(state.stats.meltdownCause)
      const player = active(state)
      player.money -= state.balance.meltdownPenalty
      log(state, `Kernschmelze in ${chamber.label}. ${player.name} verliert ${state.balance.meltdownPenalty} Rubel.`, 'bad')
      const best = Math.max(...state.players.map((item) => item.money))
      state.winnerIds = state.players.filter((item) => item.money === best).map((item) => item.id)
      return true
    }
  }
  return false
}

function produce(state: GameState): void {
  log(state, 'Automatische Produktion beginnt.', 'info')
  for (const chamber of chamberOrder(state)) {
    const chips = fuelAmount(chamber)
    chamber.running = chips > 0
    chamber.power = chips
    if (chips <= 0) continue
    if (isBroken(chamber, state.balance)) {
      log(state, `${chamber.label} ist defekt und erzeugt keine Wärme.`, 'warn')
      continue
    }
    const heat = chips
    chamber.heat += heat
    if (state.mechanics.fuel) {
      const need = Math.min(chips, state.balance.fuelPerActiveRound)
      const poisoned = Math.min(chamber.poisonedFuel, need)
      chamber.poisonedFuel -= poisoned
      chamber.fuel -= need - poisoned
      if (poisoned > 0) contaminationRisk(state, chamber, 'vergifteter Brennstoff')
      chamber.running = fuelAmount(chamber) > 0
      chamber.power = fuelAmount(chamber)
    }
    noteUse(state, 'brennkammer')
    log(state, `${chamber.label} erzeugt ${heat} Wärme. Gespeichert: ${chamber.heat}.`, chamber.heat > heatCapacity(chamber, state) ? 'bad' : 'info')
  }

  const generator = tilesOf(state, 'dampferzeuger')[0]
  const col = collector(state)
  if (!generator || !col) return
  if (isBroken(generator, state.balance)) {
    log(state, 'Der Dampferzeuger ist defekt. Es entsteht kein Dampf.', 'bad')
    return
  }
  const exchanger = hasExchanger(state) ? tilesOf(state, 'waermetauscher').find((tile) => !isBroken(tile, state.balance)) : undefined
  const coreRan = chamberOrder(state).some((chamber) => fuelAmount(chamber) > 0 && !isBroken(chamber, state.balance))
  if (coreRan && state.mechanics.radiation) {
    for (const chamber of chamberOrder(state)) irradiateStoredWater(state, chamber)
    if (exchanger) irradiateStoredWater(state, exchanger)
  }
  if (exchanger) {
    let heatBudget = usableCapacity(exchanger, state.balance)
    let primaryWater = waterAmount(exchanger) + chamberOrder(state).reduce((sum, chamber) => sum + waterAmount(chamber), 0)
    let waterLeft = Math.min(waterAmount(generator), usableCapacity(generator, state.balance))
    for (const chamber of chamberOrder(state)) {
      if (waterLeft <= 0 || heatBudget <= 0 || primaryWater <= 0) break
      const use = Math.min(waterLeft, chamber.heat, heatBudget, primaryWater)
      if (use <= 0) continue
      const taken = takeWater(generator, use)
      chamber.heat -= use
      const steam = readSteam(col)
      addFluid(steam, taken)
      writeSteam(col, steam)
      waterLeft -= use
      heatBudget -= use
      primaryWater -= use
      noteUse(state, 'dampferzeuger')
      noteUse(state, 'waermetauscher')
      log(state, `Der Wärmetauscher kühlt ${chamber.label} um ${use}. Das Primärwasser bleibt im Kernkreislauf.`, 'info')
    }
  } else {
    for (const chamber of chamberOrder(state)) {
      const use = Math.min(waterAmount(chamber), chamber.heat, usableCapacity(generator, state.balance))
      if (use <= 0) continue
      let taken = takeWater(chamber, use)
      if (state.mechanics.radiation && fuelAmount(chamber) > 0) taken = irradiate(taken)
      chamber.heat -= use
      const steam = readSteam(col)
      addFluid(steam, taken)
      writeSteam(col, steam)
      noteUse(state, 'dampferzeuger')
      log(state, `${chamber.label} wird um ${use} gekühlt. ${chamber.heat} Wärme verbleiben dort.`, 'info')
      if (taken.dirty + taken.hotDirty > 0) contaminationRisk(state, chamber, 'verunreinigtes Kühlwasser')
      if (fluidRadio(taken) > 0) markRadioactive(state, chamber)
    }
  }
  const made = steamAmount(col)
  state.stats.radioactiveWaterSeen += fluidRadio(readSteam(col))
  log(state, `Der Dampfsammler nimmt ${made} Dampf auf.`, 'info')
}

function irradiateStoredWater(state: GameState, tile: Tile): void {
  if (waterAmount(tile) <= 0) return
  const water = takeWater(tile, waterAmount(tile))
  putWater(tile, irradiate(water))
  markRadioactive(state, tile)
  log(state, `${tile.label}: Kühlwasser ist radioaktiv.`, 'warn')
}

function runTurbine(state: GameState, fluid: Fluid, applyFriction = true): void {
  const steam = fluidTotal(fluid)
  const turbine = tilesOf(state, 'turbine')[0]
  log(state, `Die Turbine erhält ${steam} Dampf.`, 'info')
  if (!turbine || isBroken(turbine, state.balance)) {
    log(state, 'Die Turbine ist defekt. Der Dampf geht ungenutzt weiter.', 'bad')
    condense(state, fluid)
    return
  }
  noteUse(state, 'turbine')
  if (fluid.dirty + fluid.hotDirty > 0) contaminationRisk(state, turbine, 'verunreinigter Dampf')
  if (fluidRadio(fluid) > 0) markRadioactive(state, turbine)

  if (!state.gridConnected) {
    state.rpm += steam
    log(state, `Die Drehzahl steigt auf ${state.rpm}.`, 'info')
    if (applyFriction) {
      state.rpm = Math.max(0, state.rpm - state.balance.friction)
      log(state, `Die Reibung senkt die Drehzahl auf ${state.rpm}.`, 'info')
    }
    if (state.mechanics.overspeed && state.rpm >= state.balance.overspeedRpm) {
      state.stats.incidents += 1
      state.gridConnected = false
      addWear(state, turbine, 1, 'Überdrehzahl')
      fine(state, state.balance.overspeedFine, 'Turbinenüberdrehzahl', true)
      log(state, 'Turbinenüberdrehzahl. Das Netz bleibt getrennt.', 'bad')
      state.stats.eventChain.push(`Runde ${state.round}: Turbinenüberdrehzahl bei ${state.rpm}.`)
    } else if (state.rpm === state.balance.syncRpm) {
      log(state, 'Der Generator kann synchronisiert werden.', 'good')
    }
    condense(state, fluid)
    return
  }

  state.rpm = state.balance.syncRpm
  const econ = usableCapacity(turbine, state.balance)
  const already = turbine.usedThisRound
  const useful = Math.min(steam, Math.max(0, econ - already))
  const extra = Math.max(0, steam - useful)
  turbine.usedThisRound += steam
  const player = active(state)
  const gained = useful * state.balance.incomePerSteam * state.incomeMultiplier
  player.money += gained
  player.income += gained
  player.energyProduced += useful
  player.energyLifetime += useful
  noteUse(state, 'generator')
  noteUse(state, 'netzanschluss')
  state.roundFeed += useful
  log(state, `${useful} Dampf erzeugen ${useful} Energie und ${gained} Rubel.`, 'good')
  if (extra > 0 && state.mechanics.localDamage) {
    state.stats.incidents += 1
    addWear(state, turbine, state.balance.overloadWear, 'überlastete Turbine')
    log(state, `${extra} Dampf überlasten die Turbine.`, 'bad')
    state.stats.eventChain.push(`Runde ${state.round}: Turbine überlastet.`)
  }
  grantContacts(state, state.activePlayer)
  condense(state, fluid)
}

function advancePhases(state: GameState): void {
  const count = state.balance.phaseCount
  state.gridPhase = mod(state.gridPhase + state.balance.gridPhaseStep, count)
  const delta = state.rpm - state.balance.syncRpm + state.balance.gridPhaseStep
  state.generatorPhase = mod(state.generatorPhase + delta, count)
  log(state, `Phasenanzeige: Netz ${state.gridPhase}, Generator ${state.generatorPhase}.`, 'info')
}

function agePlant(state: GameState): void {
  if (!state.mechanics.aging || state.agingDisabled) return
  for (let i = 0; i < state.balance.agingPerRound; i++) {
    const candidates = state.tiles.filter((tile) => !tile.faceDown && !isBroken(tile, state.balance))
    if (candidates.length === 0) return
    const roll = randInt(state.rngState, candidates.length)
    state.rngState = roll.state
    const tile = candidates[roll.value]
    tile.wear += 1
    state.stats.wearCreated += 1
    log(state, `Natürliche Alterung: ${tile.label} erhält einen Verschleißchip.`, 'warn')
  }
}

function checkPressure(state: GameState): void {
  for (const vessel of tilesOf(state, 'druckbehaelter')) {
    const cap = usableCapacity(vessel, state.balance)
    const held = steamAmount(vessel)
    if (held > cap) {
      const lost = held - cap
      const bag = readSteam(vessel)
      takeFluid(bag, lost)
      writeSteam(vessel, bag)
      state.stats.incidents += 1
      addWear(state, vessel, state.balance.pressureWear, 'überfüllter Druckbehälter')
      fine(state, state.balance.pressureFine, 'Druckentlastung')
      log(state, `${vessel.label} entlastet ${lost} Dampf. Das Wasser geht verloren.`, 'bad')
    }
  }
}

function settleDemand(state: GameState): void {
  if (!state.mechanics.demand || !state.demandActive) {
    log(state, 'Der Bedarfsmesser ist noch nicht aktiv.', 'info')
    return
  }
  const demand = effectiveDemand(state)
  const exported = Math.min(state.exportSale, state.roundFeed)
  const feed = Math.max(0, state.roundFeed - exported) + state.feedBonus
  state.gridVoltage = state.gridVoltage + feed - demand
  const deviation = feed - demand
  state.stats.demandTotal += demand
  state.stats.feedTotal += feed
  state.stats.deviationSum += Math.abs(deviation)
  state.stats.maxOver = Math.max(state.stats.maxOver, deviation)
  state.stats.maxUnder = Math.max(state.stats.maxUnder, -deviation)
  log(state, `Netzabrechnung: Einspeisung ${feed}, Bedarf ${demand}, Spannung ${state.gridVoltage}.`, 'info')
  const limits = voltageLimits(state)
  if (state.gridVoltage > limits.max || state.gridVoltage < limits.min) {
    const player = active(state)
    state.gridConnected = false
    player.money -= state.balance.collapseFine
    state.gridVoltage = 0
    const generator = tilesOf(state, 'generator')[0]
    if (generator) addWear(state, generator, state.balance.collapseWear, 'Netzzusammenbruch')
    state.stats.collapses += 1
    state.stats.incidents += 1
    state.stats.collapseBlame.push(`${player.name}, Runde ${state.round}`)
    log(state, `Netzzusammenbruch. ${player.name} verliert ${state.balance.collapseFine} Rubel. Das Netz ist getrennt.`, 'bad')
    state.stats.eventChain.push(`Runde ${state.round}: Netzzusammenbruch durch ${player.name}.`)
  }
}

function finishRound(state: GameState): void {
  if (state.envShieldRounds > 0) state.envShieldRounds -= 1
  if (state.inspectShield > 0) state.inspectShield -= 1
  advancePhases(state)
  checkPressure(state)
  agePlant(state)
  if (meltdownIfNeeded(state, 'Nach der Alterung lag mehr Wärme als Kapazität in der Brennkammer.')) return
  state.stats.rounds += 1
  state.roundsThisShift += 1
  state.round += 1
  state.cardsPlayedThisRound = 0
  state.incomeMultiplier = 1
  state.ignoreFine = false
  state.expertAlign = false
  for (const tile of state.tiles) {
    tile.usedThisRound = 0
    tile.ignoreWear = false
  }
  state.actionsLeft = state.mechanics.apLimit ? state.balance.actionsPerRound : 99
  state.phase = 'shift'
  log(state, 'Die Betriebsrunde ist abgeschlossen. Schicht fortsetzen oder übergeben.', 'info')
}

function beginProduction(state: GameState, original: GameState): ActionResult {
  void original
  if (state.stats.rounds > 0) {
    settleDemand(state)
    beginNextOperatingRound(state)
  }
  produce(state)
  if (meltdownIfNeeded(state, 'Nach der Produktion überschritt die Wärme die Kapazität.')) return succeed(state)
  const collectorTile = collector(state)
  log(
    state,
    collectorTile
      ? `Der Dampf bleibt im Sammler (${steamAmount(collectorTile)}). In der Steuerung wird er als Chip weitergelegt.`
      : 'Es gibt keinen Dampfsammler.',
    'info',
  )
  finishRound(state)
  return succeed(state)
}

export function refreshWarnings(state: GameState): void {
  const warnings: string[] = []
  for (const chamber of tilesOf(state, 'brennkammer')) {
    const cap = heatCapacity(chamber, state)
    if (chamber.heat >= cap && cap > 0) warnings.push(`${chamber.label}: Wärme an der Grenze (${chamber.heat}/${cap}).`)
    else if (chamber.heat >= cap - 1 && chamber.running) warnings.push(`${chamber.label}: Wärme ${chamber.heat} von ${cap}.`)
    if (fuelAmount(chamber) > 0 && state.mechanics.fuel && fuelAmount(chamber) <= 1) {
      warnings.push(`${chamber.label}: Brennstoff wird knapp.`)
    }
  }
  if (!state.gridConnected && state.rpm >= state.balance.overspeedRpm - 1) {
    warnings.push(`Drehzahl ${state.rpm}: Überdrehzahl droht ab ${state.balance.overspeedRpm}.`)
  }
  if (!state.gridConnected && state.rpm === state.balance.syncRpm) {
    warnings.push('Synchrondrehzahl erreicht. Phasen prüfen und Netzschalter schließen.')
  }
  const generator = tilesOf(state, 'dampferzeuger')[0]
  if (generator && waterAmount(generator) === 0) warnings.push('Im Dampferzeuger ist kein Wasser.')
  for (const filter of tilesOf(state, 'wasserfilter')) {
    if (filter.filterLoad >= usableCapacity(filter, state.balance)) warnings.push(`${filter.label} ist voll.`)
  }
  for (const store of tilesOf(state, 'abfalllager')) {
    if (store.waste >= usableCapacity(store, state.balance)) warnings.push(`${store.label} ist voll.`)
  }
  if (state.mechanics.neighbors) warnings.push('Nachbarschaftsregeln sind eingeschaltet, im Prototyp aber noch ohne Wirkung.')
  if (state.mechanics.demand && state.demandActive) {
    const limits = voltageLimits(state)
    if (state.gridVoltage <= limits.min + 1) warnings.push(`Netzspannung ${state.gridVoltage}: nahe der Untergrenze ${limits.min}.`)
    if (state.gridVoltage >= limits.max - 1) warnings.push(`Netzspannung ${state.gridVoltage}: nahe der Obergrenze ${limits.max}.`)
  }
  if (state.mechanics.radiation && state.envStage > 0) warnings.push(`Fluss: ${ENV_TEXT[state.envStage]}`)
  state.warnings = warnings
}

function requireControl(state: GameState): string | null {
  if (state.phase !== 'control') return 'Diese Aktion geht nur in der Steuerungsphase.'
  return null
}

function removeBlack(tile: Tile): boolean {
  if (tile.wear > 0) {
    tile.wear -= 1
    return true
  }
  if (tile.filterLoad > 0) {
    tile.filterLoad -= 1
    return true
  }
  if (tile.waste > 0) {
    tile.waste -= 1
    return true
  }
  if (tile.dirty > 0) {
    tile.dirty -= 1
    tile.water += 1
    return true
  }
  if (tile.dirtySteam > 0) {
    tile.dirtySteam -= 1
    tile.steam += 1
    return true
  }
  if (tile.poisonedFuel > 0) {
    tile.poisonedFuel -= 1
    tile.fuel += 1
    return true
  }
  return false
}

function playCard(state: GameState, card: CardId, tileId?: string, tileIds?: string[]): string | null {
  if (!state.mechanics.cards) return 'Regierungskontakte sind abgeschaltet.'
  if (state.phase !== 'control') return 'Kontakte können nur in der Steuerungsphase gespielt werden.'
  if (state.cardsPlayedThisRound >= 1) return 'In dieser Runde wurde schon ein Kontakt genutzt.'
  const player = active(state)
  const index = player.hand.indexOf(card)
  if (index < 0) return 'Diese Karte liegt nicht auf deiner Hand.'
  player.hand.splice(index, 1)
  state.cardsPlayedThisRound += 1
  state.stats.cardsUsed[card] = (state.stats.cardsUsed[card] ?? 0) + 1
  log(state, `${player.name} spielt „${CARD_INFO[card].name}“.`, 'good')

  if (card === 'see') {
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    if (!intake) return 'Keine Wasserzufuhr.'
    const space = freeWaterSpace(intake, state.balance)
    const put = Math.min(6, space)
    intake.dirty += put
    log(state, `${put} verunreinigte Wasserchips kommen an die Zufuhr.`, 'info')
  } else if (card === 'express') {
    const chambers = tilesOf(state, 'brennkammer').slice(0, 2)
    for (const chamber of chambers) {
      chamber.fuel = state.balance.chamberFuelCapacity
      chamber.poisonedFuel = 0
      chamber.running = true
      chamber.power = chamber.fuel
      const rod = tilesOf(state, 'brennstabsteuerung').find((tile) => tile.linkedChamberId === chamber.id)
      if (rod) {
        rod.fuel = 0
        rod.poisonedFuel = 0
      }
    }
    log(state, 'Zwei Brennkammern sind wieder mit Brennstoff gefüllt.', 'info')
  } else if (card === 'held') {
    state.incomeMultiplier = 2
  } else if (card === 'budget') {
    state.actionsLeft += 3
  } else if (card === 'muell') {
    let removed = 0
    const ids = tileIds && tileIds.length > 0 ? tileIds : state.tiles.map((tile) => tile.id)
    for (const id of ids) {
      const tile = tileById(state, id)
      if (!tile) continue
      while (removed < 4 && removeBlack(tile)) removed += 1
    }
    log(state, `${removed} schwarze Chips sind endgültig verschwunden.`, 'good')
  } else if (card === 'militaer') {
    const tile = tileId ? tileById(state, tileId) : undefined
    if (!tile) return 'Für die Reparatur muss eine Maschine gewählt werden.'
    tile.wear = 0
    log(state, `${tile.label} ist vollständig instand gesetzt.`, 'good')
  } else if (card === 'statistik') {
    const tile = tileId ? tileById(state, tileId) : undefined
    if (!tile) return 'Es muss eine Maschine gewählt werden.'
    tile.ignoreWear = true
    log(state, `Verschleiß von ${tile.label} zählt in dieser Runde nicht.`, 'info')
  } else if (card === 'partei') {
    return handoff(state, true)
  } else if (card === 'ueberstunden') {
    state.overtimeForNext = true
    log(state, 'Die nächste Schicht muss mindestens drei Betriebsrunden übernehmen.', 'warn')
  } else if (card === 'general') {
    const extras = state.tiles.filter((tile) => !isCore(tile.kind))
    if (extras.length === 0) return 'Es gibt kein Zusatzmodul zum Ersetzen.'
    const roll = randInt(state.rngState, extras.length)
    state.rngState = roll.state
    const victim = extras[roll.value]
    if (victim.radioactive) {
      active(state).money -= state.balance.radioReplaceCost
      log(state, `Entsorgung der kontaminierten Maschine kostet ${state.balance.radioReplaceCost} Rubel.`, 'warn')
    }
    victim.radioactive = false
    victim.hot = 0
    victim.hotDirty = 0
    victim.hotSteam = 0
    victim.hotDirtySteam = 0
    const kinds = Object.keys(state.balance.pool) as ComponentKind[]
    const pick = randInt(state.rngState, kinds.length)
    state.rngState = pick.state
    victim.kind = kinds[pick.value]
    victim.wear = 0
    victim.running = false
    victim.power = 0
    victim.heat = 0
    victim.water = victim.kind === 'kuehlwasserbecken' ? state.balance.pondCapacity : 0
    victim.dirty = 0
    victim.steam = 0
    victim.dirtySteam = 0
    victim.filterLoad = 0
    victim.waste = 0
    victim.fuel = victim.kind === 'brennkammer' ? state.balance.chamberFuelCapacity : 0
    victim.poisonedFuel = 0
    victim.linkedChamberId = null
    assignRods(state.tiles)
    labelTiles(state.tiles)
    state.coolingOrder = tilesOf(state, 'brennkammer').map((tile) => tile.id)
    log(state, `Ein Zusatzmodul wurde durch ${victim.label} ersetzt.`, 'warn')
  } else if (card === 'unbedenklich') {
    state.ignoreFine = true
  } else if (card === 'grenzwerte') {
    state.ignoreFine = true
    log(state, 'Die nächste bürokratische Strafe dieser Runde wird übersehen. Schäden bleiben.', 'info')
  } else if (card === 'moskau') {
    state.generatorPhase = state.gridPhase
    state.expertAlign = true
    log(state, 'Der Experte gleicht die Generatorphase an.', 'good')
  } else if (card === 'stromausfall') {
    state.roundDemandAdjust -= state.balance.outageDemand
  } else if (card === 'sperrstunde') {
    state.demandFactor = 0.5
  } else if (card === 'export') {
    state.exportSale = state.balance.exportCap
  } else if (card === 'parteitag') {
    state.roundDemandAdjust += state.balance.partyDemand
  } else if (card === 'netzgrenzen') {
    state.wideLimits = true
  } else if (card === 'importe') {
    state.feedBonus += state.balance.importFeed
  } else if (card === 'fische' || card === 'staatsgeheimnis') {
    state.ignoreEnvFine = true
  } else if (card === 'messgeraete') {
    state.envShieldRounds = Math.max(state.envShieldRounds, 1)
  } else if (card === 'nebenfluss') {
    state.river.clean += state.balance.sideRiverWater
  } else if (card === 'sperrgebiet') {
    state.inspectShield = state.balance.inspectRounds
  } else if (card === 'gewaesser') {
    active(state).money += state.balance.envAward
  } else if (card === 'endlagerkarte') {
    const store = tilesOf(state, 'endlager')[0]
    if (!store) return 'Kein Endlager vorhanden.'
    store.endBonus += state.balance.endCardBonus
  }
  return null
}

function isCore(kind: ComponentKind): boolean {
  return isCoreKind(kind)
}

function beginNextOperatingRound(state: GameState): void {
  state.roundFeed = 0
  state.roundDemandAdjust = 0
  state.demandFactor = 1
  state.feedBonus = 0
  state.exportSale = 0
  state.wideLimits = false
  if (!state.mechanics.demand) return
  state.currentDemand = state.nextDemand ?? state.currentDemand
  state.nextDemand = state.balance.demandPreview > 0 ? drawDemand(state) : null
  if (state.currentDemand) log(state, `Bedarfskarte: ${state.currentDemand.title} (${state.currentDemand.demand}).`, 'info')
}

function handoff(state: GameState, forced: boolean): string | null {
  if (!forced) {
    if (state.phase !== 'shift' && state.phase !== 'control') return 'Die Schicht kann jetzt nicht übergeben werden.'
    if (state.phase === 'control' && state.roundsThisShift < state.minRoundsThisShift) {
      return 'Zuerst muss mindestens eine Betriebsrunde abgeschlossen sein.'
    }
    if (state.roundsThisShift < state.minRoundsThisShift) {
      return `Diese Schicht braucht noch ${state.minRoundsThisShift - state.roundsThisShift} Betriebsrunde(n).`
    }
  }
  if (state.phase === 'control' && state.stats.rounds > 0) settleDemand(state)
  if (state.phase === 'shift' && state.stats.rounds > 0) {
    settleDemand(state)
    beginNextOperatingRound(state)
  } else if (state.phase === 'shift') {
    beginNextOperatingRound(state)
  }
  const next = state.solo ? state.activePlayer : (state.activePlayer + 1) % state.players.length
  log(state, `${active(state).name} übergibt die Schicht.`, 'info')
  state.activePlayer = next
  state.shift += 1
  state.stats.shifts += 1
  state.roundsThisShift = 0
  state.minRoundsThisShift = state.overtimeForNext ? state.balance.overtimeRounds : state.balance.minRoundsPerShift
  state.overtimeForNext = false
  state.actionsLeft = state.mechanics.apLimit ? state.balance.actionsPerRound : 99
  state.cardsPlayedThisRound = 0
  state.phase = state.solo ? 'control' : 'handoff'
  if (state.solo) log(state, 'Neue Schicht. Das Kraftwerk bleibt unverändert.', 'info')
  return null
}

function applyDev(state: GameState, action: Extract<Action, { type: 'dev' }>): string | null {
  const patch = action.patch
  if (patch.money) {
    const player = state.players[patch.money.player]
    if (!player) return 'Spieler nicht gefunden.'
    player.money = patch.money.value
  }
  if (patch.activePlayer !== undefined) {
    if (!state.players[patch.activePlayer]) return 'Spieler nicht gefunden.'
    state.activePlayer = patch.activePlayer
  }
  if (patch.rpm !== undefined) state.rpm = Math.max(0, Math.floor(patch.rpm))
  if (patch.gridConnected !== undefined) state.gridConnected = patch.gridConnected
  if (patch.gridPhase !== undefined) state.gridPhase = mod(patch.gridPhase, state.balance.phaseCount)
  if (patch.generatorPhase !== undefined) state.generatorPhase = mod(patch.generatorPhase, state.balance.phaseCount)
  if (patch.agingDisabled !== undefined) state.agingDisabled = patch.agingDisabled
  if (patch.gridVoltage !== undefined) state.gridVoltage = patch.gridVoltage
  if (patch.demandActive !== undefined) state.demandActive = patch.demandActive
  if (patch.river) state.river = { ...state.river, ...patch.river }
  if (patch.envStage !== undefined) state.envStage = patch.envStage
  if (patch.everSynced !== undefined) state.everSynced = patch.everSynced
  if (patch.roundFeed !== undefined) state.roundFeed = Math.max(0, patch.roundFeed)
  if (patch.envShieldRounds !== undefined) state.envShieldRounds = Math.max(0, patch.envShieldRounds)
  if (patch.inspectShield !== undefined) state.inspectShield = Math.max(0, patch.inspectShield)
  if (patch.currentDemand !== undefined && state.currentDemand) state.currentDemand = { ...state.currentDemand, demand: patch.currentDemand }
  if (patch.nextDemand !== undefined && state.nextDemand) state.nextDemand = { ...state.nextDemand, demand: patch.nextDemand }
  if (patch.hand) {
    const player = state.players[patch.hand.player]
    if (!player) return 'Spieler nicht gefunden.'
    player.hand = patch.hand.cards.slice(0, state.balance.handLimit)
  }
  if (patch.tile) {
    const tile = tileById(state, patch.tile.id)
    if (!tile) return 'Bauteil nicht gefunden.'
    const { id: _id, ...rest } = patch.tile
    Object.assign(tile, rest)
  }
  if (patch.removeTileId) {
    const tile = tileById(state, patch.removeTileId)
    if (!tile) return 'Bauteil nicht gefunden.'
    if (isCore(tile.kind) && tilesOf(state, tile.kind).length <= 1) return 'Das letzte Grundbauteil dieser Art bleibt.'
    state.tiles = state.tiles.filter((item) => item.id !== tile.id)
    assignRods(state.tiles)
    labelTiles(state.tiles)
  }
  if (patch.addTileKind) {
    const tile = makeTile(patch.addTileKind, state.tiles.length, 2)
    if (tile.kind === 'brennkammer') {
      const spot = state.tiles.length
      state.tiles.push(tile)
      state.tiles.push(makeTile('brennstabsteuerung', spot, 3))
      assignRods(state.tiles)
      const rod = state.tiles.find((item) => item.kind === 'brennstabsteuerung' && item.linkedChamberId === tile.id)
      if (rod) rod.fuel = state.balance.chamberFuelCapacity
    } else {
      if (tile.kind === 'kuehlwasserbecken') tile.water = state.balance.pondCapacity
      state.tiles.push(tile)
      assignRods(state.tiles)
    }
    labelTiles(state.tiles)
  }
  if (patch.replaceTile) {
    const tile = tileById(state, patch.replaceTile.id)
    if (!tile) return 'Bauteil nicht gefunden.'
    tile.kind = patch.replaceTile.kind
    tile.wear = 0
    assignRods(state.tiles)
    labelTiles(state.tiles)
  }
  if (patch.moveTile) {
    const tile = tileById(state, patch.moveTile.id)
    if (!tile) return 'Bauteil nicht gefunden.'
    const taken = state.tiles.some(
      (item) => item.id !== tile.id && item.q === patch.moveTile?.q && item.r === patch.moveTile?.r,
    )
    if (taken) return 'Dieses Feld ist belegt.'
    tile.q = patch.moveTile.q
    tile.r = patch.moveTile.r
  }
  if (patch.regenerate) {
    const fresh = createGame({
      seed: `${state.seed}-neu`,
      scenarioId: 'zufall',
      playerNames: state.players.map((player) => player.name),
      solo: state.solo,
      balance: state.balance,
      mechanics: state.mechanics,
    })
    fresh.players = state.players
    Object.assign(state, fresh)
  }
  if (patch.trigger === 'meltdown') {
    const chamber = tilesOf(state, 'brennkammer')[0]
    if (chamber) chamber.heat = heatCapacity(chamber, state) + 1
    meltdownIfNeeded(state, 'Im Entwicklermodus ausgelöst.')
  }
  if (patch.trigger === 'overspeed') {
    state.rpm = state.balance.overspeedRpm
    const turbine = tilesOf(state, 'turbine')[0]
    if (turbine) addWear(state, turbine, 1, 'Entwickler: Überdrehzahl')
    fine(state, state.balance.overspeedFine, 'Turbinenüberdrehzahl', true)
    state.stats.incidents += 1
  }
  if (patch.trigger === 'overload') {
    const turbine = tilesOf(state, 'turbine')[0]
    if (turbine) addWear(state, turbine, state.balance.overloadWear, 'Entwickler: Überlast')
    state.stats.incidents += 1
  }
  if (patch.trigger === 'syncFail') {
    const generator = tilesOf(state, 'generator')[0]
    if (generator) addWear(state, generator, state.balance.syncFailWear, 'Entwickler: Synchronisation')
    fine(state, state.balance.syncFailFine, 'Fehlgeschlagene Synchronisation')
    state.stats.incidents += 1
  }
  if (patch.trigger === 'pressure') {
    const vessel = tilesOf(state, 'druckbehaelter')[0]
    if (vessel) {
      vessel.steam = usableCapacity(vessel, state.balance) + 1
      checkPressure(state)
    }
  }
  if (patch.trigger === 'pump') {
    const pump = tilesOf(state, 'wasserpumpe')[0]
    if (pump) pump.wear = usableCapacity(pump, { ...state.balance }) + pump.wear
    log(state, 'Pumpe im Entwicklermodus defekt gesetzt.', 'warn')
  }
  if (patch.skipRound && state.phase === 'control') {
    const produced = beginProduction(state, state)
    if (!produced.ok) return produced.reason ?? 'Runde konnte nicht übersprungen werden.'
    Object.assign(state, produced.state)
    const col = collector(state)
    const turbine = tilesOf(state, 'turbine')[0]
    if (col && turbine && steamAmount(col) > 0 && produced.state.phase === 'shift') {
      state.phase = 'control'
      const moved = applyAction(state, { type: 'moveSteam', fromId: col.id, toId: turbine.id, amount: steamAmount(col) })
      if (moved.ok) Object.assign(state, moved.state)
      state.phase = 'shift'
    }
  }
  log(state, 'Entwicklereingriff ausgeführt.', 'info')
  return null
}

function takeSteam(tile: Tile, amount: number): Fluid {
  const bag = readSteam(tile)
  const taken = takeFluid(bag, amount)
  writeSteam(tile, bag)
  return taken
}

function putSteam(tile: Tile, fluid: Fluid): void {
  const bag = readSteam(tile)
  addFluid(bag, fluid)
  writeSteam(tile, bag)
}

function moveSteam(state: GameState, fromId: string, toId: string, rawAmount: number): string | null {
  const from = tileById(state, fromId)
  const to = tileById(state, toId)
  if (!from || !to) return 'Quelle oder Ziel fehlt.'
  if (from.id === to.id) return 'Quelle und Ziel sind gleich.'
  if (from.kind !== 'dampfsammler' && from.kind !== 'druckbehaelter') return 'Dampf liegt nur im Sammler oder Druckbehälter.'
  const targets: ComponentKind[] = ['dampfsammler', 'druckbehaelter', 'turbine', 'bypassventil', 'sicherheitsventil', 'deaerator']
  if (!targets.includes(to.kind)) return 'Dampf kann dort nicht abgelegt werden.'
  if (isBroken(to, state.balance) && to.kind !== 'turbine') return `${to.label} ist defekt.`
  const amount = Math.floor(rawAmount)
  if (amount <= 0) return 'Die Menge muss mindestens 1 sein.'
  if (steamAmount(from) < amount) return 'Dort liegt nicht genug Dampf.'

  if (to.kind === 'dampfsammler' || to.kind === 'druckbehaelter') {
    if (freeSteamSpace(to, state.balance) < amount) return 'Am Ziel ist nicht genug Platz.'
  }
  if (to.kind === 'turbine') {
    const valve = tilesOf(state, 'turbinenventil').find((tile) => !isBroken(tile, state.balance))
    if (valve && valve.usedThisRound + amount > usableCapacity(valve, state.balance)) {
      return 'Das Turbinenventil lässt diese Runde nicht mehr Dampf durch.'
    }
  }
  if (to.kind === 'bypassventil' || to.kind === 'sicherheitsventil') {
    if (to.usedThisRound + amount > usableCapacity(to, state.balance)) return `${to.label} schafft diese Menge nicht.`
  }
  if (to.kind === 'deaerator') {
    const room = Math.max(0, Math.min(state.balance.deaeratorSteam, usableCapacity(to, state.balance)) - to.usedThisRound)
    if (amount > room) return 'Der Entgaser schafft diese Menge nicht.'
    if (wasteSpace(state) < 1 && tilesOf(state, 'abfalllager').length > 0) return 'Für den Entgaser fehlt Platz im Abfalllager.'
  }

  const cost = spend(state, 1)
  if (cost) return cost
  const moved = takeSteam(from, amount)

  if (to.kind === 'dampfsammler' || to.kind === 'druckbehaelter') {
    putSteam(to, moved)
    if (fluidRadio(moved) > 0) markRadioactive(state, to)
    log(state, `${amount} Dampf von ${from.label} nach ${to.label}.`, 'info')
    return null
  }
  if (to.kind === 'bypassventil') {
    to.usedThisRound += amount
    noteUse(state, 'bypassventil')
    log(state, `Das Bypassventil leitet ${amount} Dampf um.`, 'info')
    condense(state, moved)
    return null
  }
  if (to.kind === 'sicherheitsventil') {
    to.usedThisRound += amount
    noteUse(state, 'sicherheitsventil')
    discharge(state, moved, 'Sicherheitsventil')
    return null
  }
  if (to.kind === 'deaerator') {
    to.usedThisRound += amount
    const spot = state.tiles.find((tile) => tile.dirty + tile.hotDirty > 0)
    let cleaned = 0
    if (spot) {
      const bag = { clean: spot.water, dirty: spot.dirty, hot: spot.hot, hotDirty: spot.hotDirty }
      const result = cleanBlack(bag, usableCapacity(to, state.balance))
      cleaned = result.cleaned
      if (cleaned > 0) {
        if (!depositWaste(state, cleaned, false)) return 'Abfall kann nicht eingelagert werden.'
        spot.water = result.fluid.clean
        spot.dirty = result.fluid.dirty
        spot.hot = result.fluid.hot
        spot.hotDirty = result.fluid.hotDirty
      }
    }
    const home = spot ?? tilesOf(state, 'wasserzufuhr')[0]
    if (home) putFluid(home, moved)
    if (fluidRadio(moved) > 0 && home) markRadioactive(state, home)
    noteUse(state, 'deaerator')
    log(state, `Der Entgaser reinigt ${cleaned} Wasser und verbraucht Dampf.`, 'info')
    return null
  }

  const valve = tilesOf(state, 'turbinenventil').find((tile) => !isBroken(tile, state.balance))
  if (valve) valve.usedThisRound += amount
  const turbine = tilesOf(state, 'turbine')[0]
  const first = !turbine || turbine.usedThisRound === 0
  runTurbine(state, moved, first && !state.gridConnected)
  return null
}

export function applyAction(current: GameState, action: Action): ActionResult {
  const state = cloneState(current)
  if (state.phase === 'ended' && action.type !== 'dev') return fail(current, 'Die Partie ist beendet.')

  if (action.type === 'revealNext' || action.type === 'revealAll') {
    if (state.phase !== 'reveal') return fail(current, 'Es gibt nichts aufzudecken.')
    const hidden = state.tiles.filter((tile) => tile.faceDown)
    if (action.type === 'revealAll') {
      for (const tile of hidden) tile.faceDown = false
    } else if (hidden[0]) {
      hidden[0].faceDown = false
    }
    if (state.tiles.every((tile) => !tile.faceDown)) {
      state.phase = 'control'
      log(state, 'Alle Plättchen sind aufgedeckt. Die erste Schicht beginnt.', 'info')
    }
    return succeed(state)
  }

  if (action.type === 'acceptHandoff') {
    if (state.phase !== 'handoff') return fail(current, 'Es wartet keine Übergabe.')
    state.phase = 'control'
    log(state, `${active(state).name} übernimmt das Kraftwerk.`, 'info')
    return succeed(state)
  }

  if (action.type === 'dev') {
    const problem = applyDev(state, action)
    if (problem) return fail(current, problem)
    return succeed(state)
  }

  if (action.type === 'continueShift') {
    if (state.phase !== 'shift') return fail(current, 'Die Schicht kann jetzt nicht fortgesetzt werden.')
    state.phase = 'control'
    return succeed(state)
  }

  if (action.type === 'decontaminate') {
    const blocked = requireControl(state)
    if (blocked) return fail(current, blocked)
    const plant = tilesOf(state, 'dekontamination').find((tile) => !isBroken(tile, state.balance))
    if (!plant) return fail(current, 'Keine betriebsbereite Dekontaminationsanlage.')
    const tile = tileById(state, action.tileId)
    if (!tile) return fail(current, 'Bauteil nicht gefunden.')
    const store = tilesOf(state, 'endlager').find((item) => !isBroken(item, state.balance))
    if (!store) return fail(current, 'Ohne Endlager können die grünen Marker nicht abgelegt werden.')
    const room = Math.max(0, usableCapacity(store, state.balance) - store.radioWaste)
    const amount = Math.min(action.amount, usableCapacity(plant, state.balance), room, tile.hot + tile.hotDirty)
    if (amount <= 0) return fail(current, 'Dort gibt es nichts zu dekontaminieren oder das Endlager ist voll.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    const result = stripGreen({ clean: tile.water, dirty: tile.dirty, hot: tile.hot, hotDirty: tile.hotDirty }, amount)
    tile.water = result.fluid.clean
    tile.dirty = result.fluid.dirty
    tile.hot = result.fluid.hot
    tile.hotDirty = result.fluid.hotDirty
    store.radioWaste += result.removed
    state.stats.deconUses += 1
    noteUse(state, 'dekontamination')
    log(state, `${result.removed} grüne Marker wandern ins Endlager.`, 'good')
    return succeed(state)
  }

  if (action.type === 'returnRiver') {
    const blocked = requireControl(state)
    if (blocked) return fail(current, blocked)
    const tile = tileById(state, action.tileId)
    if (!tile || waterAmount(tile) < action.amount) return fail(current, 'Dort liegt nicht genug Wasser.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    discharge(state, takeWater(tile, action.amount), 'Rückführung')
    return succeed(state)
  }

  if (action.type === 'endShift') {
    const problem = handoff(state, false)
    if (problem) return fail(current, problem)
    return succeed(state)
  }

  if (action.type === 'beginRound') {
    const blocked = requireControl(state)
    if (blocked) return fail(current, blocked)
    return beginProduction(state, current)
  }

  if (action.type === 'distribute') {
    return fail(current, 'Dampf wird als Chip verschoben.')
  }

  if (action.type === 'setCoolingOrder') {
    const blocked = requireControl(state)
    if (blocked) return fail(current, blocked)
    state.coolingOrder = action.order.slice()
    return succeed(state)
  }

  if (action.type === 'playCard') {
    const problem = playCard(state, action.card, action.tileId, action.tileIds)
    if (problem) return fail(current, problem)
    return succeed(state)
  }

  const blocked = requireControl(state)
  if (blocked) return fail(current, blocked)

  if (action.type === 'moveFuel') {
    const from = tileById(state, action.fromId)
    const to = tileById(state, action.toId)
    if (!from || !to) return fail(current, 'Quelle oder Ziel fehlt.')
    const rod = from.kind === 'brennstabsteuerung' ? from : to.kind === 'brennstabsteuerung' ? to : undefined
    const chamber = from.kind === 'brennkammer' ? from : to.kind === 'brennkammer' ? to : undefined
    if (!rod || !chamber || rod.linkedChamberId !== chamber.id) {
      return fail(current, 'Uran-Chips gehören auf den Kontrollstab oder in die zugehörige Kammer.')
    }
    if (rod.faceDown || chamber.faceDown) return fail(current, 'Das Feld ist noch verdeckt.')
    if (isBroken(rod, state.balance)) return fail(current, 'Der Kontrollstab ist defekt.')
    if (isBroken(chamber, state.balance)) return fail(current, `${chamber.label} ist defekt.`)
    const amount = Math.floor(action.amount)
    if (amount <= 0) return fail(current, 'Die Menge muss mindestens 1 sein.')
    if (fuelAmount(from) < amount) return fail(current, 'Dort liegen nicht genug Uran-Chips.')
    if (freeFuelSpace(to, state.balance) < amount) return fail(current, 'Am Ziel ist nicht genug Platz.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    let left = amount
    const poisoned = Math.min(from.poisonedFuel, left)
    from.poisonedFuel -= poisoned
    to.poisonedFuel += poisoned
    left -= poisoned
    from.fuel -= left
    to.fuel += left
    chamber.running = fuelAmount(chamber) > 0
    chamber.power = fuelAmount(chamber)
    noteUse(state, 'brennstabsteuerung')
    log(state, `${amount} Uran von ${from.label} nach ${to.label}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'drawWater') {
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    if (!intake || isBroken(intake, state.balance)) return fail(current, 'Die Wasserzufuhr ist defekt.')
    const space = freeWaterSpace(intake, state.balance)
    const put = Math.min(state.balance.intakeDraw, space)
    if (put <= 0) return fail(current, 'An der Wasserzufuhr ist kein Platz mehr.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    let drawn = drawRiver(state, put)
    if (fluidTotal(drawn) <= 0) return fail(current, 'Der Fluss hat kein Wasser mehr.')
    if (state.mechanics.contamination) {
      drawn = { clean: 0, dirty: drawn.clean + drawn.dirty, hot: 0, hotDirty: drawn.hot + drawn.hotDirty }
    }
    const split = splitCompatible(readWater(intake), drawn)
    if (fluidTotal(split.kept) <= 0) {
      return fail(current, 'Radioaktives Wasser und natürliches Wasser bleiben getrennt.')
    }
    pourRiver(state, split.returned)
    putWater(intake, split.kept)
    if (fluidRadio(split.kept) > 0) markRadioactive(state, intake)
    noteUse(state, 'wasserzufuhr')
    log(state, `${fluidTotal(split.kept)} Wasserchips kommen aus dem Fluss an die Zufuhr.`, fluidRadio(split.kept) > 0 ? 'warn' : 'info')
    return succeed(state)
  }

  if (action.type === 'moveSteam') {
    const problem = moveSteam(state, action.fromId, action.toId, action.amount)
    if (problem) return fail(current, problem)
    return succeed(state)
  }

  if (action.type === 'moveWater') {
    const from = tileById(state, action.fromId)
    const to = tileById(state, action.toId)
    if (!from || !to) return fail(current, 'Quelle oder Ziel fehlt.')
    const allowed: ComponentKind[] = ['wasserzufuhr', 'kuehlwasserbecken', 'dampferzeuger', 'kondensator', 'rueckhaltebecken', 'waermetauscher', 'brennkammer']
    if (!allowed.includes(from.kind) || !allowed.includes(to.kind)) {
      return fail(current, 'Wasser kann nur zwischen den Wasserspeichern bewegt werden.')
    }
    if (from.id === to.id) return fail(current, 'Quelle und Ziel sind gleich.')
    const circuit = circuitProblem(state, from, to)
    if (circuit) return fail(current, circuit)
    const amount = Math.floor(action.amount)
    if (amount <= 0) return fail(current, 'Die Menge muss mindestens 1 sein.')
    if (waterAmount(from) < amount) return fail(current, 'Dort liegt nicht genug Wasser.')
    if (freeWaterSpace(to, state.balance) < amount) return fail(current, 'Am Ziel ist nicht genug Platz.')
    if (waterAmount(to) > 0 && fluidRadio(readWater(from)) > 0 !== fluidRadio(readWater(to)) > 0) {
      return fail(current, 'Radioaktives Wasser und natürliches Wasser bleiben getrennt.')
    }
    const pump = pumpAllowance(state)
    if (amount > pump.max) return fail(current, `Mit dieser Förderung sind höchstens ${pump.max} Wasser möglich.`)
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    let moved = takeWater(from, amount)
    if (action.viaFilter && state.mechanics.contamination) {
      const filter = tilesOf(state, 'wasserfilter').find((tile) => !isBroken(tile, state.balance))
      if (!filter) return fail(current, 'Kein betriebsbereiter Wasserfilter.')
      const room = Math.max(0, usableCapacity(filter, state.balance) - filter.filterLoad)
      const result = cleanBlack(moved, room)
      if (result.cleaned <= 0) return fail(current, 'Der Filter kann nichts mehr aufnehmen.')
      moved = result.fluid
      filter.filterLoad += result.cleaned
      noteUse(state, 'wasserfilter')
      log(state, `Der Filter hält ${result.cleaned} Verunreinigung zurück. Radioaktivität bleibt.`, 'info')
    }
    putWater(to, moved)
    if (fluidRadio(moved) > 0) markRadioactive(state, to)
    if (pump.pump) {
      pump.pump.usedThisRound += amount
      noteUse(state, 'wasserpumpe')
    }
    log(state, `${amount} Wasser von ${from.label} nach ${to.label}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'cool') {
    const tower = tilesOf(state, 'kuehlturm').find((tile) => !isBroken(tile, state.balance))
    if (!tower) return fail(current, 'Kein betriebsbereiter Kühlturm.')
    const chamber = tileById(state, action.chamberId)
    if (!chamber || chamber.kind !== 'brennkammer') return fail(current, 'Wärme kann nur von einer Brennkammer genommen werden.')
    const amount = Math.min(action.amount, usableCapacity(tower, state.balance), chamber.heat)
    if (amount <= 0) return fail(current, 'Dort ist keine Wärme zum Kühlen.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    chamber.heat -= amount
    noteUse(state, 'kuehlturm')
    log(state, `Der Kühlturm entfernt ${amount} Wärme aus ${chamber.label}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'brake') {
    const brake = tilesOf(state, 'turbinenbremse').find((tile) => !isBroken(tile, state.balance))
    if (!brake) return fail(current, 'Keine betriebsbereite Turbinenbremse.')
    if (state.gridConnected) return fail(current, 'Am Netz hält das Netz die Drehzahl. Die Bremse ist wirkungslos.')
    const amount = Math.min(Math.max(1, action.amount), usableCapacity(brake, state.balance), state.rpm)
    if (amount <= 0) return fail(current, 'Die Turbine steht schon.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    state.rpm -= amount
    noteUse(state, 'turbinenbremse')
    log(state, `Die Turbinenbremse senkt die Drehzahl auf ${state.rpm}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'correctPhase') {
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    state.generatorPhase = mod(state.generatorPhase + action.delta, state.balance.phaseCount)
    log(state, `Generatorphase jetzt ${state.generatorPhase}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'closeGrid') {
    if (state.gridConnected) return fail(current, 'Das Netz ist schon verbunden.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    const ready = syncReady(state)
    if (!ready.ok) {
      const generator = tilesOf(state, 'generator')[0]
      if (generator) addWear(state, generator, state.balance.syncFailWear, 'fehlgeschlagene Synchronisation')
      fine(state, state.balance.syncFailFine, 'Fehlgeschlagene Synchronisation')
      state.stats.incidents += 1
      log(state, `Synchronisation gescheitert: ${ready.reason}`, 'bad')
      state.stats.eventChain.push(`Runde ${state.round}: Synchronisation gescheitert.`)
      return succeed(state)
    }
    state.gridConnected = true
    state.generatorPhase = state.gridPhase
    state.expertAlign = false
    if (state.mechanics.demand && !state.everSynced) {
      state.demandActive = true
      log(state, 'Erste Netzsynchronisation. Der Bedarfsmesser ist jetzt aktiv.', 'good')
    }
    state.everSynced = true
    noteUse(state, 'generator')
    log(state, 'Netzschalter geschlossen. Der Generator speist ein.', 'good')
    return succeed(state)
  }

  if (action.type === 'openGrid') {
    if (!state.gridConnected) return fail(current, 'Das Netz ist schon getrennt.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    state.gridConnected = false
    log(state, 'Generator vom Netz getrennt.', 'warn')
    return succeed(state)
  }

  if (action.type === 'repair') {
    const shop = tilesOf(state, 'werkstatt').find((tile) => !isBroken(tile, state.balance))
    if (!shop) return fail(current, 'Keine betriebsbereite Werkstatt.')
    const tile = tileById(state, action.tileId)
    if (!tile) return fail(current, 'Bauteil nicht gefunden.')
    const wearHere = tile.kind === 'wasserfilter' ? tile.filterLoad : tile.wear
    const amount = Math.min(action.amount, usableCapacity(shop, state.balance), wearHere)
    if (amount <= 0) return fail(current, 'Dort gibt es nichts zu reparieren.')
    if (tilesOf(state, 'abfalllager').length === 0) return fail(current, 'Ohne Abfalllager kann die Werkstatt den Verschleiß nicht ablegen.')
    if (wasteSpace(state) < amount) return fail(current, 'Im Abfalllager ist nicht genug Platz.')
    const shielded = tilesOf(state, 'strahlenschutz').some((item) => !isBroken(item, state.balance))
    const repairCost = state.balance.repairCost + (tile.radioactive && !shielded ? state.balance.radioRepairExtra : 0)
    const cost = spend(state, repairCost)
    if (cost) return fail(current, cost)
    if (!depositWaste(state, amount, true)) return fail(current, 'Abfall konnte nicht eingelagert werden.')
    if (tile.kind === 'wasserfilter') tile.filterLoad -= amount
    else tile.wear -= amount
    active(state).repairs += 1
    state.stats.repairs += 1
    noteUse(state, 'werkstatt')
    log(state, `${tile.label}: ${amount} Verschleiß wandert ins Abfalllager.`, 'good')
    return succeed(state)
  }

  if (action.type === 'cleanFilter') {
    return applyAction(current, { type: 'repair', tileId: action.tileId, amount: 99 })
  }

  if (action.type === 'emergencyStop') {
    const button = tilesOf(state, 'notabschaltung').find((tile) => !isBroken(tile, state.balance))
    if (!button) return fail(current, 'Keine betriebsbereite Notabschaltung.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    for (const chamber of tilesOf(state, 'brennkammer')) {
      const rod = tilesOf(state, 'brennstabsteuerung').find((tile) => tile.linkedChamberId === chamber.id)
      if (rod) {
        rod.fuel += chamber.fuel
        rod.poisonedFuel += chamber.poisonedFuel
      }
      chamber.fuel = 0
      chamber.poisonedFuel = 0
      chamber.running = false
      chamber.power = 0
      addWear(state, chamber, state.balance.emergencyWear, 'Notabschaltung')
    }
    noteUse(state, 'notabschaltung')
    log(state, 'Notabschaltung. Die Uran-Chips liegen wieder auf den Kontrollstäben. Die Wärme bleibt.', 'warn')
    return succeed(state)
  }

  return fail(current, 'Unbekannte Aktion.')
}

export function canEndShift(state: GameState): string | null {
  if (state.phase === 'ended') return 'Die Partie ist beendet.'
  if (state.phase === 'reveal' || state.phase === 'handoff') return 'Die Schicht läuft noch nicht.'
  if (state.roundsThisShift < state.minRoundsThisShift) {
    return `Noch ${state.minRoundsThisShift - state.roundsThisShift} Betriebsrunde(n) bis zur möglichen Übergabe.`
  }
  return null
}

export function explainAction(state: GameState, action: Action): string | null {
  const result = applyAction(state, action)
  return result.ok ? null : result.reason ?? 'Aktion nicht möglich.'
}

export function previewProduction(state: GameState): string[] {
  const lines: string[] = []
  let heat = 0
  for (const chamber of chamberOrder(state)) {
    if (fuelAmount(chamber) <= 0) continue
    const add = fuelAmount(chamber)
    heat += chamber.heat + add
    lines.push(`${chamber.label} würde ${add} Wärme erzeugen.`)
  }
  const generator = tilesOf(state, 'dampferzeuger')[0]
  const water = generator ? waterAmount(generator) : 0
  const steam = Math.min(heat, water)
  const stored = state.tiles.reduce(
    (sum, tile) => sum + (tile.kind === 'dampfsammler' || tile.kind === 'druckbehaelter' ? steamAmount(tile) : 0),
    0,
  )
  lines.push(`Erwarteter Dampf: ${steam}. Wärme ohne Wasser bliebe in den Kammern.`)
  if (stored > 0) lines.push(`Bereits vorhandener Dampf: ${stored}.`)
  if (!state.gridConnected) {
    lines.push(`Ohne Netz ändert Dampf die Drehzahl, danach sinkt sie um ${state.balance.friction}.`)
  } else {
    lines.push(`Am Netz bringt jeder regulär verarbeitete Dampf ${state.balance.incomePerSteam} Rubel.`)
  }
  if (state.mechanics.demand) {
    const feed = expectedFeed(state)
    const demand = state.demandActive ? effectiveDemand(state) : 0
    lines.push(
      state.demandActive
        ? `Erwartete Einspeisung ${feed}, Bedarf ${demand}, Prognose ${predictedVoltage(state, feed)}.`
        : 'Der Bedarfsmesser ist bis zur ersten Synchronisation aus.',
    )
  }
  return lines
}

export function expectedFeed(state: GameState, plannedTurbine?: number): number {
  let useful = 0
  if (state.gridConnected) {
    const turbine = tilesOf(state, 'turbine')[0]
    const econ = turbine && !isBroken(turbine, state.balance) ? usableCapacity(turbine, state.balance) : 0
    let steam = 0
    if (plannedTurbine !== undefined) {
      steam = plannedTurbine
    } else if (state.roundFeed > 0) {
      steam = state.roundFeed
    } else {
      let heat = 0
      for (const chamber of chamberOrder(state)) {
        if (fuelAmount(chamber) <= 0) continue
        heat += chamber.heat + fuelAmount(chamber)
      }
      const generator = tilesOf(state, 'dampferzeuger')[0]
      const exchanger = tilesOf(state, 'waermetauscher').find((tile) => !isBroken(tile, state.balance))
      if (state.mechanics.radiation && exchanger) {
        const primary = waterAmount(exchanger) + chamberOrder(state).reduce((sum, chamber) => sum + waterAmount(chamber), 0)
        steam = Math.min(heat, generator ? waterAmount(generator) : 0, primary, usableCapacity(exchanger, state.balance))
      } else {
        const chamberWater = chamberOrder(state).reduce((sum, chamber) => sum + waterAmount(chamber), 0)
        steam = Math.min(heat, chamberWater)
      }
    }
    useful = Math.min(steam, econ)
  }
  const exported = Math.min(state.exportSale, useful)
  return Math.max(0, useful - exported) + state.feedBonus
}

export { cloneBalance, storageCapacity }
