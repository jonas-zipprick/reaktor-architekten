import { LEHR_TEILE, ZWEITE_TEILE, baueBrett, netzOrte, plaetzeZahl, trafoOrte, zufallsTeile } from './brett.ts'
import { DEFAULT_BALANCE, LEHR_BALANCE, ZWEITE_BALANCE, mergeBalance } from './config.ts'
import { hashSeed } from './rng.ts'
import { legeEindeutige, legeOffen, rundenEndeA, rundenEndeB, verbraucherWuerfeln } from './runde.ts'
import type { Balance, GameState, Player, Result, Step, Stueck, Szenario, TeilLage } from './types.ts'
import { cloneState, handgriffeFuer } from './zuege.ts'

export const VERSION = 21

export type { Szenario }

export interface Start {
  szenario: Szenario
  spieler: string[]
  seed: string
  /** Abweichungen vom Standard, z. B. aus dem Konstruktionsbüro. */
  balance?: Partial<Balance>
  /** Feste Teile statt Ziehung, für Tests. */
  teile?: TeilLage[]
}

/**
 * Lehranlage: Plätze der Startwürfel, das Lager, das Wassili im Endlager angelegt hat,
 * und die zwei Plätze im Kern, auf die Wassili das Uran legen lässt.
 */
export const LEHR = {
  wasser: [13, 14, 15, 21],
  elektrizitaet: 16,
  /** In dieser Reihenfolge holt Wassili das Uran, damit das letzte zwischen beiden Stäben liegen bleibt. */
  lagerUran: [2, 7, 0],
  lagerStaebe: [1, 6],
  uran: [20, 18],
  luecke: 19,
}

export const SZENARIO_NAME: Record<Szenario, string> = {
  lehre: 'Lehranlage',
  zweite: 'Zweite Anlage',
  zufall: 'Fünfjahresplan',
}

export function balanceFuer(szenario: Szenario, patch?: Partial<Balance>): Balance {
  const basis = szenario === 'lehre' ? mergeBalance(LEHR_BALANCE) : szenario === 'zweite' ? mergeBalance(ZWEITE_BALANCE) : DEFAULT_BALANCE
  return mergeBalance(patch, basis)
}

export function neuePartie(start: Start): GameState {
  const balance = balanceFuer(start.szenario, start.balance)
  const holder = { rng: hashSeed(`${start.szenario}|${start.seed}`) }
  const lehre = start.szenario === 'lehre'
  const teile = start.teile ?? (lehre ? LEHR_TEILE : start.szenario === 'zweite' ? ZWEITE_TEILE : zufallsTeile(holder))
  const spalten = Math.max(...teile.map((t) => t.x)) + 1
  const reihen = Math.max(...teile.map((t) => t.y)) + 1
  const brett = baueBrett(spalten, reihen, teile)
  const plaetze: (Stueck | null)[] = Array(plaetzeZahl(brett)).fill(null)
  for (const t of trafoOrte(teile, brett.breite)) plaetze[t] = { teil: 'trafo', wert: 0, verseucht: false }
  netzOrte(teile, brett.breite).forEach((p, i) => (plaetze[p] = { teil: 'netz', wert: i, verseucht: false }))
  const vorbereitet = lehre && !start.teile
  if (vorbereitet) {
    for (const p of LEHR.wasser) plaetze[p] = { teil: 'wasser', wert: 1, verseucht: false }
    plaetze[LEHR.elektrizitaet] = { teil: 'elektrizitaet', wert: 1, verseucht: false }
    for (const p of LEHR.lagerUran.slice(0, balance.uran)) plaetze[p] = { teil: 'uran', wert: 1, verseucht: false }
    for (const p of LEHR.lagerStaebe.slice(0, balance.staebe)) plaetze[p] = { teil: 'stab', wert: 1, verseucht: false }
  }
  const solo = start.spieler.length <= 1
  const players: Player[] = (start.spieler.length ? start.spieler : ['Genosse']).map((name) => ({ name, rubel: balance.startkapital, strom: 0, runden: 0 }))
  const s: GameState = {
    version: VERSION,
    seed: start.seed,
    rng: holder.rng,
    szenario: start.szenario,
    solo,
    phase: vorbereitet ? 'spiel' : 'aufbau',
    brett,
    plaetze,
    kiste: vorbereitet ? { uran: 0, stab: 0 } : { uran: balance.uran, stab: balance.staebe },
    fluss: { schwarz: balance.flussStart, gruen: 0 },
    verbraucher: [],
    netzlast: balance.startNetzlast,
    amNetz: [],
    offen: [],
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
    stats: { strom: 0, lieferungen: 0, ueberspannung: 0, blackout: 0, spaltprodukte: 0, kabelbrand: 0, flussStrafen: 0, anfahrRunde: 0, schichten: 1, verseucht: 0, schichtBuch: [] },
    ende: null,
    begonnen: 0,
  }
  verbraucherWuerfeln(s)
  return s
}

