import { LEHR_TEILE, ZWEITE_TEILE, baueBrett, netzOrte, offeneNachbarn, ortVon, plaetzeZahl, seiteVon, zufallsTeile } from './brett.ts'
import { DEFAULT_BALANCE, LEHR_BALANCE, ZWEITE_BALANCE, mergeBalance } from './config.ts'
import { hashSeed, nextInt } from './rng.ts'
import { legeEindeutige, legeOffen, rundenEndeA, rundenEndeB, verbraucherOrte } from './runde.ts'
import type { Balance, GameState, Player, Result, Step, Stueck, Szenario, TeilLage } from './types.ts'
import { cloneState, frequenzBeimLegen, handgriffeFuer } from './zuege.ts'

export const VERSION = 30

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
 * Lehranlage: Startbrett. Uran mit einer Lücke dazwischen, der Stab in der Lücke
 * und der zweite Stab auf einem ruhigen Platz. Stäbe beginnen auf 1.
 */
export const LEHR = {
  wasser: [13, 14, 15, 21],
  /** Turbinenplatz, auf den der erste Frequenzwürfel gehört. Zu Beginn liegt dort keiner. */
  elektrizitaet: 16,
  frequenzNetz: [] as number[],
  /** Verbraucher, jeder über eine Frequenzkette von der Turbine erreichbar, auf mehr als einem Weg. */
  verbraucher: [2, 7, 25, 35],
  uran: [20, 18],
  luecke: 19,
  staebe: [19, 23],
}

