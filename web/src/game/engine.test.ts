import { describe, expect, it } from 'vitest'
import { applyAction } from './engine'
import { migrateState } from './migrate'
import { createGame } from './setup'
import { steamAmount, tilesOf, waterAmount } from './plant'
import type { GameState } from './types'

function muster(seed = 'test-seed'): GameState {
  return createGame({
    seed,
    scenarioId: 'muster',
    playerNames: ['Anna', 'Boris'],
    solo: false,
    mechanics: { cards: false },
  })
}

function must(result: ReturnType<typeof applyAction>): GameState {
  expect(result.ok, result.reason).toBe(true)
  return result.state
}

describe('Aufbau', () => {
  it('startet die kleine Anlage nur mit den sieben Grundbauteilen', () => {
    const state = createGame({
      seed: 'klein',
      scenarioId: 'klein',
      playerNames: ['A'],
      solo: true,
    })
    expect(state.tiles).toHaveLength(7)
    expect(state.phase).toBe('control')
    expect(new Set(state.tiles.map((tile) => tile.kind)).size).toBe(7)
  })

  it('legt die feste Grundausstattung und bei Zufall zwölf Zusatzmodule', () => {
    const state = createGame({
      seed: 'abc',
      scenarioId: 'zufall',
      playerNames: ['A', 'B'],
      solo: false,
    })
    expect(tilesOf(state, 'brennkammer').length).toBeGreaterThanOrEqual(1)
    expect(tilesOf(state, 'turbine')).toHaveLength(1)
    expect(state.tiles.length).toBe(7 + state.balance.randomHexCount)
    expect(state.phase).toBe('reveal')
  })

  it('erzeugt mit demselben Seed dieselbe Anlage', () => {
    const a = createGame({ seed: 'gleich', scenarioId: 'zufall', playerNames: ['A'], solo: true })
    const b = createGame({ seed: 'gleich', scenarioId: 'zufall', playerNames: ['A'], solo: true })
    expect(a.tiles.map((tile) => `${tile.kind}:${tile.q},${tile.r}`)).toEqual(
      b.tiles.map((tile) => `${tile.kind}:${tile.q},${tile.r}`),
    )
  })

  it('gleicht ungünstige Zufallsanlagen nicht aus', () => {
    const state = createGame({
      seed: 'knapp',
      scenarioId: 'plan',
      playerNames: ['A'],
      solo: true,
    })
    expect(tilesOf(state, 'brennkammer')).toHaveLength(3)
    expect(tilesOf(state, 'brennstabsteuerung')).toHaveLength(0)
  })
})

