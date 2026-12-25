import { ALL_CARDS, CARD_INFO, isCoreKind } from './cards-meta'
import { cloneBalance } from './config'
import {
  assignRods,
  chamberHasRods,
  cloneState,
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
  DistributionPlan,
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

function takeWater(tile: Tile, amount: number): { clean: number; dirty: number } {
  const dirty = Math.min(tile.dirty, amount)
  tile.dirty -= dirty
  const clean = Math.min(tile.water, amount - dirty)
  tile.water -= clean
  return { clean, dirty }
}

function putWater(tile: Tile, clean: number, dirty: number): void {
  tile.water += clean
  tile.dirty += dirty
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

function needsDistribution(state: GameState): boolean {
  const kinds: ComponentKind[] = [
    'bypassventil',
    'sicherheitsventil',
    'deaerator',
    'druckbehaelter',
    'turbinenventil',
  ]
  return state.tiles.some((tile) => kinds.includes(tile.kind) && !isBroken(tile, state.balance))
}

function collector(state: GameState): Tile | undefined {
  return tilesOf(state, 'dampfsammler')[0]
}

function steamPool(state: GameState): { clean: number; dirty: number } {
  const col = collector(state)
  let clean = col?.steam ?? 0
  let dirty = col?.dirtySteam ?? 0
  for (const vessel of tilesOf(state, 'druckbehaelter')) {
    clean += vessel.steam
    dirty += vessel.dirtySteam
  }
  return { clean, dirty }
}

export function defaultDistribution(state: GameState): DistributionPlan {
  const pool = steamPool(state)
  const total = pool.clean + pool.dirty
  const bypassCap = tilesOf(state, 'bypassventil')
    .filter((tile) => !isBroken(tile, state.balance))
    .reduce((sum, tile) => sum + usableCapacity(tile, state.balance), 0)
  const econ = tilesOf(state, 'turbine').reduce(
    (sum, tile) => sum + (isBroken(tile, state.balance) ? 0 : usableCapacity(tile, state.balance)),
    0,
  )
  const vesselSpace = tilesOf(state, 'druckbehaelter')
    .filter((tile) => !isBroken(tile, state.balance))
    .reduce((sum, tile) => sum + Math.max(0, usableCapacity(tile, state.balance) - steamAmount(tile)), 0)
  let bypass = 0
  let store = 0
  let turbine = total
  if (!state.gridConnected && state.rpm < state.balance.syncRpm) {
    turbine = Math.min(total, Math.max(0, state.balance.syncRpm - state.rpm + state.balance.friction))
    const rest = total - turbine
    store = Math.min(rest, vesselSpace)
    bypass = Math.min(rest - store, bypassCap)
    turbine += rest - store - bypass
  } else if (state.gridConnected) {
    turbine = Math.min(total, Math.max(econ, 0))
    const rest = total - turbine
    store = Math.min(rest, vesselSpace)
    bypass = Math.min(rest - store, bypassCap)
    turbine += rest - store - bypass
  }
  const dirtyWater = state.tiles.reduce((sum, tile) => sum + tile.dirty, 0)
  const deaeratorReady = tilesOf(state, 'deaerator').some((tile) => !isBroken(tile, state.balance))
  const deaerator = deaeratorReady && dirtyWater > 0 && turbine > 0 && state.gridConnected ? 0 : 0
  return {
    release: tilesOf(state, 'druckbehaelter').reduce((sum, tile) => sum + steamAmount(tile), 0),
    bypass,
    vent: 0,
    deaerator,
    store,
    turbine,
    deaeratorTargetId: state.tiles.find((tile) => tile.dirty > 0)?.id ?? null,
  }
}

function clearCollectorAndVessels(state: GameState): void {
  const col = collector(state)
  if (col) {
    col.steam = 0
    col.dirtySteam = 0
  }
  for (const vessel of tilesOf(state, 'druckbehaelter')) {
    vessel.steam = 0
    vessel.dirtySteam = 0
  }
}

function takeSteam(clean: number, dirty: number, amount: number): { clean: number; dirty: number; leftClean: number; leftDirty: number } {
  const useDirty = Math.min(dirty, amount)
  const useClean = Math.min(clean, amount - useDirty)
  return {
    clean: useClean,
    dirty: useDirty,
    leftClean: clean - useClean,
    leftDirty: dirty - useDirty,
  }
}

function condense(state: GameState, clean: number, dirty: number): void {
  let leftClean = clean
  let leftDirty = dirty
  const condensers = tilesOf(state, 'kondensator').filter((tile) => !isBroken(tile, state.balance))
  if (condensers.length === 0) {
    if (clean + dirty > 0) log(state, `${clean + dirty} Dampf gehen ohne Kondensator verloren.`, 'warn')
    return
  }
  for (const condenser of condensers) {
    const cap = Math.max(0, usableCapacity(condenser, state.balance) - condenser.usedThisRound)
    const room = freeWaterSpace(condenser, state.balance)
    const can = Math.min(cap, room, leftClean + leftDirty)
    const taken = takeSteam(leftClean, leftDirty, can)
    condenser.water += taken.clean
    condenser.dirty += taken.dirty
    condenser.usedThisRound += can
    leftClean = taken.leftClean
    leftDirty = taken.leftDirty
    if (taken.dirty > 0) contaminationRisk(state, condenser, 'verunreinigter Dampf')
    if (can > 0) {
      noteUse(state, 'kondensator')
      log(state, `${condenser.label} gewinnt ${can} Wasser zurück.`, 'info')
    }
  }
  if (leftClean + leftDirty > 0) {
    log(state, `${leftClean + leftDirty} Dampf kann der Kondensator nicht mehr aufnehmen und geht verloren.`, 'warn')
  }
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
    if (!chamber.running || chamber.power <= 0) continue
    if (isBroken(chamber, state.balance)) {
      log(state, `${chamber.label} ist defekt und erzeugt keine Wärme.`, 'warn')
      continue
    }
    if (state.mechanics.fuel) {
      const need = state.balance.fuelPerActiveRound
      if (fuelAmount(chamber) < need) {
        chamber.running = false
        chamber.power = 0
        log(state, `${chamber.label} hat keinen Brennstoff mehr und geht aus.`, 'warn')
        continue
      }
      const poisoned = Math.min(chamber.poisonedFuel, need)
      chamber.poisonedFuel -= poisoned
      chamber.fuel -= need - poisoned
      if (poisoned > 0) contaminationRisk(state, chamber, 'vergifteter Brennstoff')
    }
    const heat = Math.round((state.balance.heatAtFull * chamber.power) / 3)
    chamber.heat += heat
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
  let waterLeft = Math.min(waterAmount(generator), usableCapacity(generator, state.balance))
  for (const chamber of chamberOrder(state)) {
    if (waterLeft <= 0) break
    const use = Math.min(waterLeft, chamber.heat)
    if (use <= 0) continue
    const taken = takeWater(generator, use)
    chamber.heat -= use
    col.steam += taken.clean
    col.dirtySteam += taken.dirty
    waterLeft -= use
    noteUse(state, 'dampferzeuger')
    log(
      state,
      `Der Dampferzeuger kühlt ${chamber.label} um ${use}. ${chamber.heat} Wärme verbleiben dort.`,
      'info',
    )
    if (taken.dirty > 0) contaminationRisk(state, generator, 'verunreinigtes Speisewasser')
  }
  const made = steamAmount(col)
  log(state, `Der Dampfsammler nimmt ${made} Dampf auf.`, 'info')
}

function applyDistribution(state: GameState, plan: DistributionPlan): string | null {
  const pool = steamPool(state)
  const total = pool.clean + pool.dirty
  const bypassCap = tilesOf(state, 'bypassventil')
    .filter((tile) => !isBroken(tile, state.balance))
    .reduce((sum, tile) => sum + usableCapacity(tile, state.balance), 0)
  const ventCap = tilesOf(state, 'sicherheitsventil')
    .filter((tile) => !isBroken(tile, state.balance))
    .reduce((sum, tile) => sum + usableCapacity(tile, state.balance), 0)
  const vesselCap = tilesOf(state, 'druckbehaelter')
    .filter((tile) => !isBroken(tile, state.balance))
    .reduce((sum, tile) => sum + usableCapacity(tile, state.balance), 0)
  const hasValve = tilesOf(state, 'turbinenventil').some((tile) => !isBroken(tile, state.balance))
  const deaerator = tilesOf(state, 'deaerator').find((tile) => !isBroken(tile, state.balance))

  const bypass = Math.max(0, Math.floor(plan.bypass))
  const vent = Math.max(0, Math.floor(plan.vent))
  const deaeratorUse = Math.max(0, Math.floor(plan.deaerator))
  const store = Math.max(0, Math.floor(plan.store))
  let turbine = Math.max(0, Math.floor(plan.turbine))

  if (bypass > bypassCap) return 'Das Bypassventil schafft diese Menge nicht.'
  if (vent > ventCap) return 'Das Sicherheitsventil schafft diese Menge nicht.'
  if (store > vesselCap) return 'Die Druckbehälter haben nicht genug Platz.'
  if (deaeratorUse > 0 && !deaerator) return 'Kein betriebsbereiter Deaerator vorhanden.'
  if (deaeratorUse > (deaerator ? usableCapacity(deaerator, state.balance) : 0)) {
    return 'Der Deaerator schafft diese Menge nicht.'
  }
  if (deaeratorUse > 0 && wasteSpace(state) < 1 && tilesOf(state, 'abfalllager').length > 0) {
    return 'Für den Deaerator fehlt Platz im Abfalllager.'
  }

  const assigned = bypass + vent + deaeratorUse + store + turbine
  if (!hasValve) {
    turbine = total - bypass - vent - deaeratorUse - store
    if (turbine < 0) return 'Es ist mehr Dampf umgeleitet als vorhanden.'
  } else if (assigned !== total) {
    return `Die Verteilung muss genau ${total} Dampf zuweisen. Aktuell ${assigned}.`
  }
  if (hasValve && store < total - bypass - vent - deaeratorUse - turbine) {
    return 'Zurückgehaltener Dampf braucht Platz im Druckbehälter.'
  }

  let clean = pool.clean
  let dirty = pool.dirty
  clearCollectorAndVessels(state)

  const take = (amount: number) => {
    const part = takeSteam(clean, dirty, amount)
    clean = part.leftClean
    dirty = part.leftDirty
    return part
  }

  if (deaeratorUse > 0 && deaerator) {
    const part = take(Math.min(deaeratorUse, state.balance.deaeratorSteam))
    const target = plan.deaeratorTargetId ? tileById(state, plan.deaeratorTargetId) : undefined
    const spot = target && target.dirty > 0 ? target : state.tiles.find((tile) => tile.dirty > 0)
    const cleaned = spot ? Math.min(spot.dirty, usableCapacity(deaerator, state.balance)) : 0
    if (spot && cleaned > 0) {
      if (!depositWaste(state, cleaned, false)) return 'Abfall kann nicht eingelagert werden.'
      spot.dirty -= cleaned
      spot.water += cleaned
    }
    const recoveredDirty = part.dirty
    const recoveredClean = part.clean
    const home = spot ?? tilesOf(state, 'wasserzufuhr')[0]
    if (home) putWater(home, recoveredClean, recoveredDirty)
    noteUse(state, 'deaerator')
    log(state, `Der Deaerator reinigt ${cleaned} Wasser und verbraucht Dampf.`, 'info')
  }

  if (vent > 0) {
    take(vent)
    noteUse(state, 'sicherheitsventil')
    log(state, `Das Sicherheitsventil lässt ${vent} Dampf ab. Das Wasser ist verloren.`, 'warn')
  }

  if (bypass > 0) {
    const part = take(bypass)
    noteUse(state, 'bypassventil')
    log(state, `Das Bypassventil leitet ${bypass} Dampf um.`, 'info')
    condense(state, part.clean, part.dirty)
  }

  if (store > 0) {
    const part = take(store)
    let leftClean = part.clean
    let leftDirty = part.dirty
    for (const vessel of tilesOf(state, 'druckbehaelter')) {
      if (isBroken(vessel, state.balance)) continue
      const room = usableCapacity(vessel, state.balance)
      const put = Math.min(room, leftClean + leftDirty)
      const chunk = takeSteam(leftClean, leftDirty, put)
      vessel.steam += chunk.clean
      vessel.dirtySteam += chunk.dirty
      leftClean = chunk.leftClean
      leftDirty = chunk.leftDirty
    }
    noteUse(state, 'druckbehaelter')
    log(state, `${store} Dampf bleiben im Druckbehälter.`, 'info')
  }

  const delivered = clean + dirty
  if (hasValve) turbine = Math.min(turbine, delivered)
  else turbine = delivered
  const sent = take(turbine)
  runTurbine(state, sent.clean, sent.dirty)
  if (clean + dirty > 0) return 'Es bleibt unverteilter Dampf übrig.'
  state.lastDistribution = { ...plan, turbine, vent, bypass, store, deaerator: deaeratorUse }
  return null
}

function runTurbine(state: GameState, clean: number, dirty: number): void {
  const steam = clean + dirty
  const turbine = tilesOf(state, 'turbine')[0]
  log(state, `Die Turbine erhält ${steam} Dampf.`, 'info')
  if (!turbine || isBroken(turbine, state.balance)) {
    log(state, 'Die Turbine ist defekt. Der Dampf geht ungenutzt weiter.', 'bad')
    condense(state, clean, dirty)
    return
  }
  noteUse(state, 'turbine')
  if (dirty > 0) contaminationRisk(state, turbine, 'verunreinigter Dampf')

  if (!state.gridConnected) {
    state.rpm += steam
    log(state, `Die Drehzahl steigt auf ${state.rpm}.`, 'info')
    state.rpm = Math.max(0, state.rpm - state.balance.friction)
    log(state, `Die Reibung senkt die Drehzahl auf ${state.rpm}.`, 'info')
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
    condense(state, clean, dirty)
    return
  }

  state.rpm = state.balance.syncRpm
  const econ = usableCapacity(turbine, state.balance)
  const useful = Math.min(steam, econ)
  const extra = Math.max(0, steam - econ)
  const player = active(state)
  const gained = useful * state.balance.incomePerSteam * state.incomeMultiplier
  player.money += gained
  player.income += gained
  player.energyProduced += useful
  player.energyLifetime += useful
  noteUse(state, 'generator')
  noteUse(state, 'netzanschluss')
  log(state, `${useful} Dampf erzeugen ${useful} Energie und ${gained} Rubel.`, 'good')
  if (extra > 0 && state.mechanics.localDamage) {
    state.stats.incidents += 1
    addWear(state, turbine, state.balance.overloadWear, 'überlastete Turbine')
    log(state, `${extra} Dampf überlasten die Turbine.`, 'bad')
    state.stats.eventChain.push(`Runde ${state.round}: Turbine überlastet.`)
  }
  grantContacts(state, state.activePlayer)
  condense(state, clean, dirty)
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
      const dropDirty = Math.min(vessel.dirtySteam, lost)
      vessel.dirtySteam -= dropDirty
      vessel.steam -= lost - dropDirty
      state.stats.incidents += 1
      addWear(state, vessel, state.balance.pressureWear, 'überfüllter Druckbehälter')
      fine(state, state.balance.pressureFine, 'Druckentlastung')
      log(state, `${vessel.label} entlastet ${lost} Dampf. Das Wasser geht verloren.`, 'bad')
    }
  }
}