/** Feste Startlage der Zweiten Anlage. */
export const ZWEITE = {
  frequenzNetz: [22],
  verbraucher: [3, 4, 5, 14],
  elektrizitaet: 22,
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

const freq = (wert: number): Stueck => ({ teil: 'elektrizitaet', wert, verseucht: false })
const verbraucher = (wert: number): Stueck => ({ teil: 'netz', wert, verseucht: false })

/**
 * Uran und Stäbe des Szenarios liegen schon zu Beginn auf dem Brett, Uran mit 1, Stäbe auf 1.
 * Frequenzwürfel und weitere Verbraucher aus dem Vorrat bleiben im Vorrat.
 */
function legeStartlager(plaetze: (Stueck | null)[], brett: GameState['brett'], szenario: Szenario, balance: Balance): void {
  let uran = balance.uran
  let stab = balance.staebe
  const nimm = (p: number, teil: 'uran' | 'stab') => {
    if (p < 0 || p >= plaetze.length || plaetze[p]) return
    if (teil === 'uran') {
      if (uran <= 0) return
      uran -= 1
    } else {
      if (stab <= 0) return
      stab -= 1
    }
    plaetze[p] = { teil, wert: 1, verseucht: false }
  }
  if (szenario === 'lehre') {
    for (const p of LEHR.uran) nimm(p, 'uran')
    for (const p of LEHR.staebe) nimm(p, 'stab')
  } else {
    const hof = brett.teile.find((l) => seiteVon(l)?.lagerhof)
    if (hof) {
      const muster: [number, 'uran' | 'stab'][] = [[0, 'uran'], [1, 'stab'], [4, 'uran'], [3, 'stab'], [2, 'stab']]
      for (const [l, teil] of muster) nimm(ortVon(brett.breite, hof, l), teil)
    }
  }
  const ecken = new Set(brett.turbinen.flat())
  const ruhig = (p: number) => !plaetze[p] && !brett.kern[p] && !ecken.has(p) && !brett.ufer[p]
  for (let p = 0; p < plaetzeZahl(brett) && uran > 0; p++) {
    if (!ruhig(p) || offeneNachbarn(brett, p).some((q) => plaetze[q]?.teil === 'uran')) continue
    nimm(p, 'uran')
  }
  for (let p = 0; p < plaetzeZahl(brett) && stab > 0; p++) if (ruhig(p)) nimm(p, 'stab')
  for (let p = 0; p < plaetzeZahl(brett) && (uran > 0 || stab > 0); p++) {
    if (plaetze[p]) continue
    if (uran > 0) nimm(p, 'uran')
    else nimm(p, 'stab')
  }
}

/** Verbraucher und eine Frequenz an einer Turbine, noch nicht miteinander verbunden. */
function legeStartnetz(
  plaetze: (Stueck | null)[],
  brett: GameState['brett'],
  teile: TeilLage[],
  szenario: Szenario,
  holder: { rng: number },
  startVerbraucher: number,
  minWert: number,
): void {
  const fest = szenario === 'lehre' ? { freq: LEHR.frequenzNetz, kunden: LEHR.verbraucher } : szenario === 'zweite' ? { freq: ZWEITE.frequenzNetz, kunden: ZWEITE.verbraucher } : null
  const setzen = (p: number) => {
    if (plaetze[p]) return
    plaetze[p] = freq(minWert)
    plaetze[p]!.wert = frequenzBeimLegen(brett, plaetze, p, minWert)
  }
  if (fest) {
    for (const p of fest.kunden) if (!plaetze[p]) plaetze[p] = verbraucher(startVerbraucher)
    for (const p of fest.freq) setzen(p)
    return
  }
  const netz = netzOrte(teile, brett.breite)
  const kunden = netz.slice(0, 4)
  for (const p of kunden) if (!plaetze[p]) plaetze[p] = verbraucher(startVerbraucher)
  const kandidaten = brett.turbinen.flat().filter((p) => !plaetze[p] && !kunden.some((k) => offeneNachbarn(brett, k).includes(p) || k === p))
  const wahl = kandidaten.length ? kandidaten[nextInt(holder, kandidaten.length)] : brett.turbinen.flat().find((p) => !plaetze[p])
  if (wahl !== undefined) setzen(wahl)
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
  legeStartnetz(plaetze, brett, teile, start.szenario, holder, balance.startVerbraucher, balance.minWert)
  if (lehre && !start.teile) {
    for (const p of LEHR.wasser) if (!plaetze[p]) plaetze[p] = { teil: 'wasser', wert: 1, verseucht: false }
  }
  legeStartlager(plaetze, brett, start.szenario, balance)
  const frequenzGelegt = plaetze.filter((z) => z?.teil === 'elektrizitaet').length
  const verbraucherGelegt = plaetze.filter((z) => z?.teil === 'netz').length
  const solo = start.spieler.length <= 1
  const players: Player[] = (start.spieler.length ? start.spieler : ['Genosse']).map((name) => ({ name, rubel: balance.startkapital, strom: 0, runden: 0 }))
  const s: GameState = {
    version: VERSION,
    seed: start.seed,
    rng: holder.rng,
    szenario: start.szenario,
    solo,
    phase: 'spiel',
    brett,
    plaetze,
    kiste: { uran: 0, stab: 0 },
    fluss: { schwarz: balance.flussStart, gruen: 0 },
    schaden: 0,
    vorrat: { netz: Math.max(0, balance.frequenzVorrat + balance.frequenzNetz - frequenzGelegt), verbraucher: Math.max(0, balance.verbraucherVorrat + balance.verbraucherStart - verbraucherGelegt) },
    lager: { frequenz: [], verbraucher: [] },
    brennstoffRest: 0,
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
    stats: { strom: 0, lieferungen: 0, abbrand: 0, zerstoert: 0, anfahrRunde: 0, schichten: 1, verseucht: 0, schichtBuch: [] },
    ende: null,
    begonnen: 0,
  }
  return s
}

/** Sind alle Verbraucher zerstört, endet die Partie und wird ohne Strafe abgerechnet. */
export function beendeWennNetzlos(s: GameState): GameState {
  if (s.phase === 'ende' || verbraucherOrte(s).length > 0 || s.stats.zerstoert === 0) return s
  const next = cloneState(s)
  if (next.rundenInSchicht > 0 || next.schichtkasse !== 0) abrechnen(next)
  next.phase = 'ende'
  next.offen = []
  next.ende = { art: 'netzlos', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
  next.log.push({ runde: next.runde, text: 'Alle Verbraucher sind zerstört. Die Partie endet und wird abgerechnet.', ton: 'info' })
  return next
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
    zeilen: [{ text: `${s.balance.schadenGrenze} Schadensmarker. Der Kern schmilzt.`, ton: 'schlimm' }],
    orte: [ort],
    treffer: [ort],
    nachher: cloneState(s),
  }
}

/** Beendet das Rundenende nach dem Legen: Teil B und die nächste Runde. */
function abschliessen(s: GameState, leise: boolean, steps: Step[], wurf: boolean): Ablauf {
  const b = rundenEndeB(s, leise, wurf)
  const next = b.state
  if (b.geschmolzen !== null) {
    schluss(next, b.geschmolzen, next.wassili)
    if (!leise) b.steps.push(schmelzSchritt(next, b.geschmolzen))
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (b.verseucht) {
    schluss(next, -1, next.wassili, 'verseucht')
    return { state: next, steps: [...steps, ...b.steps] }
  }
  next.phase = 'spiel'
  if (verbraucherOrte(next).length === 0 && next.stats.zerstoert > 0) {
    next.players[next.aktiv].runden += next.wassili ? 0 : 1
    if (next.wassili) next.schichtkasse = 0
    else next.rundenInSchicht += 1
    abrechnen(next)
    next.phase = 'ende'
    next.ende = { art: 'netzlos', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
    next.log.push({ runde: next.runde, text: 'Alle Verbraucher sind zerstört. Die Partie endet und wird abgerechnet.', ton: 'info' })
    if (!leise) b.steps.push({ titel: 'Kein Verbraucher mehr', zeilen: [{ text: 'Alle Verbraucher sind zerstört. Die Partie endet und wird normal abgerechnet.', ton: 'info' }], orte: [], treffer: [], nachher: cloneState(next) })
    return { state: next, steps: [...steps, ...b.steps] }
  }
  if (next.stats.abbrand >= next.balance.brennstoff) {
    next.players[next.aktiv].runden += next.wassili ? 0 : 1
    if (next.wassili) next.schichtkasse = 0
    else next.rundenInSchicht += 1
    abrechnen(next)
    next.phase = 'ende'
    next.ende = { art: 'abgebrannt', ort: -1, spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: next.wassili, kette: next.kette.slice(-6) }
    next.log.push({ runde: next.runde, text: 'Der Brennstoff ist abgebrannt. Das Werk fährt herunter, es wird abgerechnet.', ton: 'info' })
    if (!leise) b.steps.push({ titel: 'Brennstoff abgebrannt', zeilen: [{ text: 'Der Brennstoff ist verbraucht. Das Werk fährt herunter, es wird abgerechnet.', ton: 'info' }], orte: [], treffer: [], nachher: cloneState(next) })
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
  legeEindeutige(s, auto)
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
  const a = rundenEndeA(s, leise, wurf)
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