describe('Betrieb', () => {
  it('startet eine Brennkammer ohne Steuerung auf Volllast', () => {
    let state = createGame({
      seed: 'plan',
      scenarioId: 'plan',
      playerNames: ['A'],
      solo: true,
      mechanics: { cards: false, fuel: false },
    })
    const chamber = tilesOf(state, 'brennkammer')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    expect(state.tiles.find((tile) => tile.id === chamber.id)?.power).toBe(3)
  })

  it('paart Wasser und Wärme zu Dampf und zahlt am Netz', () => {
    let state = muster()
    const chamber = tilesOf(state, 'brennkammer')[0]
    const generator = tilesOf(state, 'dampferzeuger')[0]
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    state = must(
      applyAction(state, {
        type: 'moveWater',
        fromId: intake.id,
        toId: generator.id,
        amount: 2,
        viaFilter: false,
      }),
    )
    state.gridConnected = true
    state.rpm = 6
    const money = state.players[0].money
    state = must(applyAction(state, { type: 'beginRound' }))
    expect(state.phase).toBe('shift')
    const collector = state.tiles.find((tile) => tile.kind === 'dampfsammler')
    const steam = collector ? steamAmount(collector) : 0
    expect(steam).toBeGreaterThan(0)
    expect(state.players[0].money).toBe(money)
    state = must(applyAction(state, { type: 'continueShift' }))
    const turbine = tilesOf(state, 'turbine')[0]
    state = must(applyAction(state, { type: 'moveSteam', fromId: collector!.id, toId: turbine.id, amount: steam }))
    expect(state.players[0].money).toBeGreaterThan(money)
    expect(state.phase).toBe('control')
  })

  it('löst Kernschmelze aus, wenn Wärme die Kapazität übersteigt', () => {
    let state = muster('schmelze')
    const chamber = tilesOf(state, 'brennkammer')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    const live = state.tiles.find((tile) => tile.id === chamber.id)
    if (live) live.heat = 6
    state = must(applyAction(state, { type: 'beginRound' }))
    expect(state.phase).toBe('ended')
    expect(state.stats.meltdownCause).toBeTruthy()
    expect(state.players[0].money).toBe(state.balance.startMoney - state.balance.meltdownPenalty)
  })

  it('verhindert keine legale, aber gefährliche Aktion', () => {
    let state = muster()
    state.rpm = 4
    state.gridPhase = 0
    state.generatorPhase = 3
    const before = state.players[0].money
    state = must(applyAction(state, { type: 'closeGrid' }))
    expect(state.gridConnected).toBe(false)
    expect(state.players[0].money).toBe(before - state.balance.syncFailFine)
  })

  it('lässt keine negativen Wasserbestände zu', () => {
    const state = muster()
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    const generator = tilesOf(state, 'dampferzeuger')[0]
    const result = applyAction(state, {
      type: 'moveWater',
      fromId: intake.id,
      toId: generator.id,
      amount: 99,
      viaFilter: false,
    })
    expect(result.ok).toBe(false)
    expect(waterAmount(intake)).toBe(state.balance.startWater)
  })
})

describe('Zufall und Historie', () => {
  it('liefert nach demselben Aktionspfad denselben Alterungswürfel', () => {
    const run = () => {
      let state = muster('alterung')
      state.mechanics.aging = true
      const chamber = tilesOf(state, 'brennkammer')[0]
      state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
      state = must(applyAction(state, { type: 'beginRound' }))
      return state.tiles.map((tile) => tile.wear)
    }
    expect(run()).toEqual(run())
  })
})

describe('Netz und Fluss', () => {
  it('rechnet Spannung erst nach der ersten Synchronisation ab', () => {
    let state = muster('bedarf')
    expect(state.demandActive).toBe(false)
    state.gridConnected = true
    state.rpm = 6
    state.demandActive = true
    state.everSynced = true
    state.currentDemand = { level: 1, demand: 3, title: 'Test' }
    state.roundFeed = 0
    const chamber = tilesOf(state, 'brennkammer')[0]
    const generator = tilesOf(state, 'dampferzeuger')[0]
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    state = must(applyAction(state, { type: 'moveWater', fromId: intake.id, toId: generator.id, amount: 2, viaFilter: false }))
    state = must(applyAction(state, { type: 'beginRound' }))
    state = deliverSteam(state)
    state = must(applyAction(state, { type: 'beginRound' }))
    expect(state.gridVoltage).toBe(0 + state.stats.feedTotal - 3)
  })

  it('trennt Radioaktivität von schwarzer Verunreinigung und erhält sie beim Verdampfen', () => {
    let state = createGame({
      seed: 'strahl',
      scenarioId: 'muster',
      playerNames: ['A'],
      solo: true,
      mechanics: { cards: false, contamination: false, radiation: true },
    })
    const generator = tilesOf(state, 'dampferzeuger')[0]
    generator.hot = 2
    generator.water = 0
    const chamber = tilesOf(state, 'brennkammer')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    state.tiles.find((tile) => tile.id === generator.id)!.hot = 2
    state = must(applyAction(state, { type: 'beginRound' }))
    const collector = state.tiles.find((tile) => tile.kind === 'dampfsammler')
    expect((collector?.hotSteam ?? 0) + (collector?.hotDirtySteam ?? 0)).toBeGreaterThan(0)
  })

  it('zieht Startwasser aus dem Fluss', () => {
    const state = muster('fluss')
    expect(state.river.clean + state.river.dirty + state.river.hot + state.river.hotDirty).toBe(
      state.balance.riverStart - state.balance.startWater,
    )
  })
})

