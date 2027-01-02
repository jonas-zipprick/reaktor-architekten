import { baueBrett, plaetzeZahl } from './brett.ts'
import { LEHR_BALANCE, ZWEITE_BALANCE, mergeBalance } from './config.ts'
import { hashSeed } from './rng.ts'
import { simulationsTakt, verbraucherOrte } from './simulation.ts'
import type { Balance, GameState, Player, Result, Step, Szenario } from './types.ts'
import { cloneState, handgriffeFuer } from './zuege.ts'

export const VERSION = 33

export type { Szenario }

export interface Start {
  szenario: Szenario
  spieler: string[]
  seed: string
  balance?: Partial<Balance>
}

export const LEHR = {
  verbraucher: [0, 5, 30, 35],
  turbine: 21,
  uran: [14, 16],
  luecke: 15,
  staebe: [15, 22],
}

export const SZENARIO_NAME: Record<Szenario, string> = {
  lehre: 'Lehranlage',
  zweite: 'Zweite Anlage',
  zufall: 'Fünfjahresplan',
}

export function balanceFuer(szenario: Szenario, patch?: Partial<Balance>): Balance {
  const basis = szenario === 'lehre' ? mergeBalance(LEHR_BALANCE) : szenario === 'zweite' ? mergeBalance(ZWEITE_BALANCE) : mergeBalance({ breite: 9, hoehe: 9 })
  const b = mergeBalance(patch, basis)
  b.breite = Math.max(3, Math.min(12, Math.round(b.breite)))
  b.hoehe = Math.max(3, Math.min(12, Math.round(b.hoehe)))
  return b
}

export function neuePartie(start: Start): GameState {
  const balance = balanceFuer(start.szenario, start.balance)
  const lehre = start.szenario === 'lehre'
  const breite = balance.breite
  const hoehe = balance.hoehe
  const mitte = Math.floor(hoehe / 2) * breite + Math.floor(breite / 2)
  const turbinen = lehre ? [Math.min(mitte + breite, breite * hoehe - breite - 1)] : [mitte + breite]
  const kern = [mitte - 1, mitte, mitte + 1].filter((p) => p >= 0 && p < breite * hoehe)
  const brett = baueBrett(breite, hoehe, { kern, turbinen, endlager: [0, 1, breite], lagerhof: [breite - 2, breite - 1] })
  const plaetze: GameState['plaetze'] = Array(plaetzeZahl(brett)).fill(null)
  const kunden = lehre
    ? LEHR.verbraucher.filter((p) => p < plaetze.length)
    : [0, breite - 1, (hoehe - 1) * breite, breite * hoehe - 1]
  for (const p of kunden) plaetze[p] = { teil: 'netz', wert: balance.startVerbraucher, verseucht: false }
  if (!lehre) {
    let uran = balance.uran
    let stab = balance.staebe
    for (let p = 0; p < plaetze.length && (uran > 0 || stab > 0); p++) {
      if (plaetze[p] || brett.ufer[p] || brett.turbinen.includes(p)) continue
      if (uran > 0) {
        plaetze[p] = { teil: 'uran', wert: 1, verseucht: false }
        uran--
      } else if (stab > 0) {
        plaetze[p] = { teil: 'stab', wert: 1, verseucht: false }
        stab--
      }
    }
    const freqPlatz = brett.turbinen[0]
    if (plaetze[freqPlatz] === null) plaetze[freqPlatz] = { teil: 'elektrizitaet', wert: 1, verseucht: false }
  }
  const players: Player[] = (start.spieler.length ? start.spieler : ['Genosse']).map((name) => ({ name, rubel: balance.startkapital, strom: 0, runden: 0 }))
  const gelegtFreq = plaetze.filter((z) => z?.teil === 'elektrizitaet').length
  const gelegtKunden = plaetze.filter((z) => z?.teil === 'netz').length
  const s: GameState = {
    version: VERSION,
    seed: start.seed,
    rng: hashSeed(`${start.szenario}|${start.seed}`),
    szenario: start.szenario,
    solo: start.spieler.length <= 1,
    phase: 'spiel',
    brett,
    plaetze,
    kiste: lehre ? { uran: balance.uran, stab: balance.staebe } : { uran: 0, stab: 0 },
    fluss: { gruen: 0 },
    schaden: 0,
    vorrat: {
      netz: Math.max(0, balance.frequenzVorrat + balance.frequenzNetz - gelegtFreq),
      verbraucher: Math.max(0, balance.verbraucherVorrat + balance.verbraucherStart - gelegtKunden),
    },
    lager: { frequenz: [], verbraucher: [] },
    brennstoffRest: 0,
    players,
    aktiv: 0,
    runde: 1,
    schicht: 1,
    rundenInSchicht: 0,
    mindestRunden: balance.mindestRunden,
    handgriffe: balance.handgriffe,
    angefasst: false,
    schichtkasse: 0,
    wassili: false,
    balance,
    log: [],
    kette: [],
    stats: { strom: 0, lieferungen: 0, abbrand: 0, zerstoert: 0, anfahrRunde: 0, schichten: 1, verseucht: 0, schichtBuch: [] },
    ende: null,
    begonnen: 0,
    letzteRichtung: null,
  }
  return s
}

