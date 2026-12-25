import { cloneBalance, DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance } from './config'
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
  if (!saved) return null
  try {
    return migrateState(saved)
  } catch {
    return null
  }
}

export function saveCurrent(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state))
  } catch {
    /* Ein voller oder gesperrter Speicher darf die laufende Anzeige nicht abbrechen. */
  }
}

export function clearCurrent(): void {
  localStorage.removeItem(SAVE_KEY)
}

export function loadSettings(): SavedSettings {
  const fallback = { balance: cloneBalance(DEFAULT_BALANCE), mechanics: { ...DEFAULT_MECHANICS } }
  const saved = readJson<SavedSettings>(SETTINGS_KEY)
  if (!saved || typeof saved !== 'object') return fallback
  try {
    const balancePatch = saved.balance && typeof saved.balance === 'object' ? saved.balance : undefined
    const mechanicsPatch = saved.mechanics && typeof saved.mechanics === 'object' ? saved.mechanics : undefined
    return {
      balance: mergeBalance(DEFAULT_BALANCE, balancePatch),
      mechanics: { ...DEFAULT_MECHANICS, ...mechanicsPatch },
    }
  } catch {
    return fallback
  }
}

export function saveSettings(settings: SavedSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* Einstellungen sind optional. */
  }
}

export function loadSlots(): SaveSlot[] {
  const saved = readJson<SaveSlot[]>(SLOTS_KEY)
  if (!Array.isArray(saved)) return []
  const slots: SaveSlot[] = []
  for (const slot of saved) {
    if (!slot || typeof slot !== 'object') continue
    try {
      slots.push({ ...slot, state: migrateState(slot.state) })
    } catch {
      /* Einen kaputten Spielstand überspringen, statt das Menü zu leeren. */
    }
  }
  return slots
}

export function saveSlots(slots: SaveSlot[]): void {
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots))
  } catch {
    /* Spielstände sind optional. */
  }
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