/** Das Lager ist angelegt, die erste Runde beginnt. */
export function aufbauFertig(s: GameState): Result {
  if (s.phase !== 'aufbau') return { ok: false, grund: 'Das Lager ist schon angelegt.' }
  if (s.kiste.uran > 0 || s.kiste.stab > 0) {
    const fehlt = [s.kiste.uran ? `${s.kiste.uran} Uran` : '', s.kiste.stab ? `${s.kiste.stab} ${s.kiste.stab === 1 ? 'Stab' : 'Stäbe'}` : ''].filter(Boolean).join(' und ')
    return { ok: false, grund: `Erst muss alles aufs Brett: noch ${fehlt}.` }
  }
  const next = cloneState(s)
  next.phase = 'spiel'
  next.log.push({ runde: 1, text: 'Das Lager ist angelegt. Die erste Schicht beginnt.', ton: 'info' })
  return { ok: true, state: next }
}

/** Kein Handgriff mehr übrig und nichts angefasst: Die Schicht ist vorbei. */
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
  s.offen = []
  s.phase = 'ende'
  s.ende = { art, ort, spieler: wassili ? 'Genosse Wassili' : p.name, verloren, strafe, wassili, kette: s.kette.slice(-6) }
  s.log.push({ runde: s.runde, text: art === 'schmelze' ? 'Kernschmelze.' : 'Die Natur ist verseucht. Die Partie ist verloren.', ton: 'schlimm' })
}

function schmelzSchritt(s: GameState, ort: number): Step {
  return {
    titel: 'Kernschmelze',
    zeilen: [{ text: 'Kein freier Platz mehr neben dem Uran. Der Kern schmilzt.', ton: 'schlimm' }],
    orte: [ort],
    treffer: [ort],
    nachher: cloneState(s),
  }
}

