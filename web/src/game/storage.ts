import { cloneBalance, DEFAULT_BALANCE, DEFAULT_MECHANICS } from './config'
import { migrateState } from './migrate'
import type { Balance, GameState, Mechanics } from './types'

const SAVE_KEY = 'reaktor-architekten-partie'
const SETTINGS_KEY = 'reaktor-architekten-einstellungen'
const SLOTS_KEY = 'reaktor-architekten-spielstaende'

export interface SavedSettings {
  balance: Balance
  mechanics: Mechanics
}

export interface SaveSlot {
  id: string
  name: string
  savedAt: number
  state: GameState
}

export function loadCurrent(): GameState | null {
  const saved = readJson<GameState>(SAVE_KEY)
  return saved ? migrateState(saved) : null
}

export function saveCurrent(state: GameState): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state))
}

export function clearCurrent(): void {
  localStorage.removeItem(SAVE_KEY)
}

export function loadSettings(): SavedSettings {
  const saved = readJson<SavedSettings>(SETTINGS_KEY)
  if (!saved) return { balance: cloneBalance(DEFAULT_BALANCE), mechanics: { ...DEFAULT_MECHANICS } }
  return {
    balance: { ...cloneBalance(DEFAULT_BALANCE), ...saved.balance, pool: { ...DEFAULT_BALANCE.pool, ...saved.balance.pool } },
    mechanics: { ...DEFAULT_MECHANICS, ...saved.mechanics },
  }
}

export function saveSettings(settings: SavedSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadSlots(): SaveSlot[] {
  return (readJson<SaveSlot[]>(SLOTS_KEY) ?? []).map((slot) => ({ ...slot, state: migrateState(slot.state) }))
}

export function saveSlots(slots: SaveSlot[]): void {
  localStorage.setItem(SLOTS_KEY, JSON.stringify(slots))
}

export function exportState(state: GameState): string {
  return JSON.stringify(state, null, 2)
}

export function importState(raw: string): GameState {
  const parsed = JSON.parse(raw) as GameState
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tiles) || !Array.isArray(parsed.players)) {
    throw new Error('Die Datei ist kein Spielstand von Reaktor-Architekten.')
  }
  return migrateState(parsed)
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
