import { useEffect, useMemo, useState } from 'react'
import { RULE_ASSUMPTIONS } from '../game/assumptions'
import { CARD_INFO, DEFAULT_BALANCE, KIND_LABEL, KIND_RULE } from '../game/config'
import {
  applyAction,
  canEndShift,
  defaultDistribution,
  expectedFeed,
  explainAction,
  previewProduction,
  refreshWarnings,
} from '../game/engine'
import { ENV_TEXT, predictedVoltage, voltageLimits } from '../game/demand'
import { riverHot, riverTotal } from '../game/fluids'
import { cloneState, heatCapacity, isBroken, steamAmount, tileById, usableCapacity, waterAmount } from '../game/plant'
import { playtestReport } from '../game/report'
import { SCENARIOS, createGame } from '../game/setup'
import {
  clearCurrent,
  exportState,
  importState,
  loadCurrent,
  loadSettings,
  loadSlots,
  saveCurrent,
  saveSettings,
  saveSlots,
  type SaveSlot,
} from '../game/storage'
import type { Action, Balance, CardId, ComponentKind, DistributionPlan, GameState, Mechanics, Tile } from '../game/types'
import { EXTRA_KINDS } from '../game/config'
import { DemandMeter, MachineArt, SyncDial } from './art'
import { Board } from './Board'

type Sheet = null | 'detail' | 'cards' | 'log' | 'settings' | 'dev' | 'rules' | 'report' | 'amount' | 'distribute'

const BALANCE_FIELDS: { key: keyof Balance; label: string }[] = [
  { key: 'randomHexCount', label: 'Zufällige Hexagone' },
  { key: 'startMoney', label: 'Startkapital' },
  { key: 'actionsPerRound', label: 'Aktionen pro Runde' },
  { key: 'minRoundsPerShift', label: 'Mindestrunden je Schicht' },
  { key: 'fuelPerActiveRound', label: 'Brennstoffverbrauch' },
  { key: 'heatAtFull', label: 'Wärme bei Volllast' },
  { key: 'chamberHeatCapacity', label: 'Wärmekapazität' },
  { key: 'chamberFuelCapacity', label: 'Brennstoffplätze' },
  { key: 'startWater', label: 'Startwasser' },
  { key: 'intakeDraw', label: 'Wasser je Förderung' },
  { key: 'pondCapacity', label: 'Beckenkapazität' },
  { key: 'pumpCapacity', label: 'Pumpenkapazität' },
  { key: 'manualWaterMove', label: 'Wasser von Hand' },
  { key: 'generatorWaterCapacity', label: 'Dampferzeuger Wasser' },
  { key: 'bypassCapacity', label: 'Bypasskapazität' },
  { key: 'safetyCapacity', label: 'Sicherheitsventil' },
  { key: 'vesselCapacity', label: 'Druckbehälter' },
  { key: 'condenserCapacity', label: 'Kondensator' },
  { key: 'turbineEconomic', label: 'Turbinenleistung' },
  { key: 'syncRpm', label: 'Synchrondrehzahl' },
  { key: 'overspeedRpm', label: 'Überdrehzahl' },
  { key: 'friction', label: 'Reibungsverlust' },
  { key: 'brakeAmount', label: 'Bremswirkung' },
  { key: 'contaminationWearChance', label: 'Verschleißchance Verunreinigung' },
  { key: 'agingPerRound', label: 'Alterung pro Runde' },
  { key: 'incomePerSteam', label: 'Rubel je Dampf' },
  { key: 'energyPerContact', label: 'Energie je Kontakt' },
  { key: 'repairCost', label: 'Reparaturkosten' },
  { key: 'meltdownPenalty', label: 'Strafe Kernschmelze' },
  { key: 'overspeedFine', label: 'Strafe Überdrehzahl' },
  { key: 'syncFailFine', label: 'Strafe Synchronisation' },
  { key: 'wasteCapacity', label: 'Abfalllager' },
  { key: 'filterCapacity', label: 'Filterkapazität' },
  { key: 'coolingTowerHeat', label: 'Kühlturm Wärme' },
  { key: 'deaeratorClean', label: 'Deaerator Reinigung' },
  { key: 'voltageMin', label: 'Netzgrenze unten' },
  { key: 'voltageMax', label: 'Netzgrenze oben' },
  { key: 'voltageStart', label: 'Startspannung' },
  { key: 'demandLevels', label: 'Bedarfsstufen' },
  { key: 'demandPreview', label: 'Sichtbare Folgekarten' },
  { key: 'demandNeedsSync', label: 'Bedarf erst nach Synchronisation' },
  { key: 'collapseFine', label: 'Strafe Netzzusammenbruch' },
  { key: 'collapseWear', label: 'Verschleiß Netzzusammenbruch' },
  { key: 'wideLimit', label: 'Erweiterte Netzgrenze' },
  { key: 'exportCap', label: 'Exportmenge' },
  { key: 'importFeed', label: 'Importmenge' },
  { key: 'partyDemand', label: 'Parteitag Bedarf' },
  { key: 'outageDemand', label: 'Stromausfall Bedarf' },
  { key: 'riverStart', label: 'Flusswasser Start' },
  { key: 'radiationChance', label: 'Kontaminationswahrscheinlichkeit' },
  { key: 'radioRepairExtra', label: 'Reparaturaufschlag Kontamination' },
  { key: 'radioReplaceCost', label: 'Entsorgungskosten Maschine' },
  { key: 'envLimit1', label: 'Umweltgrenze Messwerte' },
  { key: 'envLimit2', label: 'Umweltgrenze Fischsterben' },
  { key: 'envLimit3', label: 'Umweltgrenze Aufmerksamkeit' },
  { key: 'envLimit4', label: 'Umweltgrenze Evakuierung' },
  { key: 'envFine1', label: 'Strafe Messwerte' },
  { key: 'envFine2', label: 'Strafe Fischsterben' },
  { key: 'envFine3', label: 'Strafe Aufmerksamkeit' },
  { key: 'envFine4', label: 'Strafe Evakuierung' },
  { key: 'deconCapacity', label: 'Dekontaminationskapazität' },
  { key: 'endCapacity', label: 'Endlagerkapazität' },
  { key: 'exchangerCapacity', label: 'Wärmetauscherkapazität' },
  { key: 'retentionCapacity', label: 'Rückhaltebecken' },
  { key: 'sideRiverWater', label: 'Nebenfluss Wasser' },
  { key: 'envAward', label: 'Gewässerschutz Rubel' },
  { key: 'endCardBonus', label: 'Endlagerbonus Karte' },
  { key: 'inspectRounds', label: 'Sperrgebiet Runden' },
]