/** Beendet das Rundenende nach dem Legen: Teil B und die nächste Runde. */
function abschliessen(s: GameState, leise: boolean, steps: Step[], wurf: boolean): Ablauf {
  const b = rundenEndeB(s, leise, wurf)
  const next = b.state
  if (b.verseucht) {
    schluss(next, -1, next.wassili, 'verseucht')
    return { state: next, steps: [...steps, ...b.steps] }
  }
  next.phase = 'spiel'
  if (next.stats.spaltprodukte >= next.balance.brennstoff) {
    next.players[next.aktiv].runden += next.wassili ? 0 : 1
    if (next.wassili) next.schichtkasse = 0
    else next.rundenInSchicht += 1
    abrechnen(next)
    next.phase = 'ende'
    next.ende = { art: 'abgebrannt', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
    next.log.push({ runde: next.runde, text: 'Der Brennstoff ist abgebrannt. Das Werk fährt herunter, es wird abgerechnet.', ton: 'info' })
    if (!leise) b.steps.push({ titel: 'Brennstoff abgebrannt', zeilen: [{ text: 'Das letzte Spaltprodukt ist gefallen. Das Werk fährt herunter, es wird abgerechnet.', ton: 'info' }], orte: [], treffer: [], nachher: cloneState(next) })
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (next.wassili) {
    next.wassili = false
    next.schichtkasse = 0
    neueSchicht(next)
  } else {
    next.players[next.aktiv].runden += 1
    next.rundenInSchicht += 1
    next.handgriffe = handgriffeFuer(next, next.rundenInSchicht)
  }
  next.runde += 1
  next.angefasst = false
  return { state: next, steps: [...steps, ...b.steps] }
}

/** Legt, was eindeutig ist, und fragt sonst. auto: alles selbst legen (Bots, Wassili, Simulation). */
function weiterLegen(s: GameState, leise: boolean, auto: boolean, steps: Step[], wurf = true): Ablauf {
  const vorher = s.offen.length
  const ort = legeEindeutige(s, auto)
  if (ort !== null) {
    schluss(s, ort, s.wassili)
    if (!leise) steps.push(schmelzSchritt(s, ort))
    return { state: s, steps }
  }
  if (s.offen.length > 0) {
    s.phase = 'platzieren'
    if (!leise && vorher > s.offen.length) steps.push({ titel: 'Legen', zeilen: [{ text: 'Was nur einen Platz hatte, liegt.', ton: 'info' }], orte: [], treffer: [], nachher: cloneState(s) })
    return { state: s, steps }
  }
  if (!leise && vorher > 0) steps.push({ titel: 'Legen', zeilen: [{ text: 'Alles Herabgefallene liegt.', ton: 'info' }], orte: [], treffer: [], nachher: cloneState(s) })
  return abschliessen(s, leise, steps, wurf)
}

/**
 * „Runde beenden“. Muss etwas gelegt werden und gibt es mehrere Plätze, steht die Partie danach in der Phase „platzieren“.
 * wurf = false: ohne den Münzwurf der Natur, für Vorschau und Bots.
 */
export function rundeBeenden(s: GameState, leise = false, auto = false, wurf = true): Ablauf {
  const a = rundenEndeA(s, leise)
  return weiterLegen(a.state, leise, auto || a.state.wassili, a.steps, wurf)
}

/** Legt den ersten offenen Chip auf den gewählten Platz und läuft weiter. */
export function platziere(s: GameState, platz: number, leise = false): Result & Partial<Ablauf> {
  if (s.phase !== 'platzieren') return { ok: false, grund: 'Gerade fällt nichts herab.' }
  const next = cloneState(s)
  const r = legeOffen(next, platz)
  if (!r.ok) return { ok: false, grund: r.grund ?? 'Geht nicht.' }
  const a = weiterLegen(next, leise, false, [])
  return { ok: true, ...a }
}

function abrechnen(s: GameState): void {
  const p = s.players[s.aktiv]
  p.rubel += s.schichtkasse
  s.stats.schichtBuch.push({ spieler: p.name, runden: s.rundenInSchicht, rubel: s.schichtkasse })
  s.log.push({ runde: s.runde, text: `${p.name} übergibt nach ${s.rundenInSchicht} Runden mit ${s.schichtkasse} Rubel.`, ton: 'info' })
  s.schichtkasse = 0
}

function neueSchicht(s: GameState): void {
  s.schicht += 1
  s.stats.schichten += 1
  s.rundenInSchicht = 0
  s.mindestRunden = s.balance.mindestRunden
  s.angefasst = false
  s.handgriffe = handgriffeFuer(s, 0)
}

/** Übergabe. Solo spielt Genosse Wassili eine Runde, ohne etwas anzufassen. Was er dabei verdient, behält er. */
export function uebergeben(s: GameState, leise = false): Result & Partial<Ablauf> {
  const darf = darfUebergeben(s)
  if (!darf.ok) return { ok: false, grund: darf.grund }
  const next = cloneState(s)
  abrechnen(next)
  if (!next.solo) {
    next.aktiv = (next.aktiv + 1) % next.players.length
    neueSchicht(next)
    next.phase = 'uebergabe'
    return { ok: true, state: next, steps: [] }
  }
  next.wassili = true
  const a = rundeBeenden(next, leise, true)
  return { ok: true, ...a }
}

export function antreten(s: GameState): GameState {
  return s.phase === 'uebergabe' ? { ...s, phase: 'spiel' } : s
}

export function stilllegen(s: GameState): GameState {
  const next = cloneState(s)
  if (next.phase === 'ende') return next
  if (next.rundenInSchicht > 0 || next.schichtkasse !== 0) abrechnen(next)
  next.phase = 'ende'
  next.offen = []
  next.ende = { art: 'freiwillig', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: false, kette: next.kette.slice(-6) }
  return next
}