function runGridRound(state: GameState, water = 2): GameState {
  const chamber = tilesOf(state, 'brennkammer')[0]
  const generator = tilesOf(state, 'dampferzeuger')[0]
  const intake = tilesOf(state, 'wasserzufuhr')[0]
  if (!chamber.running) state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
  if (waterAmount(generator) < water) {
    state = must(applyAction(state, { type: 'moveWater', fromId: intake.id, toId: generator.id, amount: water, viaFilter: false }))
  }
  state = must(applyAction(state, { type: 'beginRound' }))
  state = deliverSteam(state)
  state = must(applyAction(state, { type: 'beginRound' }))
  return state
}

function deliverSteam(state: GameState): GameState {
  if (state.phase === 'shift') state = must(applyAction(state, { type: 'continueShift' }))
  const collector = state.tiles.find((tile) => tile.kind === 'dampfsammler')
  const turbine = tilesOf(state, 'turbine')[0]
  const steam = collector ? steamAmount(collector) : 0
  if (collector && turbine && steam > 0) {
    state = must(applyAction(state, { type: 'moveSteam', fromId: collector.id, toId: turbine.id, amount: steam }))
  }
  return state
}

describe('Wechselwirkungen', () => {
  it('trennt das Netz bei Überversorgung und lässt eine erneute Synchronisation zu', () => {
    let state = muster('bruch')
    state.gridConnected = true
    state.rpm = state.balance.syncRpm
    state.demandActive = true
    state.everSynced = true
    state.gridVoltage = 5
    state.currentDemand = { level: 1, demand: 0, title: 'Stillstand' }
    const money = state.players[0].money
    state = runGridRound(state)
    expect(state.gridConnected).toBe(false)
    expect(state.gridVoltage).toBe(0)
    expect(state.stats.collapses).toBe(1)
    expect(state.players[0].money).toBe(money + state.stats.feedTotal - state.balance.collapseFine)
    expect(tilesOf(state, 'generator')[0].wear).toBeGreaterThan(0)
    state = must(applyAction(state, { type: 'continueShift' }))
    state.rpm = state.balance.syncRpm
    state.generatorPhase = state.gridPhase
    state = must(applyAction(state, { type: 'closeGrid' }))
    expect(state.gridConnected).toBe(true)
    expect(state.demandActive).toBe(true)
  })

  it('gibt eine kritische Netzspannung an die nächste Schicht weiter', () => {
    let state = muster('uebergabe')
    state.phase = 'shift'
    state.roundsThisShift = 1
    state.gridVoltage = -4
    state.demandActive = true
    const before = state.nextDemand?.demand
    state = must(applyAction(state, { type: 'endShift' }))
    expect(state.gridVoltage).toBe(-4)
    expect(state.currentDemand?.demand).toBe(before)
    expect(state.activePlayer).toBe(1)
  })

  it('belastet den direkten Dampfkreislauf und hält Radioaktivität im Wärmetauscher', () => {
    let direct = muster('direkt')
    direct = runGridRound(direct)
    expect(direct.tiles.some((tile) => tile.kind === 'turbine' && tile.radioactive)).toBe(true)

    let clean = createGame({
      seed: 'sauber-test',
      scenarioId: 'sauber',
      playerNames: ['A'],
      solo: true,
      mechanics: { cards: false, contamination: false },
    })
    const exchanger = tilesOf(clean, 'waermetauscher')[0]
    const intake = tilesOf(clean, 'wasserzufuhr')[0]
    const generator = tilesOf(clean, 'dampferzeuger')[0]
    clean = must(applyAction(clean, { type: 'moveWater', fromId: intake.id, toId: exchanger.id, amount: 2, viaFilter: false }))
    clean = must(applyAction(clean, { type: 'moveWater', fromId: intake.id, toId: generator.id, amount: 2, viaFilter: false }))
    clean = runGridRound(clean, 0)
    const collectorSteam = clean.tiles.find((tile) => tile.kind === 'kondensator')
    expect(exchanger.hot + (tilesOf(clean, 'waermetauscher')[0].hot ?? 0)).toBeGreaterThanOrEqual(0)
    expect(tilesOf(clean, 'waermetauscher')[0].hot + tilesOf(clean, 'waermetauscher')[0].hotDirty).toBeGreaterThan(0)
    expect((collectorSteam?.hot ?? 0) + (collectorSteam?.hotDirty ?? 0)).toBe(0)
  })

  it('führt belastetes Wasser in den Fluss zurück und kann es erneut ziehen', () => {
    let state = createGame({
      seed: 'rueck',
      scenarioId: 'muster',
      playerNames: ['A'],
      solo: true,
      mechanics: { cards: false, contamination: false },
    })
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    intake.water = 0
    intake.hot = 2
    state.river = { clean: 0, dirty: 0, hot: 0, hotDirty: 0 }
    state = must(applyAction(state, { type: 'returnRiver', tileId: intake.id, amount: 2 }))
    expect(state.river.hot).toBe(2)
    expect(state.envStage).toBe(0)
    state = must(applyAction(state, { type: 'drawWater' }))
    const again = tilesOf(state, 'wasserzufuhr')[0]
    expect(again.hot + again.hotDirty).toBe(2)
  })

  it('entfernt schwarze Marker und lässt grüne stehen', () => {
    let state = muster('filter')
    const intake = tilesOf(state, 'wasserzufuhr')[0]
    const generator = tilesOf(state, 'dampferzeuger')[0]
    intake.water = 0
    intake.dirty = 0
    intake.hotDirty = 2
    generator.water = 0
    state = must(applyAction(state, { type: 'moveWater', fromId: intake.id, toId: generator.id, amount: 2, viaFilter: true }))
    const target = tilesOf(state, 'dampferzeuger')[0]
    expect(target.hot).toBe(2)
    expect(target.hotDirty).toBe(0)
    expect(target.dirty).toBe(0)
  })

  it('legt Brennstoff als Chip auf die Brennkammer', () => {
    let state = muster('brennstoff')
    const chamber = tilesOf(state, 'brennkammer')[0]
    chamber.fuel = 1
    state = must(applyAction(state, { type: 'reloadFuel', chamberId: chamber.id, amount: 2 }))
    expect(tilesOf(state, 'brennkammer')[0].fuel).toBe(3)
  })

  it('macht Schichtfortsetzung rückgängig und ergänzt alte Spielstände', () => {
    let state = muster('undo')
    state = runGridRound(state)
    const previousDemand = state.currentDemand?.title
    const continued = must(applyAction(state, { type: 'continueShift' }))
    expect(continued.currentDemand?.title).toBe(previousDemand)
    const legacy = structuredClone(state) as GameState
    delete (legacy as { gridVoltage?: number }).gridVoltage
    delete (legacy as { river?: unknown }).river
    const migrated = migrateState(legacy)
    expect(migrated.gridVoltage).toBe(migrated.balance.voltageStart)
    expect(migrated.river.clean).toBeGreaterThan(0)
  })

  it('ergänzt fehlende Statistik und Warnungen, statt beim Laden abzustürzen', () => {
    const legacy = structuredClone(muster('laden')) as GameState
    delete (legacy as { stats?: unknown }).stats
    delete (legacy as { warnings?: unknown }).warnings
    const migrated = migrateState(legacy)
    expect(migrated.stats.demandTotal).toBe(0)
    expect(migrated.warnings).toEqual([])
    expect(migrated.players[0]?.hand).toEqual(expect.any(Array))
  })

  it('weist einen unvollständigen Spielstand zurück', () => {
    expect(() => migrateState({ version: 1, tiles: [], players: [] } as unknown as GameState)).toThrow()
  })

  it('nimmt einen alten Verteilungsstand in die Steuerung zurück', () => {
    const legacy = structuredClone(muster('phase')) as GameState
    legacy.phase = 'distribution'
    expect(migrateState(legacy).phase).toBe('control')
  })
})

describe('Schicht', () => {
  it('verlangt eine abgeschlossene Runde vor der Übergabe', () => {
    const state = muster()
    const result = applyAction(state, { type: 'endShift' })
    expect(result.ok).toBe(false)
  })
})
