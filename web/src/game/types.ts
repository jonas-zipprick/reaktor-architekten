export type TileKind =
  | 'fluss'
  | 'lager'
  | 'kammer'
  | 'trommel'
  | 'turbine'
  | 'generator'
  | 'netz'
  | 'stab'
  | 'kondensator'
  | 'becken'
  | 'bypass'
  | 'druck'
  | 'kuehlturm'
  | 'sicherheit'
  | 'entgaser'
  | 'filter'
  | 'werkstatt'
  | 'endlager'
  | 'bremse'
  | 'automatik'
  | 'notaus'
  | 'tauscher'

/** Was physisch auf einem Feld liegen kann. Wasser und Dampf sind Stapel. */
export type Chip =
  | 'wasser'
  | 'schmutz'
  | 'strahl'
  | 'dampf'
  | 'strahldampf'
  | 'abdampf'
  | 'strahlabdampf'
  | 'uran'
  | 'xenon'
  | 'absorption'
  | 'waerme'
  | 'schwarz'
  | 'gruen'
  | 'dreh'
  | 'stecker'
  | 'strom'

/** Was man mit einer Hand aufnimmt. Wasserarten zählen zusammen, Dampfarten auch. */
export type Fam = 'wasser' | 'dampf' | 'uran' | 'absorption' | 'waerme' | 'schwarz' | 'dreh' | 'stecker' | 'strom'

export type Chips = Partial<Record<Chip, number>>

export interface Zelle {
  chip: Chip
  /** Augenzahl von Wasser, Dampf und Uran. 0 für alles andere. */
  wurf: number
}

export interface Tile {
  id: string
  kind: TileKind
  chips: Chips
  /** Augenzahl jedes Wasserwürfels, Reihenfolge Wasser, strahlend, schmutzig. Frisches Wasser zeigt 1. */
  wurf?: number[]
  /** Augenzahl jedes Dampfwürfels, Reihenfolge strahlend, sauber, strahlender Abdampf, Abdampf. Nach der Turbine zeigt er 1 weniger. */
  dampfWurf?: number[]
  /** Augenzahl jedes Uranwürfels, Reihenfolge Uran, verbrauchtes Uran. 0 heißt noch nicht gewürfelt. */
  uranWurf?: number[]
  /** Kammer: das Sechseckgitter. Jeder Platz ist leer oder trägt genau einen Chip. */
  gitter?: (Zelle | null)[]
  /** Fertige Beschriftung, z. B. „Kammer 2“. */
  name: string
}

export type CardId =
  | 'schwager'
  | 'held'
  | 'brigade'
  | 'muell'
  | 'pioniere'
  | 'statistik'
  | 'stromausfall'
  | 'parteitag'
  | 'ddr'
  | 'sitzung'
  | 'ueberstunden'
  | 'trockeneis'
  | 'moskau'
  | 'bescheinigung'
  | 'bauteil'

export interface Player {
  name: string
  rubel: number
  hand: CardId[]
  strom: number
  runden: number
  reparaturen: number
}

export type SlotKind = Exclude<TileKind, 'fluss' | 'lager' | 'netz'>

export interface Balance {
  handgriffe: number
  handgroesse: number
  frischeRunden: number
  minHandgriffe: number
  mindestRunden: number
  /** Uran im Zwischenlager zu Beginn. Dort tut es nichts. */
  lagerUran: number
  /** Absorptions-Chips auf jedem Kontrollstab zu Beginn. */
  stabStart: number
  plaetze: Record<SlotKind, number>
  syncDrehzahl: number
  sicherBisDrehzahl: number
  maxDrehzahl: number
  auslauf: number
  spannungsgrenze: number
  ueberspannungSchaden: number
  blackoutStrafe: number
  /** Beim so vielten Blackout legt Moskau das Werk still. */
  maxBlackouts: number
  punktlandung: number
  anfahrPraemie: number
  rubelProStrom: number
  /** Anteil des Vermögens, den eine Kernschmelze kostet, in Prozent. */
  kernschmelzProzent: number
  /** Verschleißkarten je Runde, für jeden Durchlauf des Stapels ein Wert. Der letzte gilt weiter. */
  verschleissJeStufe: number[]
  abbrandKarten: number
  ruheKarten: number
  /** Karten, die zwei weitere Karten nach sich ziehen. */
  zwischenfallKarten: number
  bedarfKarten: number[]
  bedarfProKammer: number
  bedarfZuwachs: number
  bedarfMaxZuwachs: number
  flussStart: number
  flussStrafeJe: number
  flussAbtrieb: number
  trockenWaerme: number
  nachwaerme: number
  kartenStart: number
  kartenMax: number
  kartenProSchicht: number
  startkapital: number
  zusatzfelder: number
  vorrat: Partial<Record<TileKind, number>>
}