function finishRound(state: GameState): void {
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
  produce(state)
  if (meltdownIfNeeded(state, 'Nach der Produktion überschritt die Wärme die Kapazität.')) return succeed(state)
  if (needsDistribution(state)) {
    state.phase = 'distribution'
    log(state, 'Dampfverteilung: Umleitungen und Turbinenmenge festlegen.', 'info')
    return succeed(state)
  }
  const pool = steamPool(state)
  const plan: DistributionPlan = {
    release: 0,
    bypass: 0,
    vent: 0,
    deaerator: 0,
    store: 0,
    turbine: pool.clean + pool.dirty,
    deaeratorTargetId: null,
  }
  const problem = applyDistribution(state, plan)
  if (problem) return fail(original, problem)
  finishRound(state)
  return succeed(state)
}

export function refreshWarnings(state: GameState): void {
  const warnings: string[] = []
  for (const chamber of tilesOf(state, 'brennkammer')) {
    const cap = heatCapacity(chamber, state)
    if (chamber.heat >= cap && cap > 0) warnings.push(`${chamber.label}: Wärme an der Grenze (${chamber.heat}/${cap}).`)
    else if (chamber.heat >= cap - 1 && chamber.running) warnings.push(`${chamber.label}: Wärme ${chamber.heat} von ${cap}.`)
    if (chamber.running && state.mechanics.fuel && fuelAmount(chamber) <= 1) {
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
  }
  return null
}

function isCore(kind: ComponentKind): boolean {
  return isCoreKind(kind)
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
  if (state.phase === 'distribution') return 'Zuerst die Dampfverteilung abschließen.'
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
    if (tile.kind === 'brennkammer') tile.fuel = state.balance.chamberFuelCapacity
    if (tile.kind === 'kuehlwasserbecken') tile.water = state.balance.pondCapacity
    state.tiles.push(tile)
    assignRods(state.tiles)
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
    const phaseAfter = produced.state.phase
    if (phaseAfter === 'distribution') {
      Object.assign(state, produced.state)
      const problem = applyDistribution(state, defaultDistribution(state))
      if (problem) return problem
      finishRound(state)
    }
  }
  log(state, 'Entwicklereingriff ausgeführt.', 'info')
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
    if (state.phase !== 'distribution') return fail(current, 'Gerade wird kein Dampf verteilt.')
    const snapshot = cloneState(current)
    const problem = applyDistribution(state, action.plan)
    if (problem) return fail(snapshot, problem)
    finishRound(state)
    return succeed(state)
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

  if (action.type === 'startChamber') {
    const tile = tileById(state, action.tileId)
    if (!tile || tile.kind !== 'brennkammer') return fail(current, 'Das ist keine Brennkammer.')
    if (isBroken(tile, state.balance)) return fail(current, `${tile.label} ist defekt.`)
    if (tile.running) return fail(current, `${tile.label} läuft schon.`)
    if (state.mechanics.fuel && fuelAmount(tile) <= 0) return fail(current, 'Kein Brennstoff in der Kammer.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    tile.running = true
    tile.power = chamberHasRods(state, tile.id) ? 1 : 3
    noteUse(state, 'brennkammer')
    log(state, `${tile.label} startet auf Stufe ${tile.power}.`, 'info')
    return succeed(state)
  }

  if (action.type === 'adjustRods') {
    const rod = tileById(state, action.tileId)
    if (!rod || rod.kind !== 'brennstabsteuerung') return fail(current, 'Das ist keine Brennstabsteuerung.')
    if (isBroken(rod, state.balance)) return fail(current, 'Die Brennstabsteuerung ist defekt.')
    const chamber = rod.linkedChamberId ? tileById(state, rod.linkedChamberId) : undefined
    if (!chamber) return fail(current, 'Diese Steuerung ist keiner Brennkammer zugeordnet.')
    const next = chamber.power + action.delta
    if (next < 0 || next > 3) return fail(current, 'Die Leistungsstufe liegt schon am Anschlag.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    chamber.power = next
    chamber.running = next > 0
    noteUse(state, 'brennstabsteuerung')
    log(state, `${chamber.label} steht jetzt auf Stufe ${next}.`, 'info')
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
    if (state.mechanics.contamination) intake.dirty += put
    else intake.water += put
    noteUse(state, 'wasserzufuhr')
    log(state, `${put} Wasserchips kommen an die Zufuhr.`, 'info')
    return succeed(state)
  }

  if (action.type === 'moveWater') {
    const from = tileById(state, action.fromId)
    const to = tileById(state, action.toId)
    if (!from || !to) return fail(current, 'Quelle oder Ziel fehlt.')
    const allowed: ComponentKind[] = ['wasserzufuhr', 'kuehlwasserbecken', 'dampferzeuger', 'kondensator']
    if (!allowed.includes(from.kind) || !allowed.includes(to.kind)) {
      return fail(current, 'Wasser kann nur zwischen den Wasserspeichern bewegt werden.')
    }
    if (from.id === to.id) return fail(current, 'Quelle und Ziel sind gleich.')
    const amount = Math.floor(action.amount)
    if (amount <= 0) return fail(current, 'Die Menge muss mindestens 1 sein.')
    if (waterAmount(from) < amount) return fail(current, 'Dort liegt nicht genug Wasser.')
    if (freeWaterSpace(to, state.balance) < amount) return fail(current, 'Am Ziel ist nicht genug Platz.')
    const pump = pumpAllowance(state)
    if (amount > pump.max) return fail(current, `Mit dieser Förderung sind höchstens ${pump.max} Wasser möglich.`)
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    const moved = takeWater(from, amount)
    let clean = moved.clean
    let dirty = moved.dirty
    if (action.viaFilter && state.mechanics.contamination) {
      const filter = tilesOf(state, 'wasserfilter').find((tile) => !isBroken(tile, state.balance))
      if (!filter) return fail(current, 'Kein betriebsbereiter Wasserfilter.')
      const room = Math.max(0, usableCapacity(filter, state.balance) - filter.filterLoad)
      const cleaned = Math.min(dirty, room)
      if (cleaned <= 0) return fail(current, 'Der Filter kann nichts mehr aufnehmen.')
      dirty -= cleaned
      clean += cleaned
      filter.filterLoad += cleaned
      noteUse(state, 'wasserfilter')
      log(state, `Der Filter hält ${cleaned} Verunreinigung zurück.`, 'info')
    }
    putWater(to, clean, dirty)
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

  if (action.type === 'reloadFuel') {
    const chamber = tileById(state, action.chamberId)
    if (!chamber || chamber.kind !== 'brennkammer') return fail(current, 'Das ist keine Brennkammer.')
    const room = state.balance.chamberFuelCapacity - fuelAmount(chamber)
    const amount = Math.min(Math.max(1, action.amount), room)
    if (amount <= 0) return fail(current, 'Die Brennkammer ist schon voll.')
    const cost = spend(state, 1)
    if (cost) return fail(current, cost)
    chamber.fuel += amount
    log(state, `${chamber.label} erhält ${amount} Brennstoff.`, 'info')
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
    const cost = spend(state, state.balance.repairCost)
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
      chamber.running = false
      chamber.power = 0
      addWear(state, chamber, state.balance.emergencyWear, 'Notabschaltung')
    }
    noteUse(state, 'notabschaltung')
    log(state, 'Notabschaltung. Alle Brennkammern sind aus. Die Wärme bleibt.', 'warn')
    return succeed(state)
  }

  return fail(current, 'Unbekannte Aktion.')
}

export function canEndShift(state: GameState): string | null {
  if (state.phase === 'ended') return 'Die Partie ist beendet.'
  if (state.phase === 'distribution') return 'Zuerst die Dampfverteilung abschließen.'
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
    if (!chamber.running || chamber.power <= 0) continue
    const add = Math.round((state.balance.heatAtFull * chamber.power) / 3)
    heat += chamber.heat + add
    lines.push(`${chamber.label} würde ${add} Wärme erzeugen.`)
  }
  const generator = tilesOf(state, 'dampferzeuger')[0]
  const water = generator ? waterAmount(generator) : 0
  const steam = Math.min(heat, water)
  lines.push(`Erwarteter Dampf: ${steam}. Wärme ohne Wasser bliebe in den Kammern.`)
  if (!state.gridConnected) {
    lines.push(`Ohne Netz ändert Dampf die Drehzahl, danach sinkt sie um ${state.balance.friction}.`)
  } else {
    lines.push(`Am Netz bringt jeder regulär verarbeitete Dampf ${state.balance.incomePerSteam} Rubel.`)
  }
  return lines
}

export { cloneBalance, storageCapacity }
