import { useEffect, useMemo, useState } from 'react'
import { CARD_INFO } from '../game/config'
import {
  applyAction,
  canEndShift,
  defaultDistribution,
  expectedFeed,
  explainAction,
  refreshWarnings,
} from '../game/engine'
import { predictedVoltage, voltageLimits } from '../game/demand'
import { freeWaterSpace, isBroken, steamAmount, tileById, waterAmount } from '../game/plant'
import { createGame } from '../game/setup'
import { clearCurrent, loadCurrent, loadSettings, saveCurrent, saveSettings } from '../game/storage'
import type { Action, Balance, CardId, DistributionPlan, GameState, Mechanics, Tile } from '../game/types'
import { DemandMeter } from './art'
import { Board } from './Board'

type Sheet = null | 'cards' | 'distribute'

export function App() {
  const settings = useMemo(() => loadSettings(), [])
  const [balance] = useState<Balance>(settings.balance)
  const [mechanics] = useState<Mechanics>(settings.mechanics)
  const [state, setState] = useState<GameState | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [waterFrom, setWaterFrom] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [plan, setPlan] = useState<DistributionPlan | null>(null)
  const [scenarioId, setScenarioId] = useState('klein')
  const saved = loadCurrent()

  useEffect(() => {
    saveSettings({ balance, mechanics })
  }, [balance, mechanics])

  useEffect(() => {
    if (state) saveCurrent(state)
  }, [state])

  useEffect(() => {
    document.body.style.overflow = sheet ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [sheet])

  useEffect(() => {
    if (state?.phase !== 'reveal') return
    const timer = window.setInterval(() => {
      setState((current) => {
        if (!current || current.phase !== 'reveal') return current
        try {
          const result = applyAction(current, { type: 'revealNext' })
          return result.ok ? result.state : current
        } catch {
          return current
        }
      })
    }, 280)
    return () => window.clearInterval(timer)
  }, [state?.phase])

  const player = state?.players[state.activePlayer]
  const selected = state && selectedId ? tileById(state, selectedId) : undefined

  function act(action: Action) {
    if (!state) return false
    const result = applyAction(state, action)
    if (!result.ok) {
      setNotice(result.reason ?? 'Aktion nicht möglich.')
      return false
    }
    setNotice('')
    setState(result.state)
    if (result.state.phase === 'distribution') {
      setPlan(defaultDistribution(result.state))
      setSheet('distribute')
    }
    return true
  }

  function startGame() {
    const game = createGame({
      seed: 'schicht-1974',
      scenarioId,
      playerNames: ['Schicht 1', 'Schicht 2'],
      solo: false,
      balance,
      mechanics,
    })
    refreshWarnings(game)
    setState(game)
    setSheet(null)
    setWaterFrom(null)
    setSelectedId(null)
    clearCurrent()
  }

  const waterTargets = useMemo(() => {
    if (!state || !waterFrom) return []
    return state.tiles
      .filter((tile) => tile.id !== waterFrom && explainAction(state, { type: 'moveWater', fromId: waterFrom, toId: tile.id, amount: 1, viaFilter: false }) === null)
      .map((tile) => tile.id)
  }, [state, waterFrom])

  if (!state) {
    return (
      <div className="app menu">
        <h1>Reaktor-Architekten</h1>
        {saved && (
          <button className="primary" onClick={() => setState(saved)}>
            Fortsetzen
          </button>
        )}
        <div className="row">
          <button className={scenarioId === 'klein' ? 'primary' : ''} onClick={() => setScenarioId('klein')}>
            Kleine Anlage
          </button>
          <button className={scenarioId === 'zufall' ? 'primary' : ''} onClick={() => setScenarioId('zufall')}>
            Volle Anlage
          </button>
        </div>
        <button className="primary" onClick={startGame}>
          Start
        </button>
      </div>
    )
  }

  const endReason = canEndShift(state)

  const held = waterFrom && state ? tileById(state, waterFrom) : undefined
  const tileActions = selected && !waterFrom ? actionsFor(state, selected) : []

  return (
    <div className="app">
      <header className="topbar">
        <div className="who">
          <strong>{player?.money} Rubel</strong>
          <span>{held ? `${waterAmount(held)} Wasser` : state.mechanics.apLimit ? `${state.actionsLeft} Aktionen` : 'Aktionen frei'}</span>
        </div>
        {state.mechanics.demand && <GridStrip state={state} plannedTurbine={sheet === 'distribute' && plan ? plan.turbine : undefined} />}
        {notice && <div className="warnline">{notice}</div>}
      </header>

      <Board
        state={state}
        selectedId={waterFrom ?? selectedId}
        targetIds={waterTargets}
        showLines={Boolean(waterFrom)}
        onBackground={() => {
          setWaterFrom(null)
          setSelectedId(null)
          setNotice('')
        }}
        onSelect={(tile) => {
          if (state.phase === 'reveal') {
            act({ type: 'revealAll' })
            return
          }
          if (waterFrom) {
            if (tile.id === waterFrom) {
              setWaterFrom(null)
              setNotice('')
              return
            }
            const moved = placeAmount(state, waterFrom, tile.id)
            if (moved > 0 && act({ type: 'moveWater', fromId: waterFrom, toId: tile.id, amount: moved, viaFilter: false })) {
              setWaterFrom(null)
              setSelectedId(tile.id)
              return
            }
            setWaterFrom(null)
            setNotice('')
            return
          }
          setSelectedId(tile.id)
          setSheet(null)
          setNotice('')
          if (state.phase === 'control' && waterAmount(tile) > 0 && WATER_KINDS.includes(tile.kind)) {
            setWaterFrom(tile.id)
          }
        }}
      />

      <footer className="dock">
        {tileActions.length > 0 && (
          <div className="context">
            {tileActions.map((item) => (
              <button key={item.label} onClick={() => act(item.action)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div className="dock-actions">
          {state.phase === 'shift' && <button onClick={() => act({ type: 'continueShift' })}>Weiter</button>}
          {state.phase === 'distribution' && (
            <button className="primary" onClick={() => setSheet('distribute')}>
              Dampf
            </button>
          )}
          {state.phase === 'control' && (
            <button className="primary" onClick={() => act({ type: 'beginRound' })}>
              Runde
            </button>
          )}
          {!endReason && state.phase !== 'ended' && state.phase !== 'reveal' && (
            <button onClick={() => act({ type: 'endShift' })}>Übergeben</button>
          )}
          {state.mechanics.cards && (player?.hand.length ?? 0) > 0 && state.phase !== 'handoff' && (
            <button onClick={() => setSheet('cards')}>Kontakte</button>
          )}
          <button
            onClick={() => {
              clearCurrent()
              setState(null)
              setSheet(null)
              setWaterFrom(null)
            }}
          >
            Neu
          </button>
        </div>
      </footer>

      {state.phase === 'handoff' && (
        <div className="overlay">
          <div className="panel">
            <h2>Schichtübergabe</h2>
            <p>Die Hand der vorherigen Schicht ist verdeckt. {player?.name} übernimmt das unveränderte Kraftwerk.</p>
            <button className="primary" onClick={() => act({ type: 'acceptHandoff' })}>
              Schicht antreten
            </button>
          </div>
        </div>
      )}

      {state.phase === 'ended' && (
        <div className="overlay">
          <div className="panel">
            <h2>Kernschmelze</h2>
            <p>{state.stats.meltdownCause}</p>
            <ul>
              {state.stats.eventChain.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p>
              Höchstes Vermögen:{' '}
              {state.players
                .filter((item) => state.winnerIds.includes(item.id))
                .map((item) => `${item.name} (${item.money})`)
                .join(', ')}
            </p>
            <button
              className="primary"
              onClick={() => {
                clearCurrent()
                setState(null)
              }}
            >
              Neue Partie
            </button>
          </div>
        </div>
      )}

      {sheet === 'distribute' && plan && (
        <div className="sheet">
          <Stepper label="Turbine" value={plan.turbine} max={plan.turbine + spareSteam(state, plan)} onChange={(turbine) => setPlan({ ...plan, turbine })} />
          {state.tiles.some((tile) => tile.kind === 'bypassventil') && (
            <Stepper label="Bypass" value={plan.bypass} max={plan.bypass + spareSteam(state, plan)} onChange={(bypass) => setPlan({ ...plan, bypass })} />
          )}
          {state.tiles.some((tile) => tile.kind === 'sicherheitsventil') && (
            <Stepper label="Ablassen" value={plan.vent} max={plan.vent + spareSteam(state, plan)} onChange={(vent) => setPlan({ ...plan, vent })} />
          )}
          {state.tiles.some((tile) => tile.kind === 'druckbehaelter') && (
            <Stepper label="Speichern" value={plan.store} max={plan.store + spareSteam(state, plan)} onChange={(store) => setPlan({ ...plan, store })} />
          )}
          {state.tiles.some((tile) => tile.kind === 'deaerator') && (
            <Stepper label="Entgaser" value={plan.deaerator} max={plan.deaerator + spareSteam(state, plan)} onChange={(deaerator) => setPlan({ ...plan, deaerator })} />
          )}
          {explainAction(state, { type: 'distribute', plan }) && <p>{explainAction(state, { type: 'distribute', plan })}</p>}
          <button
            className="primary"
            onClick={() => {
              if (act({ type: 'distribute', plan })) setSheet(null)
            }}
          >
            Bestätigen
          </button>
        </div>
      )}

      {sheet === 'cards' && player && state.phase !== 'handoff' && (
        <div className="sheet">
          <h2>Kontakte</h2>
          {player.hand.length === 0 && <p>Keine Kontakte auf der Hand.</p>}
          {player.hand.map((card, index) => (
            <CardView
              key={`${card}-${index}`}
              card={card}
              onPlay={() => {
                const needsTile = card === 'militaer' || card === 'statistik'
                act({ type: 'playCard', card, tileId: needsTile ? selectedId ?? state.tiles[0]?.id : undefined })
                setSheet(null)
              }}
            />
          ))}
          <button onClick={() => setSheet(null)}>Schließen</button>
        </div>
      )}

    </div>
  )
}

function spareSteam(state: GameState, plan: DistributionPlan): number {
  return Math.max(0, steamTotal(state) - plan.bypass - plan.vent - plan.store - plan.turbine - plan.deaerator)
}

function steamTotal(state: GameState): number {
  return state.tiles.reduce(
    (sum, tile) => sum + (tile.kind === 'dampfsammler' || tile.kind === 'druckbehaelter' ? steamAmount(tile) : 0),
    0,
  )
}

function Stepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: number
  max?: number
  onChange: (value: number) => void
}) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <strong>{value}</strong>
      <button onClick={() => onChange(max === undefined ? value + 1 : Math.min(max, value + 1))}>+</button>
    </div>
  )
}

function CardView({ card, onPlay }: { card: CardId; onPlay: () => void }) {
  const info = CARD_INFO[card]
  return (
    <div className="card">
      <div className="stamp">{info.stamp}</div>
      <strong>{info.name}</strong>
      <p>{info.text}</p>
      <button onClick={onPlay}>Kontakt nutzen</button>
    </div>
  )
}

function GridStrip({ state, plannedTurbine }: { state: GameState; plannedTurbine?: number }) {
  const limits = voltageLimits(state)
  const feed = expectedFeed(state, plannedTurbine)
  const predicted = predictedVoltage(state, feed)
  return (
    <div className="gridstrip">
      <DemandMeter
        value={state.gridVoltage}
        predicted={predicted}
        min={limits.min}
        max={limits.max}
        active={state.demandActive}
      />
    </div>
  )
}

const WATER_KINDS: Tile['kind'][] = ['wasserzufuhr', 'kuehlwasserbecken', 'dampferzeuger', 'kondensator', 'rueckhaltebecken', 'waermetauscher']

function placeAmount(state: GameState, fromId: string, toId: string): number {
  const from = tileById(state, fromId)
  const to = tileById(state, toId)
  if (!from || !to) return 0
  const limit = Math.min(waterAmount(from), freeWaterSpace(to, state.balance))
  for (let amount = limit; amount >= 1; amount--) {
    if (!explainAction(state, { type: 'moveWater', fromId, toId, amount, viaFilter: false })) return amount
  }
  return 0
}

function actionsFor(state: GameState, tile: Tile): { label: string; action: Action }[] {
  const actions: { label: string; action: Action }[] = []
  if (tile.kind === 'brennkammer' && !tile.running) actions.push({ label: 'Starten', action: { type: 'startChamber', tileId: tile.id } })
  if (tile.kind === 'brennkammer' && tile.fuel + tile.poisonedFuel <= 1) {
    actions.push({ label: 'Nachladen', action: { type: 'reloadFuel', chamberId: tile.id, amount: 2 } })
  }
  if (tile.kind === 'brennstabsteuerung') {
    actions.push({ label: 'Mehr', action: { type: 'adjustRods', tileId: tile.id, delta: 1 } })
    actions.push({ label: 'Weniger', action: { type: 'adjustRods', tileId: tile.id, delta: -1 } })
  }
  if (tile.kind === 'wasserzufuhr') actions.push({ label: 'Wasser holen', action: { type: 'drawWater' } })
  if (tile.kind === 'kuehlturm' && state.tiles.some((item) => item.kind === 'brennkammer' && item.heat > 0)) {
    const chamber = state.tiles.find((item) => item.kind === 'brennkammer' && item.heat > 0)
    if (chamber) actions.push({ label: 'Kühlen', action: { type: 'cool', chamberId: chamber.id, amount: 3 } })
  }
  if (tile.kind === 'turbinenbremse') actions.push({ label: 'Bremsen', action: { type: 'brake', amount: 2 } })
  if (tile.kind === 'notabschaltung') actions.push({ label: 'Not-Aus', action: { type: 'emergencyStop' } })
  if (tile.kind === 'generator' && !state.gridConnected) actions.push({ label: 'Netz an', action: { type: 'closeGrid' } })
  if (tile.kind === 'generator' && state.gridConnected) actions.push({ label: 'Netz aus', action: { type: 'openGrid' } })
  if (tile.kind === 'generator') {
    actions.push({ label: 'Phase +', action: { type: 'correctPhase', delta: 1 } })
    actions.push({ label: 'Phase −', action: { type: 'correctPhase', delta: -1 } })
  }
  if (isBroken(tile, state.balance) || tile.wear > 0) actions.push({ label: 'Reparieren', action: { type: 'repair', tileId: tile.id, amount: 2 } })
  if (tile.hot + tile.hotDirty > 0) actions.push({ label: 'Dekontaminieren', action: { type: 'decontaminate', tileId: tile.id, amount: state.balance.deconCapacity } })
  return actions.filter((item) => explainAction(state, item.action) === null)
}