export interface Mechanics {
  alterung: boolean
  bedarf: boolean
  kontakte: boolean
  /** Nach einem Blackout lädt das Ministerium die leerste Kammer voll. */
  befehl: boolean
  muedigkeit: boolean
  strahlung: boolean
  schmutz: boolean
  abbrand: boolean
  trockenlauf: boolean
  nachwaerme: boolean
  ueberdrehzahl: boolean
  xenon: boolean
  handgriffLimit: boolean
}

export type Phase = 'spiel' | 'uebergabe' | 'ende'

export interface LogEntry {
  runde: number
  text: string
  ton: 'info' | 'gut' | 'warn' | 'schlimm'
}

export interface Stats {
  strom: number
  bedarf: number
  schwarz: number
  reparaturen: number
  synchronisationen: number
  fehlsyncs: number
  ueberspannung: number
  blackout: number
  ueberdrehzahl: number
  ueberdruck: number
  flussStrafen: number
  anfahrRunde: number
  schichten: number
  nutzung: Partial<Record<TileKind, number>>
  karten: Partial<Record<CardId, number>>
  schichtBuch: { spieler: string; runden: number; rubel: number }[]
}

export interface EndInfo {
  art: 'schmelze' | 'blackout' | 'freiwillig'
  kammerId: string
  spieler: string
  verloren: number
  strafe: number
  wassili: boolean
  kette: string[]
}

export interface GameState {
  version: number
  seed: string
  rng: number
  szenario: string
  solo: boolean
  phase: Phase
  tiles: Tile[]
  players: Player[]
  aktiv: number
  runde: number
  schicht: number
  rundenInSchicht: number
  mindestRunden: number
  handgriffe: number
  /** true, sobald in dieser Runde etwas bewegt oder gespielt wurde. */
  angefasst: boolean
  karteGespielt: boolean
  /** Die Werkstatt hat ihre Gratisreparatur dieser Runde verbraucht. */
  werkstattBenutzt: boolean
  schichtkasse: number
  spannung: number
  warAmNetz: boolean
  /** Die Turbine hat die Koppeldrehzahl schon einmal erreicht. */
  achtErreicht: boolean
  /** Der Schieberegler auf der Turbine ist an. Erst dann gibt es Elektrizitätschips. */
  gekoppelt: boolean
  bedarf: number[]
  bedarfStapel: number[]
  bedarfStufe: number
  bedarfKorrektur: number
  exportRunde: boolean
  doppelt: boolean
  ueberstunden: boolean
  /** Karte „Unbedenklichkeitsbescheinigung“: diese Runde kein Verschleiß. */
  verschleissFrei: boolean
  verschleissStapel: string[]
  verschleissStufe: number
  kartenStapel: CardId[]
  balance: Balance
  mechanics: Mechanics
  log: LogEntry[]
  kette: string[]
  stats: Stats
  ende: EndInfo | null
  begonnen: number
}

export interface Move {
  fam: Fam
  from: string
  to: string
  n: number
  /** Platz im Kammergitter, von dem der erste Chip kommt. */
  von?: number
  /** Platz im Kammergitter, auf den der erste Chip soll. Weitere kommen auf die nächsten freien Plätze. */
  nach?: number
}

export interface Flow {
  from: string
  to: string
  chip: Chip | 'strom'
  n: number
}

export interface Step {
  titel: string
  zeilen: { text: string; ton: LogEntry['ton'] }[]
  flows: Flow[]
  /** Felder, die in diesem Schritt etwas Schlechtes abbekommen. */
  treffer: string[]
  nachher: GameState
}

export type Result<T = GameState> = { ok: true; state: T } | { ok: false; grund: string }
