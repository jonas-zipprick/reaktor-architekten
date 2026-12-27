import { alle, amNetz, benennen, cloneState, feld, freiWasser, handgriffeFuer, n } from './anlage.ts'
import { DEFAULT_BALANCE, DEFAULT_MECHANICS, cloneBalance } from './config.ts'
import { CARD_INFO } from './karten.ts'
import { koppeln } from './moves.ts'
import { leereKammer } from './gitter.ts'
import { gleicheWuerfe, legeWasserChip } from './wasser.ts'
import { hashSeed, nextInt, shuffled } from './rng.ts'
import { anlageLaeuft, zieheBedarf } from './round.ts'
import { EXTRAS, TILE_INFO } from './tiles.ts'
import type { Balance, CardId, GameState, Mechanics, Player, Result, Step, Tile, TileKind } from './types.ts'

export const VERSION = 14

export type Szenario = 'lehre' | 'zufall'

export interface Start {
  szenario: Szenario
  spieler: string[]
  seed: string
  balance?: Balance
  mechanics?: Mechanics
  /** Feste Zusatzfelder statt Ziehung, für Tests und Entwicklermodus. */
  felder?: TileKind[]
}

const GRUND: TileKind[] = ['fluss', 'lager', 'kammer', 'turbine', 'netz']
const LEHRE: TileKind[] = ['stab', 'kondensator']
/** Die Lehranlage beginnt mit fünf Wasserwürfeln rund um den mittleren Platz. Dort gehört das erste Uran hin. */
export const LEHR_WASSER = [0, 1, 3, 7, 8]
export const LEHR_URAN = 4

const ORDNUNG: TileKind[] = [
  'fluss', 'filter', 'becken', 'kondensator', 'tauscher',
  'lager', 'stab', 'notaus', 'kammer', 'kuehlturm',
  'trommel', 'druck', 'bypass', 'sicherheit', 'entgaser',
  'turbine', 'bremse', 'automatik', 'netz',
  'werkstatt', 'endlager',
]

export function sortiere(tiles: Tile[]): Tile[] {
  return tiles.slice().sort((a, b) => ORDNUNG.indexOf(a.kind) - ORDNUNG.indexOf(b.kind) || a.id.localeCompare(b.id, 'de', { numeric: true }))
}

function neuesFeld(s: { balance: Balance }, kind: TileKind, id: string): Tile {
  const t: Tile = { id, kind, chips: {}, name: TILE_INFO[kind].name }
  if (kind === 'becken') t.chips.wasser = s.balance.plaetze.becken
  if (kind === 'kondensator') t.chips.wasser = Math.min(s.balance.plaetze.kondensator, 4)
  if (kind === 'stab') t.chips.absorption = Math.min(s.balance.stabStart, s.balance.plaetze.stab)
  if (kind === 'lager') t.chips.uran = s.balance.lagerUran
  if (kind === 'fluss') t.chips.schwarz = s.balance.flussStart
  if (kind === 'generator') t.chips.stecker = 1
  if (kind === 'kammer') t.gitter = leereKammer(s.balance.plaetze.kammer)
  gleicheWuerfe(t)
  return t
}

export function zieheFelder(holder: { rng: number }, b: Balance): TileKind[] {
  const beutel: TileKind[] = []
  for (const kind of EXTRAS) {
    if (kind === 'entgaser') continue
    // Eine Kammer liegt schon, der Vorrat zählt sie mit.
    const vorrat = (b.vorrat[kind] ?? 0) - (kind === 'kammer' ? 1 : 0)
    for (let i = 0; i < vorrat; i++) beutel.push(kind)
  }
  return shuffled(holder, beutel).slice(0, Math.max(0, b.zusatzfelder))
}

