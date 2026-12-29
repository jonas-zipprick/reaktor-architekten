import { abweichung, DEFAULT_BALANCE, mergeBalance } from './config.ts'
import { balanceFuer, schliesseAltesLegen, VERSION } from './partie.ts'
import type { Balance, GameState, Stueck } from './types.ts'

const PARTIE = 'reaktor-v7-partie'
const EINSTELLUNGEN = 'reaktor-v7-einstellungen'
const STAENDE = 'reaktor-v7-spielstaende'
const REKORDE = 'reaktor-v7-rekorde'
/** Die Einstellungen der dritten Fassung mit Ablagen. Ton, Tempo und Namen werden übernommen. */
const VORHER = 'reaktor-v6-einstellungen'
const ALT = [
  'reaktor-architekten-partie', 'reaktor-architekten-einstellungen', 'reaktor-architekten-spielstaende',
  'reaktor-v3-partie', 'reaktor-v3-einstellungen', 'reaktor-v3-spielstaende',
  'reaktor-v4-partie', 'reaktor-v4-einstellungen', 'reaktor-v4-spielstaende',
  'reaktor-v5-partie', 'reaktor-v5-spielstaende', 'reaktor-v5-rekorde', 'reaktor-v5-einstellungen',
  'reaktor-v6-partie', 'reaktor-v6-spielstaende', 'reaktor-v6-rekorde',
]

export interface Einstellungen {
  /** Nur die Werte, die im Konstruktionsbüro vom Standard abweichen. */
  balance: Partial<Balance>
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

const zahlen = (x: unknown, laenge?: number): boolean =>
  Array.isArray(x) && x.every((v) => typeof v === 'number' && Number.isFinite(v)) && (laenge === undefined || x.length === laenge)

/** Prüft fremde oder alte Daten so weit, dass die Oberfläche nicht daran zerbricht. */
export function alsPartie(x: unknown): GameState | null {
  if (!x || typeof x !== 'object') return null
  const s = x as GameState
  if (s.version !== VERSION && s.version !== 31) return null
  if (s.szenario !== 'lehre' && s.szenario !== 'zweite' && s.szenario !== 'zufall') return null
  const b = s.brett
  if (!b || typeof b.breite !== 'number' || typeof b.hoehe !== 'number' || b.breite < 3 || b.hoehe < 2) return null
  const n = b.breite * b.hoehe
  if (!Array.isArray(b.kern) || b.kern.length !== n || !Array.isArray(b.ufer) || b.ufer.length !== n) return null
  if (!Array.isArray(b.loecher) || !Array.isArray(b.endlager) || b.endlager.length !== n || !Array.isArray(b.lagerhof) || b.lagerhof.length !== n) return null
  if (!b.balken || typeof b.balken !== 'object' || !Array.isArray(b.turbinen) || !b.turbinen.every((t) => zahlen(t, 3)) || !Array.isArray(b.teile)) return null
  if (!Array.isArray(s.plaetze) || s.plaetze.length !== n) return null
  if (!s.plaetze.every((z) => z === null || (z && typeof z.teil === 'string' && typeof z.wert === 'number'))) return null
  if (!Array.isArray(s.players) || s.players.length === 0 || !s.players.every((p) => p && typeof p.name === 'string' && typeof p.rubel === 'number')) return null
  const phaseRoh = (s as { phase?: string }).phase
  const angehalten = phaseRoh === 'platzieren'
  if (!s.players[s.aktiv] || !(angehalten || phaseRoh === 'spiel' || phaseRoh === 'uebergabe' || phaseRoh === 'ende')) return null
  if (!s.kiste || typeof s.kiste.uran !== 'number' || typeof s.kiste.stab !== 'number') return null
  if (!s.stats || !Array.isArray(s.stats.schichtBuch) || typeof s.schaden !== 'number') return null
  if (!s.fluss || typeof s.fluss.gruen !== 'number') return null
  if (!s.vorrat || typeof s.vorrat.netz !== 'number' || typeof s.vorrat.verbraucher !== 'number') return null
  if (!s.lager || !Array.isArray(s.lager.frequenz) || !Array.isArray(s.lager.verbraucher) || typeof s.brennstoffRest !== 'number') return null
  if (phaseRoh === 'ende' && !s.ende) return null
  const plaetze = s.plaetze.map((z) => ohneKesselstein(z))
  const sauber: GameState = {
    ...s,
    version: VERSION,
    phase: angehalten ? 'spiel' : s.phase,
    plaetze,
    fluss: { gruen: s.fluss.gruen },
    balance: mergeBalance(s.balance, balanceFuer(s.szenario)),
    log: Array.isArray(s.log) ? s.log : [],
    kette: Array.isArray(s.kette) ? s.kette : [],
    welleWeiter: {
      wasser: Array.isArray(s.welleWeiter?.wasser) ? s.welleWeiter.wasser.filter((p) => typeof p === 'number') : [],
      frequenz: Array.isArray(s.welleWeiter?.frequenz) ? s.welleWeiter.frequenz.filter((p) => typeof p === 'number') : [],
    },
  }
  delete (sauber as { offen?: unknown }).offen
  return angehalten ? schliesseAltesLegen(sauber) : sauber
}

/** Alte Spielstände können noch schwarze Chips und schmutziges Wasser tragen. Beides gehört nicht mehr zum Spiel. */
function ohneKesselstein(z: Stueck | null): Stueck | null {
  if (!z) return null
  if ((z as { teil: string }).teil === 'schwarz') return null
  const next = { teil: z.teil, wert: z.wert, verseucht: Boolean(z.verseucht) }
  return next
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
  const neu = lies(EINSTELLUNGEN) as Partial<Einstellungen> | null
  const x = neu ?? (lies(VORHER) as Partial<Einstellungen> | null)
  return {
    balance: neu ? abweichung(mergeBalance(neu.balance)) : {},
    tempo: x?.tempo === 'flott' || x?.tempo === 'aus' ? x.tempo : 'ruhig',
    ton: x?.ton !== false,
    namen: Array.isArray(x?.namen) ? x.namen.filter((n): n is string => typeof n === 'string').slice(0, 4) : [],
    // Die vierte Fassung hat eine neue Lehranlage. Wassili erklärt sie auch denen, die die alte kannten.
    einfuehrungFertig: neu?.einfuehrungFertig === true,
  }
}

export const sichereEinstellungen = (e: Einstellungen): boolean => schreibe(EINSTELLUNGEN, e)

export const werkseinstellung = (): Partial<Balance> => abweichung(DEFAULT_BALANCE)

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
