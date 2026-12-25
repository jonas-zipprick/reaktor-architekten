import { describe, expect, it } from 'vitest'
import { applyAction, defaultDistribution } from './engine'
import { createGame } from './setup'
import { tilesOf, waterAmount } from './plant'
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
    expect(state.phase).toBe('distribution')
    const collector = state.tiles.find((tile) => tile.kind === 'dampfsammler')
    const steam = (collector?.steam ?? 0) + (collector?.dirtySteam ?? 0)
    expect(steam).toBeGreaterThan(0)
    const plan = defaultDistribution(state)
    plan.bypass = 0
    plan.vent = 0
    plan.store = 0
    plan.deaerator = 0
    plan.turbine = steam
    state = must(applyAction(state, { type: 'distribute', plan }))
    expect(state.players[0].money).toBeGreaterThan(money)
    expect(state.phase).toBe('shift')
  })

  it('löst Kernschmelze aus, wenn Wärme die Kapazität übersteigt', () => {
    let state = muster('schmelze')
    const chamber = tilesOf(state, 'brennkammer')[0]
    state = must(applyAction(state, { type: 'startChamber', tileId: chamber.id }))
    const live = state.tiles.find((tile) => tile.id === chamber.id)
    if (live) live.heat = 6
    state = must(applyAction(state, { type: 'beginRound' }))
    if (state.phase === 'distribution') {
      const plan = defaultDistribution(state)
      state = must(applyAction(state, { type: 'distribute', plan }))
    }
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
      if (state.phase === 'distribution') {
        state = must(applyAction(state, { type: 'distribute', plan: defaultDistribution(state) }))
      }
      return state.tiles.map((tile) => tile.wear)
    }
    expect(run()).toEqual(run())
  })
})

describe('Schicht', () => {
  it('verlangt eine abgeschlossene Runde vor der Übergabe', () => {
    const state = muster()
    const result = applyAction(state, { type: 'endShift' })
    expect(result.ok).toBe(false)
  })
})
