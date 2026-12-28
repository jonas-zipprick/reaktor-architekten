/** Was auf einem Platz des Spielbretts liegen kann. Wasser, Uran, Elektrizität und Stäbe sind Würfel. Das Netz ist aufgedruckt. */
export type Teil = 'wasser' | 'uran' | 'elektrizitaet' | 'stab' | 'waerme' | 'schwarz' | 'trafo' | 'netz'

export interface Stueck {
  teil: Teil
  /** Augenzahl der Würfel, 0 für Scheiben und den Trafo. Beim Netz die Nummer des Platzes: 0 bis 4 Verbraucher, 5 Netzlast. */
  wert: number
  /** Grüne Scheibe darunter. */
  verseucht: boolean
  /** Wasser aus dem Fluss mit schwarzem Chip darunter. Wird beim ersten Kochen zu Kesselstein. */
  schmutzig?: boolean
}

/**
 * Was nicht auf dem Brett liegt: der Fluss unter dem Ufer, der Vorrat neuer Elektrizität an den Trafos
 * und beim Aufbau die Kisten mit Uran und Stäben.
 */
export type Ablage = 'fluss' | 'vorrat' | 'kiste-uran' | 'kiste-stab'

/** Ein Platz auf dem Brett ist eine Zahl, eine Ablage ihr Name. */
export type Ort = number | Ablage

export type Balken = 'dicht' | 'tauscher'

export interface TeilLage {
  /** Name des Brettteils, z. B. „K1“. */
  id: string
  seite: string
  /** Lage im Raster der Teile, in Teilen gezählt. */
  x: number
  y: number
}

export interface Brett {
  breite: number
  hoehe: number
  /** Gehört der Platz zum Reaktorkern? */
  kern: boolean[]
  /** Unterste Reihe: Wasser kühlt dort ab. */
  ufer: boolean[]
  /** Kante „a-b“ mit a < b. */
  balken: Record<string, Balken>
  /** Gedruckte Löcher in Wänden. Für die Regeln sind sie offene Kanten, hier stehen sie nur fürs Zeichnen. */
  loecher: string[]
  /** Plätze des Endlagerteils und des ummauerten Lagerhofs, zum Einfärben. */
  endlager: boolean[]
  lagerhof: boolean[]
  /** Turbinen sitzen auf einer Ecke zwischen drei Plätzen. */
  turbinen: number[][]
  teile: TeilLage[]
}

export type Phase = 'aufbau' | 'spiel' | 'platzieren' | 'uebergabe' | 'ende'

export type OffenArt = 'waerme' | 'spaltprodukt' | 'kabelbrand' | 'kesselstein' | 'netzfehler'

/** Ein Chip, der am Rundenende auf einen freien Platz neben seiner Quelle muss. */
export interface Offen {
  art: OffenArt
  von: number
}

export interface Player {
  name: string
  rubel: number
  strom: number
  runden: number
}

export interface Balance {
  handgriffe: number
  frischeRunden: number
  minHandgriffe: number
  mindestRunden: number
  /** Uran, das beim Aufbau aufs Brett kommt. Mehr gibt es nicht. */
  uran: number
  /** Kontrollstäbe, die beim Aufbau aufs Brett kommen. */
  staebe: number
  /** So viele Elektrizitätswürfel dürfen höchstens im Spiel sein. */
  elektrizitaet: number
  /** Ab dieser Augenzahl kann ein Elektrizitätswürfel den Trafo versorgen, und nie unter der Netzlast. */
  syncSchwelle: number
  /** Zeigt ein Würfel am Trafo so viel mehr als die Netzlast, gibt es Überspannung. */
  ueberspannungAb: number
  verbraucher: number
  startNetzlast: number
  anfahrPraemie: number
  /** So viele Spaltprodukte gibt der Brennstoff her. Ist das letzte gefallen, endet die Partie nach dieser Runde. */
  brennstoff: number
  /** Ein Spaltprodukt fällt an, wenn Uran von so viel oder mehr auf 1 zurückfällt. */
  absturzAb: number
  flussStart: number
  flussStrafeJe: number
  startkapital: number
  /** Anteil des Vermögens, den eine Kernschmelze kostet, in Prozent. */
  kernschmelzProzent: number
}

export interface LogEntry {
  runde: number
  text: string
  ton: 'info' | 'gut' | 'warn' | 'schlimm'
}

export interface Stats {
  strom: number
  lieferungen: number
  ueberspannung: number
  blackout: number
  spaltprodukte: number
  kabelbrand: number
  flussStrafen: number
  anfahrRunde: number
  schichten: number
  verseucht: number
  schichtBuch: { spieler: string; runden: number; rubel: number }[]
}

export interface EndInfo {
  art: 'schmelze' | 'verseucht' | 'abgebrannt' | 'freiwillig'
  /** Platz, an dem der Kern geschmolzen ist. */
  ort: number
  spieler: string
  verloren: number
  strafe: number
  wassili: boolean
  kette: string[]
}

/** Lehranlage, Zweite Anlage, Fünfjahresplan. */
export type Szenario = 'lehre' | 'zweite' | 'zufall'

export interface GameState {
  version: number
  seed: string
  rng: number
  szenario: Szenario
  solo: boolean
  phase: Phase
  brett: Brett
  plaetze: (Stueck | null)[]
  /** Was beim Aufbau noch aufs Brett muss. */
  kiste: { uran: number; stab: number }
  fluss: { schwarz: number; gruen: number }
  /** Die fünf Verbraucherwürfel dieser Runde. */
  verbraucher: number[]
  /** Der Netzlastwürfel. */
  netzlast: number
  /** Trafos, die schon einmal geliefert haben. Nur sie können einen Blackout haben. */
  amNetz: number[]
  /** Was am Rundenende noch auf einen Platz muss, das erste zuerst. */
  offen: Offen[]
  players: Player[]
  aktiv: number
  runde: number
  schicht: number
  rundenInSchicht: number
  mindestRunden: number
  handgriffe: number
  /** true, sobald in dieser Runde etwas bewegt wurde. */
  angefasst: boolean
  schichtkasse: number
  /** Die laufende Runde spielt Genosse Wassili. */
  wassili: boolean
  balance: Balance
  log: LogEntry[]
  kette: string[]
  stats: Stats
  ende: EndInfo | null
  begonnen: number
}

export interface Zug {
  von: Ort
  nach: Ort
  /** Wert eines Stabs, der aus der Kiste gelegt oder an seinem Platz verstellt wird (dann ist von gleich nach). */
  wert?: number
}

export interface Step {
  titel: string
  zeilen: { text: string; ton: LogEntry['ton'] }[]
  /** Plätze, an denen in diesem Schritt etwas passiert. */
  orte: number[]
  /** Plätze, an denen etwas Schlechtes passiert. */
  treffer: number[]
  nachher: GameState
  /** Wurf der grünen Scheiben im Fluss, true heißt Kopf. */
  muenzen?: boolean[]
}

export type Result<T = GameState> = { ok: true; state: T; text?: string } | { ok: false; grund: string }
