import { VERSION } from './ablauf.ts'
import { cloneBalance, DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance, mergeMechanics } from './config.ts'
import { CARD_INFO } from './karten.ts'
import { KERN, TILE_INFO } from './tiles.ts'
import type { Balance, GameState, Mechanics } from './types.ts'

const PARTIE = 'reaktor-v5-partie'
const EINSTELLUNGEN = 'reaktor-v5-einstellungen'
const STAENDE = 'reaktor-v5-spielstaende'
const REKORDE = 'reaktor-v5-rekorde'
const ALT = ['reaktor-architekten-partie', 'reaktor-architekten-einstellungen', 'reaktor-architekten-spielstaende', 'reaktor-v3-partie', 'reaktor-v3-einstellungen', 'reaktor-v3-spielstaende', 'reaktor-v4-partie', 'reaktor-v4-einstellungen', 'reaktor-v4-spielstaende']

export interface Einstellungen {
  balance: Balance
  mechanics: Mechanics
  tempo: 'ruhig' | 'flott' | 'aus'
  ton: boolean
  namen: string[]
  einfuehrungFertig: boolean
}

export interface Rekord {
  name: string
  rubel: number
  runden: number
  szenario: string
}

/** Die Werkskammer hatte erst 5, dann 6 Wärmeplätze. Wer sie nicht selbst verstellt hat, bekommt das neue Gitter. */
function alteKammer(balance: Balance, roh: unknown): Balance {
  const plaetze = roh && typeof roh === 'object' ? (roh as { plaetze?: { kammer?: unknown } }).plaetze : undefined
  if (plaetze?.kammer !== 5 && plaetze?.kammer !== 6) return balance
  const andereWieWerk = (Object.keys(DEFAULT_BALANCE.plaetze) as (keyof Balance['plaetze'])[])
    .every((k) => k === 'kammer' || balance.plaetze[k] === DEFAULT_BALANCE.plaetze[k])
  if (andereWieWerk) balance.plaetze.kammer = DEFAULT_BALANCE.plaetze.kammer
  return balance
}

/** Der Fünfjahresplan hatte 9 gezogene Felder, weil die Trommel fest dazugehörte. */
function alteZusatzfelder(balance: Balance, roh: unknown): Balance {
  const wert = roh && typeof roh === 'object' ? (roh as { zusatzfelder?: unknown }).zusatzfelder : undefined
  if (wert === 9) balance.zusatzfelder = DEFAULT_BALANCE.zusatzfelder
  return balance
}

/** Zwei ruhige Nächte waren die Werkzahl, solange Trommel und Becken mit im Stapel lagen. */
function alteRuhe(balance: Balance, roh: unknown): Balance {
  const wert = roh && typeof roh === 'object' ? (roh as { ruheKarten?: unknown }).ruheKarten : undefined
  if (wert === 2) balance.ruheKarten = DEFAULT_BALANCE.ruheKarten
  return balance
}

function lies(key: string): unknown {
  try {
    const text = localStorage.getItem(key)
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

function schreibe(key: string, wert: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(wert))
    return true
  } catch {
    return false
  }
}

export function raeumeAltesAuf(): void {
  try {
    for (const key of ALT) localStorage.removeItem(key)
  } catch {
    // Ohne Speicherzugriff läuft das Spiel trotzdem, nur ohne Fortsetzen.
  }
}