export function neuePartie(start: Start): GameState {
  const balance = cloneBalance(start.balance ?? DEFAULT_BALANCE)
  const mechanics = { ...(start.mechanics ?? DEFAULT_MECHANICS), alterung: false, kontakte: false, abbrand: false }
  const holder = { rng: hashSeed(`${start.szenario}|${start.seed}`) }
  const zusatz = start.felder ?? (start.szenario === 'lehre' ? LEHRE : zieheFelder(holder, balance))
  const kinds = [...GRUND, ...zusatz]
  const zaehler: Partial<Record<TileKind, number>> = {}
  const tiles = sortiere(
    kinds.map((kind) => {
      zaehler[kind] = (zaehler[kind] ?? 0) + 1
      return neuesFeld({ balance }, kind, `${kind}-${zaehler[kind]}`)
    }),
  )
  benennen(tiles)
  const solo = start.spieler.length <= 1
  const players: Player[] = (start.spieler.length ? start.spieler : ['Genosse']).map((name) => ({
    name, rubel: balance.startkapital, hand: [], strom: 0, runden: 0, reparaturen: 0,
  }))
  const s: GameState = {
    version: VERSION,
    seed: start.seed,
    rng: holder.rng,
    szenario: start.szenario,
    solo,
    phase: 'spiel',
    tiles,
    players,
    aktiv: 0,
    runde: 1,
    schicht: 1,
    rundenInSchicht: 0,
    mindestRunden: balance.mindestRunden,
    handgriffe: balance.handgriffe,
    angefasst: false,
    karteGespielt: false,
    werkstattBenutzt: false,
    schichtkasse: 0,
    spannung: 0,
    warAmNetz: false,
    achtErreicht: false,
    gekoppelt: false,
    bedarf: [],
    bedarfStapel: [],
    bedarfStufe: 0,
    bedarfKorrektur: 0,
    exportRunde: false,
    doppelt: false,
    ueberstunden: false,
    verschleissFrei: false,
    verschleissStapel: [],
    verschleissStufe: 1,
    kartenStapel: [],
    balance,
    mechanics,
    log: [],
    kette: [],
    stats: {
      strom: 0, bedarf: 0, schwarz: 0, reparaturen: 0, synchronisationen: 0, fehlsyncs: 0, ueberspannung: 0, blackout: 0,
      ueberdrehzahl: 0, ueberdruck: 0, flussStrafen: 0, anfahrRunde: 0, schichten: 1, nutzung: {}, karten: {}, schichtBuch: [],
    },
    ende: null,
    begonnen: 0,
  }
  if (start.szenario === 'lehre' && !start.felder) {
    const kammer = tiles.find((t) => t.kind === 'kammer')
    if (kammer) for (const platz of LEHR_WASSER) legeWasserChip(kammer, 'wasser', 1, platz)
  }
  // Niemand fährt mit einem Bedarf von 4 an: Der erste Stapel wird gemischt, zählt aber erst am Netz.
  zieheBedarf(s)
  zieheBedarf(s)
  return s
}

/** Kein Handgriff mehr übrig und nichts angefasst: Die Schicht ist vorbei. */
export function mussUebergeben(s: GameState): boolean {
  return s.phase === 'spiel' && s.mechanics.muedigkeit && s.mechanics.handgriffLimit && s.handgriffe <= 0 && !s.angefasst && darfUebergeben(s).ok
}

export function darfUebergeben(s: GameState): { ok: boolean; grund: string } {
  if (s.phase !== 'spiel') return { ok: false, grund: '' }
  if (s.rundenInSchicht < s.mindestRunden) {
    const fehlt = s.mindestRunden - s.rundenInSchicht
    return { ok: false, grund: fehlt === 1 ? 'Eine Runde musst du durchhalten.' : `Angeordnet: noch ${fehlt} Runden.` }
  }
  if (s.angefasst) return { ok: false, grund: 'Übergeben geht nur, bevor du etwas anfasst.' }
  return { ok: true, grund: '' }
}

export interface Ablauf {
  state: GameState
  steps: Step[]
  strom: number
  bedarf: number
}

function schluss(s: GameState, kammerId: string | null, wassili: boolean): void {
  const p = s.players[s.aktiv]
  const verloren = wassili ? 0 : s.schichtkasse
  const strafe = wassili ? 0 : Math.ceil((Math.max(0, p.rubel) * s.balance.kernschmelzProzent) / 100)
  if (!wassili) {
    p.rubel -= strafe
    s.stats.schichtBuch.push({ spieler: p.name, runden: s.rundenInSchicht + 1, rubel: -strafe })
  }
  s.schichtkasse = 0
  s.phase = 'ende'
  s.ende = { art: kammerId ? 'schmelze' : 'blackout', kammerId: kammerId ?? '', spieler: wassili ? 'Genosse Wassili' : p.name, verloren, strafe, wassili, kette: s.kette.slice(-6) }
}

function neueRunde(s: GameState): void {
  s.runde += 1
  s.angefasst = false
  s.karteGespielt = false
  s.werkstattBenutzt = false
  s.handgriffe = handgriffeFuer(s, s.rundenInSchicht)
}

