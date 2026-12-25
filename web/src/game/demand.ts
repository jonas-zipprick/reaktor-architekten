import { shuffle } from './rng'
import type { Balance, DemandCard, GameState } from './types'

const TITLES = [
  'Eröffnung einer neuen Traktorenfabrik',
  'Staatlich angeordnete Festbeleuchtung',
  'Elektrifizierung eines abgelegenen Dorfes',
  'Produktionssteigerung im Stahlwerk',
  'Landesweiter Feiertag',
  'Zusatzschicht im Walzwerk',
  'Nachtbetrieb der Parteischule',
  'Probealarm mit voller Beleuchtung',
  'Neue Kühlhäuser für den Fünfjahrplan',
  'Übertragung der Maiparade',
]

export function buildDemandQueue(balance: Balance, rngState: number): { queue: DemandCard[]; state: number; level: number } {
  const levels = Math.max(1, Math.min(balance.demandLevels, balance.demandDeck.length))
  const queue: DemandCard[] = []
  let state = rngState
  for (let level = 0; level < levels; level++) {
    const values = balance.demandDeck[level] ?? []
    const mixed = shuffle(values.slice(), state)
    state = mixed.state
    mixed.items.forEach((demand, index) => {
      queue.push({
        level: level + 1,
        demand,
        title: TITLES[(level * 3 + index) % TITLES.length],
      })
    })
  }
  return { queue, state, level: 1 }
}

export function drawDemand(state: GameState): DemandCard {
  if (state.demandQueue.length === 0) {
    const last = state.balance.demandDeck[state.balance.demandDeck.length - 1] ?? [3]
    const mixed = shuffle(last.slice(), state.rngState)
    state.rngState = mixed.state
    state.demandQueue = mixed.items.map((demand, index) => ({
      level: state.balance.demandLevels,
      demand,
      title: TITLES[index % TITLES.length],
    }))
    state.demandLevel = state.balance.demandLevels
  }
  const card = state.demandQueue.shift()
  if (!card) return { level: 1, demand: 0, title: 'Keine Bedarfsmeldung' }
  state.demandLevel = card.level
  return card
}

export function effectiveDemand(state: GameState): number {
  const base = state.currentDemand?.demand ?? 0
  const adjusted = Math.max(0, base + state.roundDemandAdjust)
  if (state.demandFactor !== 1) return Math.ceil(adjusted * state.demandFactor)
  return adjusted
}

export function voltageLimits(state: GameState): { min: number; max: number } {
  if (state.wideLimits) return { min: -state.balance.wideLimit, max: state.balance.wideLimit }
  return { min: state.balance.voltageMin, max: state.balance.voltageMax }
}

export function predictedVoltage(state: GameState, feed: number): number {
  if (!state.mechanics.demand || !state.demandActive) return state.gridVoltage
  return state.gridVoltage + feed - effectiveDemand(state)
}

export function envStageFor(hot: number, balance: Balance): number {
  if (hot >= balance.envLimit4) return 4
  if (hot >= balance.envLimit3) return 3
  if (hot >= balance.envLimit2) return 2
  if (hot >= balance.envLimit1) return 1
  return 0
}

export const ENV_TEXT = [
  'Unauffällig',
  'Erhöhte Messwerte. Die Fische wirken nachdenklich.',
  'Fischsterben. Der Fluss meldet Planerfüllung, nur anders.',
  'Internationale Aufmerksamkeit. Die Delegation bringt eigene Messgeräte mit.',
  'Evakuierung. Das Protokoll spricht von einer Übung.',
]
