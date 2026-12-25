import { useEffect, useMemo, useState } from 'react'
import { CARD_INFO, KIND_LABEL, KIND_RULE } from '../game/config'
import { applyAction, canEndShift, expectedFeed, explainAction, refreshWarnings } from '../game/engine'
import { predictedVoltage, voltageLimits } from '../game/demand'
import { freeFuelSpace, freeSteamSpace, freeWaterSpace, fuelAmount, steamAmount, tileById, waterAmount } from '../game/plant'
import { createGame } from '../game/setup'
import { clearCurrent, loadCurrent, loadSettings, saveCurrent, saveSettings } from '../game/storage'
import type { Action, Balance, CardId, GameState, Mechanics, Tile } from '../game/types'
import { DemandMeter } from './art'
import { Board } from './Board'

type Sheet = null | 'cards'
type ChipKind = 'water' | 'steam' | 'heat' | 'fuel' | 'wear' | 'marker'
type Held = { kind: ChipKind; fromId: string }

export function App() {
  const settings = useMemo(() => loadSettings(), [])
  const [balance] = useState<Balance>(settings.balance)
  const [mechanics] = useState<Mechanics>(settings.mechanics)
  const [state, setState] = useState<GameState | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const [notice, setNotice] = useState('')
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

  function pickChip(tile: Tile, kind: ChipKind) {
    if (!state || state.phase !== 'control' || held) return
    if (kind === 'water' && waterAmount(tile) > 0 && WATER_KINDS.includes(tile.kind)) setHeld({ kind, fromId: tile.id })
    if (kind === 'steam' && steamAmount(tile) > 0 && (tile.kind === 'dampfsammler' || tile.kind === 'druckbehaelter')) setHeld({ kind, fromId: tile.id })
    if (kind === 'fuel' && fuelAmount(tile) > 0 && (tile.kind === 'brennkammer' || tile.kind === 'brennstabsteuerung')) setHeld({ kind, fromId: tile.id })
    if (kind === 'heat' && tile.kind === 'brennkammer' && tile.heat > 0) setHeld({ kind, fromId: tile.id })
    if (kind === 'wear' && (tile.wear > 0 || tile.filterLoad > 0)) setHeld({ kind, fromId: tile.id })
    if (kind === 'marker' && tile.hot + tile.hotDirty > 0) setHeld({ kind, fromId: tile.id })
    setSelectedId(tile.id)
    setNotice('')
  }

  function act(action: Action) {
    if (!state) return false
    const result = applyAction(state, action)
    if (!result.ok) {
      setNotice(result.reason ?? 'Aktion nicht möglich.')
      return false
    }
    setNotice('')
    setState(result.state)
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
    setHeld(null)
    setSelectedId(null)
    clearCurrent()
  }

  const chipTargets = useMemo(() => {
    if (!state || !held) return []
    return state.tiles.filter((tile) => placeChip(state, held, tile.id) !== null).map((tile) => tile.id)
  }, [state, held])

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

  const heldTile = held && held.fromId !== 'fluss' ? tileById(state, held.fromId) : undefined
  const tileActions = selected && !held ? actionsFor(state, selected) : []
  const intake = state.tiles.find((tile) => tile.kind === 'wasserzufuhr')
  const canDraw = Boolean(intake && explainAction(state, { type: 'drawWater' }) === null)

  return (
    <div className="app">
      <header className="topbar">
        <div className="who">
          <strong>{player?.money} Rubel</strong>
          <span>{held ? heldLabel(state, held, heldTile) : state.mechanics.apLimit ? `${state.actionsLeft} Aktionen` : 'Aktionen frei'}</span>
        </div>
        {state.mechanics.demand && <GridStrip state={state} />}
        {notice && <div className="warnline">{notice}</div>}
      </header>

      <Board
        state={state}
        selectedId={held?.fromId ?? selectedId}
        targetIds={chipTargets}
        showLines={held?.kind === 'water' || held?.kind === 'steam'}
        lineKind={held?.kind === 'steam' ? 'steam' : held?.kind === 'water' ? 'water' : null}
        onBackground={() => {
          setHeld(null)
          setSelectedId(null)
          setNotice('')
        }}
        onChip={(tile, kind) => pickChip(tile, kind)}
        onSelect={(tile) => {
          if (state.phase === 'reveal') {
            act({ type: 'revealAll' })
            return
          }
          if (held) {
            if (tile.id === held.fromId) {
              setHeld(null)
              setNotice('')
              return
            }
            const action = placeChip(state, held, tile.id)
            if (action && act(action)) {
              setHeld(null)
              setSelectedId(tile.id)
              return
            }
            setSelectedId(tile.id)
            setNotice(action ? '' : placeReject(state, held, tile))
            return
          }
          setSelectedId(tile.id)
          setSheet(null)
          setNotice('')
          const kind = primaryChip(state, tile)
          if (kind) setHeld({ kind, fromId: tile.id })
        }}
      />

      {canDraw && state.phase === 'control' && (
        <div className="supplies">
          <button
            className="supply"
            onClick={() => setHeld(held?.fromId === 'fluss' ? null : { kind: 'water', fromId: 'fluss' })}
          >
            <span className="chip" style={{ background: '#3d8ec4' }} />
            Fluss
          </button>
        </div>
      )}

      <footer className="dock">
        {selected && (
          <p className="explain">
            <strong>{KIND_LABEL[selected.kind]}.</strong> {KIND_RULE[selected.kind]}
          </p>
        )}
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
              setHeld(null)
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

function GridStrip({ state }: { state: GameState }) {
  const limits = voltageLimits(state)
  const feed = expectedFeed(state)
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

const WATER_KINDS: Tile['kind'][] = ['wasserzufuhr', 'kuehlwasserbecken', 'dampferzeuger', 'kondensator', 'rueckhaltebecken', 'waermetauscher', 'brennkammer']

function primaryChip(state: GameState, tile: Tile): ChipKind | null {
  if (state.phase !== 'control') return null
  if ((tile.kind === 'dampfsammler' || tile.kind === 'druckbehaelter') && steamAmount(tile) > 0) return 'steam'
  if (WATER_KINDS.includes(tile.kind) && waterAmount(tile) > 0) return 'water'
  if ((tile.kind === 'brennkammer' || tile.kind === 'brennstabsteuerung') && fuelAmount(tile) > 0) return 'fuel'
  if (tile.kind === 'brennkammer' && tile.heat > 0) return 'heat'
  if (tile.wear > 0 || tile.filterLoad > 0) return 'wear'
  if (tile.hot + tile.hotDirty > 0) return 'marker'
  return null
}

function heldLabel(_state: GameState, held: Held, tile: Tile | undefined): string {
  if (held.kind === 'water' && held.fromId === 'fluss') return 'Wasser aus dem Fluss'
  if (held.kind === 'fuel') return tile ? `${fuelAmount(tile)} Uran` : 'Uran'
  if (!tile) return 'Chip'
  if (held.kind === 'water') return `${waterAmount(tile)} Wasser`
  if (held.kind === 'steam') return `${steamAmount(tile)} Dampf`
  if (held.kind === 'heat') return `${tile.heat} Wärme`
  if (held.kind === 'wear') return `${tile.wear + tile.filterLoad} Verschleiß`
  return `${tile.hot + tile.hotDirty} Marker`
}

function largest(state: GameState, limit: number, build: (amount: number) => Action): Action | null {
  for (let amount = limit; amount >= 1; amount--) {
    const action = build(amount)
    if (explainAction(state, action) === null) return action
  }
  return null
}

function placeReject(state: GameState, held: Held, tile: Tile): string {
  const from = held.fromId === 'fluss' ? null : tileById(state, held.fromId)
  if (held.kind === 'water' && from) {
    const reason = explainAction(state, { type: 'moveWater', fromId: from.id, toId: tile.id, amount: 1, viaFilter: false })
    if (reason) return reason
  }
  if (held.kind === 'fuel' && from) {
    const reason = explainAction(state, { type: 'moveFuel', fromId: from.id, toId: tile.id, amount: 1 })
    if (reason) return reason
  }
  return rejectReason(held, tile)
}

function rejectReason(held: Held, _tile: Tile): string {
  if (held.kind === 'water') return 'Dieses Wasser kann dort nicht liegen. Radioaktives Wasser bleibt vom natürlichen Wasser getrennt.'
  if (held.kind === 'steam') return 'Dampf kann dort nicht liegen.'
  if (held.kind === 'fuel') return 'Uran-Chips gehören auf den Kontrollstab oder in die zugehörige Kammer.'
  if (held.kind === 'heat') return 'Wärme kann nur zum Kühlturm.'
  if (held.kind === 'wear') return 'Verschleiß gehört ins Abfalllager.'
  if (held.kind === 'marker') return 'Strahlenmarker gehören ins Endlager.'
  return 'Dieser Chip kann dort nicht liegen.'
}

function placeChip(state: GameState, held: Held, toId: string): Action | null {
  const to = tileById(state, toId)
  if (!to) return null
  if (held.kind === 'water' && held.fromId === 'fluss') {
    if (to.kind !== 'wasserzufuhr') return null
    return explainAction(state, { type: 'drawWater' }) === null ? { type: 'drawWater' } : null
  }
  const from = tileById(state, held.fromId)
  if (!from) return null
  if (held.kind === 'fuel') {
    const limit = Math.min(fuelAmount(from), freeFuelSpace(to, state.balance))
    return largest(state, limit, (amount) => ({ type: 'moveFuel', fromId: from.id, toId, amount }))
  }
  if (held.kind === 'water') {
    if (to.kind === 'dekontamination') {
      return largest(state, from.hot + from.hotDirty, (amount) => ({ type: 'decontaminate', tileId: from.id, amount }))
    }
    const limit = Math.min(waterAmount(from), freeWaterSpace(to, state.balance))
    return largest(state, limit, (amount) => ({ type: 'moveWater', fromId: from.id, toId, amount, viaFilter: false }))
  }
  if (held.kind === 'steam') {
    const limit = to.kind === 'dampfsammler' || to.kind === 'druckbehaelter' ? Math.min(steamAmount(from), freeSteamSpace(to, state.balance)) : steamAmount(from)
    return largest(state, limit, (amount) => ({ type: 'moveSteam', fromId: from.id, toId, amount }))
  }
  if (held.kind === 'heat') {
    if (to.kind !== 'kuehlturm') return null
    return largest(state, from.heat, (amount) => ({ type: 'cool', chamberId: from.id, amount }))
  }
  if (held.kind === 'wear') {
    if (to.kind !== 'abfalllager') return null
    return largest(state, from.wear + from.filterLoad, (amount) => ({ type: 'repair', tileId: from.id, amount }))
  }
  if (held.kind === 'marker') {
    if (to.kind !== 'endlager') return null
    return largest(state, from.hot + from.hotDirty, (amount) => ({ type: 'decontaminate', tileId: from.id, amount }))
  }
  return null
}

function actionsFor(state: GameState, tile: Tile): { label: string; action: Action }[] {
  const actions: { label: string; action: Action }[] = []
  if (tile.kind === 'turbinenbremse') actions.push({ label: 'Bremsen', action: { type: 'brake', amount: 2 } })
  if (tile.kind === 'notabschaltung') actions.push({ label: 'Not-Aus', action: { type: 'emergencyStop' } })
  if (tile.kind === 'generator' && !state.gridConnected) actions.push({ label: 'Netz an', action: { type: 'closeGrid' } })
  if (tile.kind === 'generator' && state.gridConnected) actions.push({ label: 'Netz aus', action: { type: 'openGrid' } })
  if (tile.kind === 'generator') {
    actions.push({ label: 'Phase +', action: { type: 'correctPhase', delta: 1 } })
    actions.push({ label: 'Phase −', action: { type: 'correctPhase', delta: -1 } })
  }
  return actions.filter((item) => explainAction(state, item.action) === null)
}