/** „Runde beenden“: Die Anlage arbeitet, danach beginnt die nächste Runde derselben Schicht. */
export function rundeBeenden(s: GameState, leise = false): Ablauf {
  const lauf = anlageLaeuft(s, leise ? 'leise' : 'echt', true)
  const next = lauf.state
  next.players[next.aktiv].runden += 1
  if (lauf.geschmolzen || lauf.stillgelegt) schluss(next, lauf.geschmolzen, false)
  else {
    next.rundenInSchicht += 1
    neueRunde(next)
  }
  return { state: next, steps: lauf.steps, strom: lauf.strom, bedarf: lauf.bedarf }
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
  s.mindestRunden = s.ueberstunden ? Math.max(3, s.balance.mindestRunden) : s.balance.mindestRunden
  s.ueberstunden = false
  s.angefasst = false
  s.karteGespielt = false
  s.werkstattBenutzt = false
  s.handgriffe = handgriffeFuer(s, 0)
}

function uebergibt(s: GameState, leise: boolean): Ablauf {
  const next = cloneState(s)
  abrechnen(next)
  if (!next.solo) {
    next.aktiv = (next.aktiv + 1) % next.players.length
    neueSchicht(next)
    next.phase = 'uebergabe'
    return { state: next, steps: [], strom: 0, bedarf: 0 }
  }
  const lauf = anlageLaeuft(next, leise ? 'leise' : 'echt', true)
  const danach = lauf.state
  danach.schichtkasse = 0
  if (lauf.geschmolzen || lauf.stillgelegt) {
    schluss(danach, lauf.geschmolzen, true)
    return { state: danach, steps: lauf.steps, strom: lauf.strom, bedarf: lauf.bedarf }
  }
  neueSchicht(danach)
  danach.runde += 1
  return { state: danach, steps: lauf.steps, strom: lauf.strom, bedarf: lauf.bedarf }
}

/** Übergabe. Solo spielt Genosse Wassili eine Runde, ohne etwas anzufassen. */
export function uebergeben(s: GameState, leise = false): Result & Partial<Ablauf> {
  const darf = darfUebergeben(s)
  if (!darf.ok) return { ok: false, grund: darf.grund }
  const a = uebergibt(s, leise)
  return { ok: true, ...a }
}

export function antreten(s: GameState): GameState {
  return s.phase === 'uebergabe' ? { ...s, phase: 'spiel' } : s
}

/** Kartenziele, die gerade etwas bewirken würden. */
export function kartenZiele(s: GameState, karte: CardId): 'tisch' | string[] {
  const info = CARD_INFO[karte]
  if (info.ziel === 'tisch') return 'tisch'
  const arten = info.ziel
  return s.tiles
    .filter((t) => arten.includes(t.kind))
    .filter((t) => {
      if (karte === 'schwager') return freiWasser(s, t) > 0
      if (karte === 'pioniere') return n(t, 'schwarz') > 0
      if (karte === 'trockeneis') return n(t, 'waerme') > 0 || (t.uranWurf ?? []).some((w) => w > 1)
      if (karte === 'moskau') return !amNetz(s)
      return true
    })
    .map((t) => t.id)
}

export function karteSpielbar(s: GameState, karte: CardId): { ok: boolean; grund: string } {
  if (s.phase !== 'spiel') return { ok: false, grund: '' }
  if (s.karteGespielt) return { ok: false, grund: 'Eine Beziehung je Runde. Mehr fällt auf.' }
  const ziele = kartenZiele(s, karte)
  if (ziele !== 'tisch' && ziele.length === 0) {
    const warum: Partial<Record<CardId, string>> = {
      schwager: 'Alles ist voll. Der See darf bleiben.',
      pioniere: 'Es gibt nichts zu reparieren.',
      trockeneis: 'Keine Kammer hat Wärme übrig, und jedes Uran zeigt schon 1.',
      moskau: 'Das Werk hängt schon am Netz.',
    }
    return { ok: false, grund: warum[karte] ?? 'Dafür gibt es gerade kein Feld.' }
  }
  if ((karte === 'statistik' && s.spannung === 0)) return { ok: false, grund: 'Die Spannung ist schon 0.' }
  if ((karte === 'stromausfall' || karte === 'parteitag' || karte === 'ddr') && !s.warAmNetz) {
    return { ok: false, grund: 'Ohne Netz interessiert das niemanden.' }
  }
  return { ok: true, grund: '' }
}