const MECHANIC_FIELDS: { key: keyof Mechanics; label: string }[] = [
  { key: 'aging', label: 'Alterung' },
  { key: 'contamination', label: 'Verunreinigungen' },
  { key: 'fuel', label: 'Brennstoffverbrauch' },
  { key: 'manualSync', label: 'Manuelle Netzsynchronisation' },
  { key: 'cards', label: 'Regierungskontakte' },
  { key: 'overspeed', label: 'Turbinenüberdrehzahl' },
  { key: 'localDamage', label: 'Lokale Maschinenschäden' },
  { key: 'randomPlant', label: 'Zufällige Kraftwerkskonfiguration' },
  { key: 'apLimit', label: 'Aktionspunktelimit' },
  { key: 'neighbors', label: 'Nachbarschaftsregeln' },
  { key: 'demand', label: 'Netzspannung und Energiebedarf' },
  { key: 'radiation', label: 'Radioaktive Kontamination' },
]

export function App() {
  const settings = useMemo(() => loadSettings(), [])
  const [balance, setBalance] = useState<Balance>(settings.balance)
  const [mechanics, setMechanics] = useState<Mechanics>(settings.mechanics)
  const [state, setState] = useState<GameState | null>(null)
  const [past, setPast] = useState<GameState[]>([])
  const [future, setFuture] = useState<GameState[]>([])
  const [sheet, setSheet] = useState<Sheet>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [waterFrom, setWaterFrom] = useState<string | null>(null)
  const [amount, setAmount] = useState(1)
  const [viaFilter, setViaFilter] = useState(false)
  const [pendingTarget, setPendingTarget] = useState<string | null>(null)
  const [showLines, setShowLines] = useState(false)
  const [boardKey, setBoardKey] = useState(0)
  const [notice, setNotice] = useState('')
  const [plan, setPlan] = useState<DistributionPlan | null>(null)
  const [names, setNames] = useState(['Genossin Petrova', 'Genosse Iwanow'])
  const [solo, setSolo] = useState(false)
  const [scenarioId, setScenarioId] = useState('zufall')
  const [seed, setSeed] = useState('schicht-1974')
  const [startMoney, setStartMoney] = useState(settings.balance.startMoney)
  const [devTab, setDevTab] = useState<'werte' | 'zustand' | 'mechanik' | 'stand'>('werte')
  const [importText, setImportText] = useState('')
  const [slots, setSlots] = useState<SaveSlot[]>(() => loadSlots())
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

  function commit(next: GameState, previous: GameState) {
    setPast((items) => [...items.slice(-80), cloneState(previous)])
    setFuture([])
    setState(next)
  }

  function act(action: Action) {
    if (!state) return false
    const result = applyAction(state, action)
    if (!result.ok) {
      setNotice(result.reason ?? 'Aktion nicht möglich.')
      return false
    }
    setNotice('')
    commit(result.state, state)
    if (result.state.phase === 'distribution') {
      setPlan(defaultDistribution(result.state))
      setSheet('distribute')
    }
    return true
  }

  function startGame() {
    const playerNames = solo ? [names[0] || 'Schichtleitung'] : names.filter((name) => name.trim()).slice(0, 4)
    while (!solo && playerNames.length < 2) playerNames.push(`Schicht ${playerNames.length + 1}`)
    const game = createGame({
      seed: seed || 'reaktor',
      scenarioId,
      playerNames,
      solo,
      startMoney,
      balance,
      mechanics: scenarioId === 'sandkasten' ? { ...mechanics, apLimit: false } : mechanics,
    })
    refreshWarnings(game)
    setPast([])
    setFuture([])
    setState(game)
    setSheet(scenarioId === 'sandkasten' ? 'dev' : null)
    clearCurrent()
  }

  const waterTargets = useMemo(() => {
    if (!state || !waterFrom) return []
    return state.tiles
      .filter((tile) =>
        ['wasserzufuhr', 'kuehlwasserbecken', 'dampferzeuger', 'kondensator', 'rueckhaltebecken', 'waermetauscher'].includes(tile.kind) &&
        tile.id !== waterFrom,
      )
      .map((tile) => tile.id)
  }, [state, waterFrom])

  if (!state) {
    return (
      <div className="app menu">
        <div className="hazard" />
        <h1>Reaktor-Architekten</h1>
        <p>Bei mir lief er noch! Ein Schichtspiel für das Telefon.</p>
        {saved && (
          <button className="primary" onClick={() => setState(saved)}>
            Partie fortsetzen
          </button>
        )}
        <div className="panel stack">
          <label>
            Szenario
            <select value={scenarioId} onChange={(event) => setScenarioId(event.target.value)}>
              {SCENARIOS.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">{SCENARIOS.find((item) => item.id === scenarioId)?.blurb}</p>
          <label className="check">
            <input type="checkbox" checked={solo} onChange={(event) => setSolo(event.target.checked)} /> Solomodus
          </label>
          {!solo && (
            <label>
              Spielerzahl
              <select
                value={names.length}
                onChange={(event) => {
                  const count = Number(event.target.value)
                  setNames((prev) => Array.from({ length: count }, (_, i) => prev[i] ?? `Schicht ${i + 1}`))
                }}
              >
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </label>
          )}
          {names.slice(0, solo ? 1 : names.length).map((name, index) => (
            <label key={index}>
              Name {index + 1}
              <input value={name} onChange={(event) => setNames((prev) => prev.map((item, i) => (i === index ? event.target.value : item)))} />
            </label>
          ))}
          <label>
            Seed
            <input value={seed} onChange={(event) => setSeed(event.target.value)} />
          </label>
          <label>
            Startkapital
            <input type="number" value={startMoney} onChange={(event) => setStartMoney(Number(event.target.value))} />
          </label>
          <button className="primary" onClick={startGame}>
            Anlage aufbauen
          </button>
        </div>
        <button onClick={() => setSheet('rules')}>Vorläufige Regelannahmen</button>
        {sheet === 'rules' && <RulesSheet onClose={() => setSheet(null)} />}
      </div>
    )
  }

  const endReason = canEndShift(state)

  return (
    <div className="app">
      <div className="hazard" />
      <header className="topbar">
        <div className="who">
          <strong>{player?.name}</strong>
          <span>{player?.money} Rubel</span>
        </div>
        <div className="meters">
          <span className="pill">Aktionen {state.mechanics.apLimit ? state.actionsLeft : 'frei'}</span>
          <span className="pill">Schicht {state.shift}</span>
          <span className="pill">Runde {state.round}</span>
          <span className="pill">{state.gridConnected ? 'Netz verbunden' : 'Netz getrennt'}</span>
          <span className="pill">Drehzahl {state.rpm}</span>
        </div>
        {state.mechanics.demand && (
          <GridStrip state={state} plannedTurbine={sheet === 'distribute' && plan ? plan.turbine : undefined} />
        )}
        {state.mechanics.radiation && (
          <div className="riverline">
            Fluss {riverTotal(state.river)} · belastet {riverHot(state.river)} · {ENV_TEXT[state.envStage] ?? 'Unauffällig'}
            {state.tiles.some((tile) => tile.kind === 'waermetauscher' && !isBroken(tile, state.balance))
              ? ' · Kreisläufe getrennt'
              : ' · direkter Kreislauf'}
          </div>
        )}
        {state.warnings?.[0] && <div className="warnline">{state.warnings[0]}</div>}
        {notice && <div className="warnline">{notice}</div>}
        <div className="picked">
          {selected ? `${selected.label}: Wasser ${waterAmount(selected)}, Wärme ${selected.heat}, Dampf ${steamAmount(selected)}` : 'Plättchen antippen'}
        </div>
      </header>

      <Board
        key={boardKey}
        state={state}
        selectedId={selectedId}
        targetIds={waterTargets}
        showLines={showLines}
        onSelect={(tile) => {
          if (state.phase === 'reveal') {
            act({ type: 'revealAll' })
            return
          }
          if (waterFrom && waterTargets.includes(tile.id)) {
            setPendingTarget(tile.id)
            setAmount(1)
            setNotice('')
            setSheet('amount')
            return
          }
          setSelectedId(tile.id)
          setSheet('detail')
        }}
      />

      <footer className="dock">
        <div className="context">
          {state.phase === 'shift' && <button onClick={() => act({ type: 'continueShift' })}>Schicht fortsetzen</button>}
          {state.phase === 'distribution' && <button onClick={() => setSheet('distribute')}>Dampf verteilen</button>}
          <button onClick={() => setBoardKey((value) => value + 1)}>Feld zentrieren</button>
          <button onClick={() => setShowLines((value) => !value)}>{showLines ? 'Leitungen aus' : 'Leitungen'}</button>
        </div>
        {endReason && state.phase !== 'ended' && <div className="warnline">{endReason}</div>}
        <div className="dock-actions">
          <button onClick={() => setSheet('cards')} disabled={!state.mechanics.cards || state.phase === 'handoff'}>
            Regierungskontakte
          </button>
          <button
            className="primary"
            onClick={() => act({ type: 'beginRound' })}
            disabled={state.phase !== 'control'}
          >
            Betriebsrunde ausführen
          </button>
          <button onClick={() => act({ type: 'endShift' })} disabled={Boolean(endReason)} title={endReason ?? ''}>
            Schicht übergeben
          </button>
          <button
            onClick={() => {
              const previous = past[past.length - 1]
              if (!previous || !state) return
              setFuture((items) => [cloneState(state), ...items])
              setPast((items) => items.slice(0, -1))
              setState(previous)
            }}
          >
            Rückgängig
          </button>
          <button
            onClick={() => {
              const next = future[0]
              if (!next || !state) return
              setPast((items) => [...items, cloneState(state)])
              setFuture((items) => items.slice(1))
              setState(next)
            }}
          >
            Wiederholen
          </button>
          <button onClick={() => setSheet('log')}>Ereignisprotokoll</button>
          <button onClick={() => setSheet('settings')}>Einstellungen</button>
          <button onClick={() => setSheet('dev')}>Entwicklermodus</button>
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
            <button onClick={() => setSheet('report')}>Playtest-Bericht</button>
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

      {sheet === 'detail' && selected && (
        <DetailSheet
          state={state}
          tile={selected}
          onClose={() => setSheet(null)}
          onAct={act}
          onWater={() => {
            setWaterFrom(selected.id)
            setSheet(null)
            setNotice(`Ziel für Wasser von ${selected.label} antippen.`)
          }}
        />
      )}

      {sheet === 'amount' && waterFrom && pendingTarget && (
        <div className="sheet">
          <h2>Wassermenge</h2>
          <div className="stepper">
            <button onClick={() => setAmount((value) => Math.max(1, value - 1))}>−</button>
            <strong>{amount}</strong>
            <button onClick={() => setAmount((value) => value + 1)}>+</button>
          </div>
          <label className="check">
            <input type="checkbox" checked={viaFilter} onChange={(event) => setViaFilter(event.target.checked)} /> Über Wasserfilter
          </label>
          <p>{explainAction(state, { type: 'moveWater', fromId: waterFrom, toId: pendingTarget, amount, viaFilter }) ?? 'Vorschau: Wasser wechselt den Speicher.'}</p>
          <button
            className="primary"
            onClick={() => {
              act({ type: 'moveWater', fromId: waterFrom, toId: pendingTarget, amount, viaFilter })
              setWaterFrom(null)
              setPendingTarget(null)
              setSheet(null)
            }}
          >
            Wasser bewegen
          </button>
          <button onClick={() => setSheet(null)}>Abbrechen</button>
        </div>
      )}

      {sheet === 'distribute' && plan && (
        <div className="sheet">
          <h2>Dampfverteilung</h2>
          <SyncDial grid={state.gridPhase} generator={state.generatorPhase} count={state.balance.phaseCount} />
          {previewProduction(state).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Stepper label="Bypass" value={plan.bypass} max={plan.bypass + spareSteam(state, plan)} onChange={(bypass) => setPlan({ ...plan, bypass })} />
          <Stepper label="Ablassen" value={plan.vent} max={plan.vent + spareSteam(state, plan)} onChange={(vent) => setPlan({ ...plan, vent })} />
          <Stepper label="Speichern" value={plan.store} max={plan.store + spareSteam(state, plan)} onChange={(store) => setPlan({ ...plan, store })} />
          <Stepper label="Turbine" value={plan.turbine} max={plan.turbine + spareSteam(state, plan)} onChange={(turbine) => setPlan({ ...plan, turbine })} />
          <Stepper label="Entgaser" value={plan.deaerator} max={plan.deaerator + spareSteam(state, plan)} onChange={(deaerator) => setPlan({ ...plan, deaerator })} />
          {explainAction(state, { type: 'distribute', plan }) && <p>{explainAction(state, { type: 'distribute', plan })}</p>}
          <button
            className="primary"
            onClick={() => {
              if (act({ type: 'distribute', plan })) setSheet(null)
            }}
          >
            Verteilung bestätigen
          </button>
          <button
            onClick={() => {
              setPlan(defaultDistribution(state))
            }}
          >
            Vorschlag laden
          </button>
        </div>
      )}

      {sheet === 'cards' && player && state.phase !== 'handoff' && (
        <div className="sheet">
          <h2>Regierungskontakte</h2>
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

      {sheet === 'log' && (
        <div className="sheet log">
          <h2>Ereignisprotokoll</h2>
          {state.log.slice().reverse().map((entry, index) => (
            <p key={`${entry.text}-${index}`} className={entry.tone}>
              S{entry.shift}/R{entry.round}: {entry.text}
            </p>
          ))}
          <button onClick={() => setSheet(null)}>Schließen</button>
        </div>
      )}

      {sheet === 'settings' && (
        <div className="sheet">
          <h2>Einstellungen</h2>
          <button onClick={() => setSheet('rules')}>Vorläufige Regelannahmen</button>
          <button onClick={() => setSheet('report')}>Playtest-Bericht</button>
          <button onClick={() => setSheet('dev')}>Entwicklermodus</button>
          <button
            className="danger"
            onClick={() => {
              clearCurrent()
              setState(null)
              setSheet(null)
            }}
          >
            Partie neu starten
          </button>
          <button onClick={() => setSheet(null)}>Schließen</button>
        </div>
      )}

      {sheet === 'rules' && <RulesSheet onClose={() => setSheet(null)} />}
      {sheet === 'report' && (
        <div className="sheet">
          <h2>Playtest-Bericht</h2>
          <textarea readOnly value={playtestReport(state)} />
          <button
            onClick={() => {
              void navigator.clipboard?.writeText(playtestReport(state))
              setNotice('Bericht kopiert.')
            }}
          >
            Bericht kopieren
          </button>
          <button onClick={() => setSheet(null)}>Schließen</button>
        </div>
      )}

      {sheet === 'dev' && (
        <div className="sheet">
          <h2>Entwicklermodus</h2>
          <div className="row">
            <button className={devTab === 'werte' ? 'tab-on' : ''} onClick={() => setDevTab('werte')}>Parameter</button>
            <button className={devTab === 'zustand' ? 'tab-on' : ''} onClick={() => setDevTab('zustand')}>Zustand</button>
            <button className={devTab === 'mechanik' ? 'tab-on' : ''} onClick={() => setDevTab('mechanik')}>Mechaniken</button>
            <button className={devTab === 'stand' ? 'tab-on' : ''} onClick={() => setDevTab('stand')}>Spielstände</button>
          </div>
          {devTab === 'werte' && (
            <div className="stack">
              {BALANCE_FIELDS.map((field) => (
                <label key={field.key}>
                  {field.label}
                  <input
                    type="number"
                    step={field.key === 'contaminationWearChance' || field.key === 'radiationChance' ? 0.05 : 1}
                    value={Number(balance[field.key])}
                    onChange={(event) => {
                      const value = Number(event.target.value)
                      const nextBalance = { ...balance, [field.key]: value }
                      setBalance(nextBalance)
                      if (state) {
                        const next = cloneState(state)
                        next.balance = { ...next.balance, [field.key]: value }
                        commit(next, state)
                      }
                    }}
                  />
                </label>
              ))}
              <h3>Bedarfskarten</h3>
              {balance.demandDeck.map((level, index) => (
                <label key={index}>
                  Stufe {index + 1}
                  <input
                    value={level.join(', ')}
                    onChange={(event) => {
                      const values = event.target.value
                        .split(',')
                        .map((item) => Number(item.trim()))
                        .filter((item) => Number.isFinite(item))
                      const demandDeck = balance.demandDeck.map((row, rowIndex) => (rowIndex === index ? values : row.slice()))
                      const nextBalance = { ...balance, demandDeck }
                      setBalance(nextBalance)
                      if (state) {
                        const next = cloneState(state)
                        next.balance = { ...next.balance, demandDeck }
                        commit(next, state)
                      }
                    }}
                  />
                </label>
              ))}
              <h3>Ziehstapel</h3>
              {Object.keys(balance.pool).map((kind) => (
                <label key={kind}>
                  {KIND_LABEL[kind as ComponentKind]}
                  <input
                    type="number"
                    value={balance.pool[kind] ?? 0}
                    onChange={(event) => {
                      const pool = { ...balance.pool, [kind]: Number(event.target.value) }
                      setBalance({ ...balance, pool })
                    }}
                  />
                </label>
              ))}
              <button
                onClick={() => {
                  setBalance({ ...DEFAULT_BALANCE, pool: { ...DEFAULT_BALANCE.pool } })
                  setMechanics({ ...mechanics })
                }}
              >
                Standardwerte
              </button>
            </div>
          )}
          {devTab === 'mechanik' && (
            <div className="stack">
              {MECHANIC_FIELDS.map((field) => (
                <label key={field.key} className="check">
                  <input
                    type="checkbox"
                    checked={mechanics[field.key]}
                    onChange={(event) => {
                      const nextMechanics = { ...mechanics, [field.key]: event.target.checked }
                      setMechanics(nextMechanics)
                      if (state) {
                        const next = cloneState(state)
                        next.mechanics = nextMechanics
                        commit(next, state)
                      }
                    }}
                  />
                  {field.label}
                </label>
              ))}
            </div>
          )}
          {devTab === 'zustand' && (
            <div className="stack">
              <label>
                Geld
                <input
                  type="number"
                  value={player?.money ?? 0}
                  onChange={(event) => act({ type: 'dev', patch: { money: { player: state.activePlayer, value: Number(event.target.value) } } })}
                />
              </label>
              <label>
                Netzspannung
                <input type="number" value={state.gridVoltage} onChange={(event) => act({ type: 'dev', patch: { gridVoltage: Number(event.target.value) } })} />
              </label>
              <label>
                Aktueller Bedarf
                <input type="number" value={state.currentDemand?.demand ?? 0} onChange={(event) => act({ type: 'dev', patch: { currentDemand: Number(event.target.value) } })} />
              </label>
              <label>
                Nächster Bedarf
                <input type="number" value={state.nextDemand?.demand ?? 0} onChange={(event) => act({ type: 'dev', patch: { nextDemand: Number(event.target.value) } })} />
              </label>
              <label>
                Einspeisung dieser Runde
                <input type="number" value={state.roundFeed} onChange={(event) => act({ type: 'dev', patch: { roundFeed: Number(event.target.value) } })} />
              </label>
              <label>
                Fluss sauber
                <input type="number" value={state.river.clean} onChange={(event) => act({ type: 'dev', patch: { river: { clean: Number(event.target.value) } } })} />
              </label>
              <label>
                Fluss radioaktiv
                <input type="number" value={state.river.hot} onChange={(event) => act({ type: 'dev', patch: { river: { hot: Number(event.target.value) } } })} />
              </label>
              <label>
                Umweltstufe
                <input type="number" value={state.envStage} onChange={(event) => act({ type: 'dev', patch: { envStage: Number(event.target.value) } })} />
              </label>
              <label>
                Drehzahl
                <input type="number" value={state.rpm} onChange={(event) => act({ type: 'dev', patch: { rpm: Number(event.target.value) } })} />
              </label>
              <div className="dev-grid">
                <button onClick={() => act({ type: 'dev', patch: { gridConnected: !state.gridConnected } })}>Netz umschalten</button>
                <button onClick={() => act({ type: 'dev', patch: { demandActive: !state.demandActive } })}>
                  Bedarfsmesser {state.demandActive ? 'aus' : 'an'}
                </button>
                <button onClick={() => act({ type: 'dev', patch: { generatorPhase: state.generatorPhase + 1 } })}>Generatorphase</button>
                <button onClick={() => act({ type: 'dev', patch: { agingDisabled: !state.agingDisabled } })}>
                  Alterung {state.agingDisabled ? 'an' : 'aus'}
                </button>
                <button onClick={() => act({ type: 'dev', patch: { skipRound: true } })}>Runde überspringen</button>
                <button onClick={() => act({ type: 'dev', patch: { regenerate: true } })}>Neue Zufallsanlage</button>
                <button onClick={() => act({ type: 'dev', patch: { activePlayer: (state.activePlayer + 1) % state.players.length } })}>Spieler wechseln</button>
              </div>
              <div className="row">
                {(
                  [
                    ['overspeed', 'Überdrehzahl'],
                    ['overload', 'Überlast'],
                    ['pressure', 'Druck'],
                    ['syncFail', 'Synchronisation'],
                    ['meltdown', 'Kernschmelze'],
                    ['pump', 'Pumpe defekt'],
                  ] as const
                ).map(([trigger, label]) => (
                  <button key={trigger} onClick={() => act({ type: 'dev', patch: { trigger } })}>
                    {label}
                  </button>
                ))}
              </div>
              {selected && (
                <div className="panel stack">
                  <strong>{selected.label}</strong>
                  <label>
                    Verschleiß
                    <input
                      type="number"
                      value={selected.wear}
                      onChange={(event) => act({ type: 'dev', patch: { tile: { id: selected.id, wear: Number(event.target.value) } } })}
                    />
                  </label>
                  <label>
                    Wasser
                    <input
                      type="number"
                      value={selected.water}
                      onChange={(event) => act({ type: 'dev', patch: { tile: { id: selected.id, water: Number(event.target.value) } } })}
                    />
                  </label>
                  <label>
                    Radioaktives Wasser
                    <input
                      type="number"
                      value={selected.hot}
                      onChange={(event) => act({ type: 'dev', patch: { tile: { id: selected.id, hot: Number(event.target.value) } } })}
                    />
                  </label>
                  <label>
                    Verunreinigtes Wasser
                    <input
                      type="number"
                      value={selected.dirty}
                      onChange={(event) => act({ type: 'dev', patch: { tile: { id: selected.id, dirty: Number(event.target.value) } } })}
                    />
                  </label>
                  <button onClick={() => act({ type: 'dev', patch: { tile: { id: selected.id, radioactive: !selected.radioactive } } })}>
                    Kontamination {selected.radioactive ? 'löschen' : 'setzen'}
                  </button>
                  <label>
                    Wärme
                    <input
                      type="number"
                      value={selected.heat}
                      onChange={(event) => act({ type: 'dev', patch: { tile: { id: selected.id, heat: Number(event.target.value) } } })}
                    />
                  </label>
                  <button onClick={() => act({ type: 'dev', patch: { tile: { id: selected.id, running: !selected.running, power: selected.running ? 0 : 3 } } })}>
                    Ein/Aus
                  </button>
                  <button onClick={() => act({ type: 'dev', patch: { removeTileId: selected.id } })}>Bauteil entfernen</button>
                  <label>
                    Ersetzen durch
                    <select
                      defaultValue={selected.kind}
                      onChange={(event) => act({ type: 'dev', patch: { replaceTile: { id: selected.id, kind: event.target.value as ComponentKind } } })}
                    >
                      {EXTRA_KINDS.concat(['brennkammer']).map((kind) => (
                        <option key={kind} value={kind}>
                          {KIND_LABEL[kind]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="row">
                    <button onClick={() => act({ type: 'dev', patch: { moveTile: { id: selected.id, q: selected.q + 1, r: selected.r } } })}>Feld rechts</button>
                    <button onClick={() => act({ type: 'dev', patch: { moveTile: { id: selected.id, q: selected.q - 1, r: selected.r } } })}>Feld links</button>
                  </div>
                </div>
              )}
              <label>
                Bauteil hinzufügen
                <select
                  defaultValue=""
                  onChange={(event) => {
                    if (event.target.value) act({ type: 'dev', patch: { addTileKind: event.target.value as ComponentKind } })
                  }}
                >
                  <option value="">wählen</option>
                  {EXTRA_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Handkarten
                <select
                  defaultValue=""
                  onChange={(event) => {
                    const card = event.target.value as CardId
                    if (!card || !player) return
                    act({ type: 'dev', patch: { hand: { player: state.activePlayer, cards: [...player.hand, card].slice(0, 5) } } })
                  }}
                >
                  <option value="">Karte geben</option>
                  {(Object.keys(CARD_INFO) as CardId[]).map((card) => (
                    <option key={card} value={card}>
                      {CARD_INFO[card].name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {devTab === 'stand' && (
            <div className="stack">
              <button
                onClick={() => {
                  const slot: SaveSlot = { id: String(Date.now()), name: `Stand ${slots.length + 1}`, savedAt: Date.now(), state }
                  const next = [slot, ...slots].slice(0, 8)
                  setSlots(next)
                  saveSlots(next)
                }}
              >
                Spielstand anlegen
              </button>
              {slots.map((slot) => (
                <button
                  key={slot.id}
                  onClick={() => {
                    setState(slot.state)
                    setPast([])
                    setFuture([])
                  }}
                >
                  {slot.name} laden
                </button>
              ))}
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(exportState(state))
                  setNotice('Spielzustand kopiert.')
                }}
              >
                Zustand kopieren
              </button>
              <textarea value={importText} onChange={(event) => setImportText(event.target.value)} placeholder="JSON einfügen" />
              <button
                onClick={() => {
                  try {
                    const imported = importState(importText || exportState(state))
                    setState(imported)
                    setPast([])
                    setFuture([])
                    setNotice('Spielstand geladen.')
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : 'Import fehlgeschlagen.')
                  }
                }}
              >
                JSON importieren
              </button>
              <textarea readOnly value={playtestReport(state)} />
            </div>
          )}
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
  const showNext = state.balance.demandPreview > 0
  return (
    <div className="gridstrip">
      <DemandMeter
        value={state.gridVoltage}
        predicted={predicted}
        min={limits.min}
        max={limits.max}
        active={state.demandActive}
      />
      <div className="gridmeta">
        <span>Spannung {state.demandActive ? state.gridVoltage : 'aus'}</span>
        <span>Bedarf {state.currentDemand ? `${state.currentDemand.demand}` : '–'}</span>
        {showNext && <span>Nächste {state.nextDemand ? state.nextDemand.demand : '–'}</span>}
        <span>Einspeisung {feed}</span>
        <span>Prognose {state.demandActive ? predicted : '–'}</span>
        <span>
          Abstand {state.gridVoltage - limits.min}/{limits.max - state.gridVoltage}
        </span>
      </div>
      {state.currentDemand && <div className="demandcard">{state.currentDemand.title}</div>}
      {showNext && state.nextDemand && <div className="demandcard mutedcard">Danach: {state.nextDemand.title}</div>}
    </div>
  )
}

function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="sheet">
      <h2>Vorläufige Regelannahmen</h2>
      {RULE_ASSUMPTIONS.map((item) => (
        <section key={item.title}>
          <strong>{item.title}</strong>
          <p>{item.text}</p>
        </section>
      ))}
      <button onClick={onClose}>Schließen</button>
    </div>
  )
}

function DetailSheet({
  state,
  tile,
  onClose,
  onAct,
  onWater,
}: {
  state: GameState
  tile: Tile
  onClose: () => void
  onAct: (action: Action) => void
  onWater: () => void
}) {
  const cap = tile.kind === 'brennkammer' ? heatCapacity(tile, state) : usableCapacity(tile, state.balance)
  const actions: { label: string; action: Action }[] = []
  if (tile.kind === 'brennkammer') {
    actions.push({ label: 'Brennkammer starten', action: { type: 'startChamber', tileId: tile.id } })
    actions.push({ label: 'Brennstoff nachladen', action: { type: 'reloadFuel', chamberId: tile.id, amount: 2 } })
    actions.push({ label: 'Kühlturm einsetzen', action: { type: 'cool', chamberId: tile.id, amount: 3 } })
  }
  if (tile.kind === 'brennstabsteuerung') {
    actions.push({ label: 'Leistung erhöhen', action: { type: 'adjustRods', tileId: tile.id, delta: 1 } })
    actions.push({ label: 'Leistung senken', action: { type: 'adjustRods', tileId: tile.id, delta: -1 } })
  }
  if (tile.kind === 'wasserzufuhr') actions.push({ label: 'Wasser fördern', action: { type: 'drawWater' } })
  if (tile.kind === 'turbinenbremse') actions.push({ label: 'Turbine bremsen', action: { type: 'brake', amount: 2 } })
  if (tile.kind === 'notabschaltung') actions.push({ label: 'Notabschaltung', action: { type: 'emergencyStop' } })
  if (tile.kind === 'generator') {
    actions.push({ label: 'Netzschalter schließen', action: { type: 'closeGrid' } })
    actions.push({ label: 'Vom Netz trennen', action: { type: 'openGrid' } })
    actions.push({ label: 'Phase vor', action: { type: 'correctPhase', delta: 1 } })
    actions.push({ label: 'Phase zurück', action: { type: 'correctPhase', delta: -1 } })
  }
  actions.push({ label: 'Reparieren', action: { type: 'repair', tileId: tile.id, amount: 2 } })

  return (
    <div className="sheet">
      <MachineArt kind={tile.kind} />
      <h2>{tile.label}</h2>
      <p>
        Belegung: Wasser {waterAmount(tile)} (davon radioaktiv {tile.hot + tile.hotDirty}, verunreinigt {tile.dirty + tile.hotDirty}), Wärme {tile.heat}, Dampf {steamAmount(tile)}, Brennstoff{' '}
        {tile.fuel + tile.poisonedFuel}
      </p>
      {tile.radioactive && <p>☢ Diese Maschine ist dauerhaft kontaminiert.</p>}
      {tile.kind === 'endlager' && <p>Endlager {tile.radioWaste} von {usableCapacity(tile, state.balance)}</p>}
      <p>
        Kapazität {cap}. Verschleiß {tile.wear}
        {isBroken(tile, state.balance) ? ' · defekt' : ''}
      </p>
      <p>{KIND_RULE[tile.kind]}</p>
      {waterAmount(tile) > 0 && <button onClick={onWater}>Wasser von hier bewegen</button>}
      {tile.hot + tile.hotDirty > 0 && (
        <button onClick={() => onAct({ type: 'decontaminate', tileId: tile.id, amount: state.balance.deconCapacity })}>
          Dekontaminieren
        </button>
      )}
      {waterAmount(tile) > 0 && (
        <button onClick={() => onAct({ type: 'returnRiver', tileId: tile.id, amount: 1 })}>Ein Wasser in den Fluss</button>
      )}
      {tile.kind === 'generator' && <SyncDial grid={state.gridPhase} generator={state.generatorPhase} count={state.balance.phaseCount} />}
      {actions.map((item) => {
        const reason = explainAction(state, item.action)
        return (
          <div key={item.label} className="stack">
            <button disabled={Boolean(reason) && state.phase !== 'control' ? true : false} onClick={() => onAct(item.action)}>
              {item.label}
            </button>
            {reason && <small>{reason}</small>}
            {!reason && <small>Vorschau: Aktion ist möglich.</small>}
          </div>
        )
      })}
      <button onClick={onClose}>Schließen</button>
    </div>
  )
}