export function beendeWennNetzlos(s: GameState): GameState {
  if (s.phase === 'ende' || verbraucherOrte(s).length > 0 || s.stats.zerstoert === 0) return s
  const next = cloneState(s)
  if (next.rundenInSchicht > 0 || next.schichtkasse !== 0) abrechnen(next)
  next.phase = 'ende'
  next.ende = { art: 'netzlos', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
  next.log.push({ runde: next.runde, text: 'Alle Verbraucher sind zerstört. Die Partie endet und wird abgerechnet.', ton: 'info' })
  return next
}

export function mussUebergeben(s: GameState): boolean {
  return s.phase === 'spiel' && s.handgriffe <= 0 && !s.angefasst && darfUebergeben(s).ok
}

export function darfUebergeben(s: GameState): { ok: boolean; grund: string } {
  if (s.phase !== 'spiel') return { ok: false, grund: '' }
  if (s.rundenInSchicht < s.mindestRunden) {
    const fehlt = s.mindestRunden - s.rundenInSchicht
    return { ok: false, grund: fehlt === 1 ? 'Eine Runde musst du durchhalten.' : `Noch ${fehlt} Runden.` }
  }
  if (s.angefasst) return { ok: false, grund: 'Übergeben geht nur, bevor du etwas anfasst.' }
  return { ok: true, grund: '' }
}

export interface Ablauf {
  state: GameState
  steps: Step[]
}

function schluss(s: GameState, ort: number, wassili: boolean, art: 'schmelze' | 'verseucht' = 'schmelze'): void {
  const p = s.players[s.aktiv]
  const verloren = wassili ? 0 : s.schichtkasse
  const strafe = wassili ? 0 : Math.ceil((Math.max(0, p.rubel) * s.balance.kernschmelzProzent) / 100)
  if (!wassili) {
    p.rubel -= strafe
    s.stats.schichtBuch.push({ spieler: p.name, runden: s.rundenInSchicht + 1, rubel: -strafe })
  }
  s.schichtkasse = 0
  s.phase = 'ende'
  s.ende = { art, ort, spieler: wassili ? 'Genosse Wassili' : p.name, verloren, strafe, wassili, kette: s.kette.slice(-6) }
  s.log.push({ runde: s.runde, text: art === 'schmelze' ? 'Kernschmelze.' : 'Die Natur ist verseucht. Die Partie ist verloren.', ton: 'schlimm' })
}

function abschliessen(b: { state: GameState; steps: Step[]; verseucht: boolean; geschmolzen: number | null }, leise: boolean, steps: Step[]): Ablauf {
  const next = b.state
  if (b.geschmolzen !== null) {
    schluss(next, b.geschmolzen, next.wassili)
    if (!leise) b.steps.push({ titel: 'Kernschmelze', zeilen: [{ text: 'Der Kern schmilzt.', ton: 'schlimm' }], orte: [b.geschmolzen], treffer: [b.geschmolzen], nachher: cloneState(next) })
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (b.verseucht) {
    schluss(next, -1, next.wassili, 'verseucht')
    return { state: next, steps: [...steps, ...b.steps] }
  }
  next.phase = 'spiel'
  if (verbraucherOrte(next).length === 0 && next.stats.zerstoert > 0) {
    abrechnen(next)
    next.phase = 'ende'
    next.ende = { art: 'netzlos', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (next.stats.abbrand >= next.balance.brennstoff) {
    abrechnen(next)
    next.phase = 'ende'
    next.ende = { art: 'abgebrannt', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (next.wassili) {
    next.wassili = false
    next.schichtkasse = 0
    next.schicht += 1
    next.stats.schichten += 1
    next.rundenInSchicht = 0
    next.handgriffe = handgriffeFuer(next, 0)
  } else {
    next.players[next.aktiv].runden += 1
    next.rundenInSchicht += 1
    next.handgriffe = handgriffeFuer(next, next.rundenInSchicht)
  }
  next.runde += 1
  next.angefasst = false
  next.letzteRichtung = null
  return { state: next, steps: [...steps, ...b.steps] }
}

export function rundeBeenden(s: GameState, leise = false, _auto = false, wurf = true, richtung?: 'NS' | 'SN' | 'WO' | 'OW'): Ablauf {
  const b = simulationsTakt(s, { leise, wurf, richtung })
  return abschliessen(b, leise, [])
}

export function schliesseAltesLegen(s: GameState): GameState {
  return s
}

function abrechnen(s: GameState): void {
  const p = s.players[s.aktiv]
  p.rubel += s.schichtkasse
  s.stats.schichtBuch.push({ spieler: p.name, runden: s.rundenInSchicht, rubel: s.schichtkasse })
  s.log.push({ runde: s.runde, text: `${p.name} übergibt nach ${s.rundenInSchicht} Runden mit ${s.schichtkasse} Rubel.`, ton: 'info' })
  s.schichtkasse = 0
}

/** Bei der Schichtübergabe wird ein Verbraucher auf 1 oder 6 zerstört. Die anderen bleiben. */
export function pruefeVerbraucherBeiUebergabe(s: GameState): Step[] {
  const tot = verbraucherOrte(s).filter((p) => {
    const wert = s.plaetze[p]?.wert
    return wert === s.balance.minWert || wert === s.balance.maxWert
  })
  if (!tot.length) return []
  const rot: Step = {
    titel: 'Übergabe',
    zeilen: [{ text: 'Verbraucher auf 1 oder 6 werden rot.', ton: 'info' }],
    orte: tot,
    treffer: tot,
    nachher: cloneState(s),
  }
  for (const p of tot) {
    s.plaetze[p] = null
    s.stats.zerstoert++
  }
  return [
    rot,
    {
      titel: 'Übergabe',
      zeilen: [{ text: 'Verbraucher auf 1 oder 6 sind zerstört.', ton: 'info' }],
      orte: tot,
      treffer: tot,
      nachher: cloneState(s),
    },
  ]
}

export function uebergeben(s: GameState, leise = false): Result & Partial<Ablauf> {
  const darf = darfUebergeben(s)
  if (!darf.ok) return { ok: false, grund: darf.grund }
  const next = cloneState(s)
  abrechnen(next)
  const zurueck = pruefeVerbraucherBeiUebergabe(next)
  if (leise) zurueck.length = 0
  if (verbraucherOrte(next).length === 0 && next.stats.zerstoert > 0) {
    next.phase = 'ende'
    next.ende = { art: 'netzlos', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: false, kette: next.kette.slice(-6) }
    next.log.push({ runde: next.runde, text: 'Alle Verbraucher sind zerstört. Die Partie endet und wird abgerechnet.', ton: 'info' })
    return { ok: true, state: next, steps: zurueck }
  }
  if (!next.solo) {
    next.aktiv = (next.aktiv + 1) % next.players.length
    next.schicht += 1
    next.stats.schichten += 1
    next.rundenInSchicht = 0
    next.angefasst = false
    next.handgriffe = handgriffeFuer(next, 0)
    next.phase = 'uebergabe'
    return { ok: true, state: next, steps: zurueck }
  }
  next.wassili = true
  const a = rundeBeenden(next, leise, true)
  return { ok: true, state: a.state, steps: [...zurueck, ...a.steps] }
}

export function antreten(s: GameState): GameState {
  return s.phase === 'uebergabe' ? { ...s, phase: 'spiel' } : s
}

export function stilllegen(s: GameState): GameState {
  const next = cloneState(s)
  if (next.phase === 'ende') return next
  if (next.rundenInSchicht > 0 || next.schichtkasse !== 0) abrechnen(next)
  next.phase = 'ende'
  next.ende = { art: 'freiwillig', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: false, kette: next.kette.slice(-6) }
  return next
}