export function spieleKarte(s: GameState, index: number, zielId?: string, leise = false): Result & { text?: string; steps?: Step[] } {
  const p = s.players[s.aktiv]
  const karte = p.hand[index]
  if (!karte) return { ok: false, grund: 'Diese Karte hast du nicht.' }
  const darf = karteSpielbar(s, karte)
  if (!darf.ok) return { ok: false, grund: darf.grund }
  const ziele = kartenZiele(s, karte)
  if (ziele !== 'tisch' && (!zielId || !ziele.includes(zielId))) return { ok: false, grund: 'Diese Karte braucht ein leuchtendes Feld.' }
  const next = cloneState(s)
  next.players[next.aktiv].hand.splice(index, 1)
  next.karteGespielt = true
  next.angefasst = true
  next.stats.karten[karte] = (next.stats.karten[karte] ?? 0) + 1
  const ziel = zielId ? feld(next, zielId) : undefined
  let text = CARD_INFO[karte].text
  switch (karte) {
    case 'schwager':
      if (ziel) {
        const strahl = n(ziel, 'uran') > 0 && next.mechanics.strahlung
        const menge = freiWasser(next, ziel)
        for (let i = 0; i < menge; i++) legeWasserChip(ziel, strahl ? 'strahl' : 'wasser')
        text = `${ziel.name} ist voll. Der See ist jetzt eine Wiese.`
      }
      break
    case 'held':
      next.doppelt = true
      break
    case 'brigade':
      next.handgriffe += 3
      break
    case 'muell':
      for (const t of next.tiles) {
        if (t.kind === 'fluss' || t.kind === 'filter' || t.kind === 'endlager') {
          t.chips.schwarz = 0
          t.chips.gruen = 0
        }
      }
      break
    case 'pioniere':
      if (ziel) ziel.chips.schwarz = 0
      break
    case 'statistik':
      next.spannung = 0
      break
    case 'stromausfall':
      next.bedarfKorrektur -= 99
      break
    case 'parteitag':
      next.bedarfKorrektur += 4
      break
    case 'ddr':
      next.exportRunde = true
      break
    case 'ueberstunden':
      next.ueberstunden = true
      break
    case 'trockeneis':
      if (ziel) {
        ziel.chips.waerme = 0
        gleicheWuerfe(ziel)
        for (const z of ziel.gitter ?? []) if (z && (z.chip === 'uran' || z.chip === 'xenon')) z.wurf = 1
        gleicheWuerfe(ziel)
      }
      break
    case 'moskau': {
      next.achtErreicht = true
      const gekoppelt = koppeln(next)
      text = gekoppelt.text ?? 'Gekoppelt.'
      if (gekoppelt.ok) {
        next.gekoppelt = gekoppelt.state.gekoppelt
        next.achtErreicht = gekoppelt.state.achtErreicht
        next.warAmNetz = gekoppelt.state.warAmNetz
        next.schichtkasse = gekoppelt.state.schichtkasse
        next.stats = gekoppelt.state.stats
        next.log = gekoppelt.state.log
      }
      break
    }
    case 'bescheinigung':
      next.verschleissFrei = true
      break
    case 'bauteil': {
      const kind = zufallsFeld(next)
      const id = freieId(next, kind)
      next.tiles = sortiere([...next.tiles, neuesFeld(next, kind, id)])
      benennen(next.tiles)
      next.verschleissStapel.splice(nextInt(next, next.verschleissStapel.length + 1), 0, id)
      text = `Geliefert: ${TILE_INFO[kind].name}.`
      break
    }
    case 'sitzung': {
      next.log.push({ runde: next.runde, text: `${CARD_INFO[karte].name}: ${p.name} muss dringend weg.`, ton: 'info' })
      const a = uebergibt(next, leise)
      return { ok: true, state: a.state, steps: a.steps, text }
    }
  }
  next.log.push({ runde: next.runde, text: `${p.name} spielt „${CARD_INFO[karte].name}“.`, ton: 'info' })
  return { ok: true, state: next, text }
}

function zufallsFeld(s: GameState): TileKind {
  // Eine Kammer liefert das Ministerium nicht einzeln, sie passt nicht auf den Lastwagen.
  const arten = EXTRAS.filter((k) => k !== 'kammer' && k !== 'entgaser' && alle(s, k).length < (s.balance.vorrat[k] ?? 0))
  return arten.length > 0 ? arten[nextInt(s, arten.length)] : 'becken'
}

export function freieId(s: GameState, kind: TileKind): string {
  let i = 1
  while (s.tiles.some((t) => t.id === `${kind}-${i}`)) i++
  return `${kind}-${i}`
}

export function stilllegen(s: GameState): GameState {
  const next = cloneState(s)
  if (next.phase === 'ende') return next
  if (next.rundenInSchicht > 0 || next.schichtkasse !== 0) abrechnen(next)
  next.phase = 'ende'
  next.ende = { art: 'freiwillig', kammerId: '', spieler: next.players[next.aktiv].name, verloren: 0, strafe: 0, wassili: false, kette: next.kette.slice(-6) }
  return next
}

export { neuesFeld }