/** Prüft fremde oder alte Daten so weit, dass die Oberfläche nicht daran zerbricht. */
export function alsPartie(x: unknown): GameState | null {
  if (!x || typeof x !== 'object') return null
  const s = x as GameState
  if (s.version !== VERSION) return null
  if (!Array.isArray(s.tiles) || !Array.isArray(s.players) || s.players.length === 0) return null
  if (!s.tiles.every((t) => t && typeof t.id === 'string' && t.kind in TILE_INFO && t.chips && typeof t.chips === 'object')) return null
  if (!KERN.every((k) => s.tiles.some((t) => t.kind === k))) return null
  if (!s.players.every((p) => p && typeof p.name === 'string' && typeof p.rubel === 'number' && Array.isArray(p.hand))) return null
  if (!s.players[s.aktiv] || !['spiel', 'uebergabe', 'ende'].includes(s.phase)) return null
  if (!s.stats || !Array.isArray(s.stats.schichtBuch) || !Array.isArray(s.bedarf) || !Array.isArray(s.verschleissStapel)) return null
  if (!s.tiles.filter((t) => t.kind === 'kammer').every((t) => Array.isArray(t.gitter))) return null
  if (s.phase === 'ende' && !s.ende) return null
  return {
    ...s,
    balance: alteRuhe(alteZusatzfelder(alteKammer(mergeBalance(s.balance), s.balance), s.balance), s.balance),
    mechanics: mergeMechanics(s.mechanics),
    players: s.players.map((p) => ({ ...p, hand: p.hand.filter((c) => c in CARD_INFO) })),
    log: Array.isArray(s.log) ? s.log : [],
    kette: Array.isArray(s.kette) ? s.kette : [],
    kartenStapel: Array.isArray(s.kartenStapel) ? s.kartenStapel.filter((c) => c in CARD_INFO) : [],
    bedarfStapel: Array.isArray(s.bedarfStapel) ? s.bedarfStapel : [],
  }
}

export const ladePartie = (): GameState | null => alsPartie(lies(PARTIE))

export function sicherePartie(s: GameState | null): void {
  try {
    if (!s) localStorage.removeItem(PARTIE)
    else schreibe(PARTIE, { ...s, log: s.log.slice(-160) })
  } catch {
    // siehe raeumeAltesAuf
  }
}

export function ladeEinstellungen(): Einstellungen {
  const x = lies(EINSTELLUNGEN) as Partial<Einstellungen> | null
  return {
    balance: alteRuhe(alteZusatzfelder(alteKammer(mergeBalance(x?.balance), x?.balance), x?.balance), x?.balance),
    mechanics: mergeMechanics(x?.mechanics),
    tempo: x?.tempo === 'flott' || x?.tempo === 'aus' ? x.tempo : 'ruhig',
    ton: x?.ton !== false,
    namen: Array.isArray(x?.namen) ? x.namen.filter((n): n is string => typeof n === 'string').slice(0, 4) : [],
    einfuehrungFertig: x?.einfuehrungFertig === true,
  }
}

export const sichereEinstellungen = (e: Einstellungen): boolean => schreibe(EINSTELLUNGEN, e)

export const werkseinstellung = (): { balance: Balance; mechanics: Mechanics } => ({
  balance: cloneBalance(DEFAULT_BALANCE),
  mechanics: { ...DEFAULT_MECHANICS },
})

export interface Spielstand {
  name: string
  wann: number
  state: GameState
}

export function ladeStaende(): Spielstand[] {
  const x = lies(STAENDE)
  if (!Array.isArray(x)) return []
  return x.flatMap((e): Spielstand[] => {
    const state = alsPartie((e as Spielstand | null)?.state)
    return state ? [{ name: String((e as Spielstand).name), wann: Number((e as Spielstand).wann) || 0, state }] : []
  })
}

export const sichereStaende = (staende: Spielstand[]): boolean => schreibe(STAENDE, staende.slice(0, 20))

export function ladeRekorde(): Rekord[] {
  const x = lies(REKORDE)
  return Array.isArray(x) ? (x.filter((r) => r && typeof r.rubel === 'number' && typeof r.name === 'string') as Rekord[]) : []
}

/** Trägt ein Solo-Ergebnis ein und meldet, ob es das beste bisher ist. */
export function trageRekordEin(r: Rekord): boolean {
  const alle = ladeRekorde()
  const bisher = Math.max(-Infinity, ...alle.filter((a) => a.szenario === r.szenario).map((a) => a.rubel))
  schreibe(REKORDE, [...alle, r].sort((a, b) => b.rubel - a.rubel).slice(0, 20))
  return r.rubel > bisher
}
