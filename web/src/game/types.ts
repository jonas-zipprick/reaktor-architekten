/** Was auf einem Platz des Spielbretts liegen kann. Wasser, Uran, Frequenzwürfel, Stäbe und Verbraucher sind Würfel. Elektrizität und Frequenz sind derselbe Würfel. */
export type Teil = 'wasser' | 'uran' | 'elektrizitaet' | 'stab' | 'schwarz' | 'netz'

export interface Stueck {
  teil: Teil
  /** Augenzahl der Würfel, 0 für Chips. Bei Frequenz und Verbrauchern die Augenzahl. */
  wert: number
  /** Grüne Scheibe darunter. */
  verseucht: boolean
  /** Wasser aus dem Fluss mit schwarzem Chip darunter. Wird beim ersten Kochen zu Kesselstein. */
  schmutzig?: boolean
}

/**
 * Was nicht auf dem Brett liegt: der Fluss, der Vorrat öffentlicher Frequenzwürfel,
 * der Vorrat der Frequenzwürfel des Kraftwerks, der Vorrat weiterer Verbraucher
 * und die Kisten, aus denen die Lehranlage Uran und Stäbe legt.
 */
export type Ablage = 'fluss' | 'vorrat' | 'vorrat-verbraucher' | 'kiste-uran' | 'kiste-stab'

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

export type Phase = 'spiel' | 'platzieren' | 'uebergabe' | 'ende'

export type OffenArt = 'kesselstein'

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
  /** Uran, das zu Beginn auf dem Brett liegt. Mehr gibt es nicht. */
  uran: number
  /** Kontrollstäbe, die zu Beginn auf dem Brett liegen. */
  staebe: number
  /** Frequenzwürfel, die zu Beginn auf dem Brett liegen. */
  frequenzNetz: number
  /** Weitere Frequenzwürfel im Vorrat. Beim Legen starten sie bei 1, oder übernehmen die höchste Verbraucherzahl daneben. */
  frequenzVorrat: number
  minWert: number
  maxWert: number
  /** Früher die Angleichungsschwelle. Wasser und Frequenz laufen jetzt als Welle ohne diese Schwelle. */
  angleichSchwelle: number
  /** So viele Punkte wandern bei einer Angleichung. */
  angleichMenge: number
  /** So viel hebt ein erreichendes Uran das andere. */
  uranSchub: number
  /** So viel kühlt Uran ohne Impuls ab, wenn es nicht über einen Stab mit anderem Uran verbunden ist. */
  uranKuehlung: number
  /** So viele Uran-Impulse verbrauchen eine Einheit Brennstoff. */
  brennstoffTeiler: number
  /** Wärmepunkte, die ein Dampf an der Turbine abgibt, und Frequenzpunkte, die dabei entstehen. */
  turbinenLeistung: number
  /** Frequenzpunkte, die ein versorgter Verbraucher zieht. */
  verbraucherKosten: number
  zerstoerungUnten: number
  zerstoerungOben: number
  /** Mehr als so viele Kopf beim Naturwurf verlieren die Partie. */
  umweltGrenze: number
  maxVerbraucher: number
  /** Verbraucher, die zu Beginn auf dem Brett liegen. */
  verbraucherStart: number
  /** Weitere Verbraucher im Vorrat. */
  verbraucherVorrat: number
  /** Augenzahl, mit der die Verbraucher anfangen, bevor sie zum ersten Mal würfeln. */
  startVerbraucher: number
  /** So oft lässt sich der Brennstoff verbrauchen. Ist er leer, endet die Partie nach dieser Runde. */
  brennstoff: number
  /** Beim so vielten Schadensmarker schmilzt der Kern. */
  schadenGrenze: number
  flussStart: number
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
  /** Runden, in denen die Verbraucher gewürfelt und gezahlt haben. */
  lieferungen: number
  /** Verbrauchter Brennstoff. */
  abbrand: number
  /** Verbraucher, die eine Frequenz von 1 oder 6 zerstört hat. */
  zerstoert: number
  /** Runde, in der zum ersten Mal ein Verbraucher versorgt wurde. */
  anfahrRunde: number
  schichten: number
  verseucht: number
  schichtBuch: { spieler: string; runden: number; rubel: number }[]
}

export interface EndInfo {
  art: 'schmelze' | 'verseucht' | 'abgebrannt' | 'freiwillig' | 'netzlos'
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
  /** Leer, sobald die Partie begonnen hat. Uran und Stäbe liegen dann auf dem Brett. */
  kiste: { uran: number; stab: number }
  fluss: { schwarz: number; gruen: number }
  /** Schadensmarker: Heizimpulse, die Uran am Maximum weiter bekommen hat. */
  schaden: number
  /** Was noch im Vorrat liegt und aufs Brett darf. */
  vorrat: { netz: number; verbraucher: number }
  /** Zurückgelegte Frequenzwürfel und Verbraucher behalten Wert und Verseuchung. */
  lager: { frequenz: Stueck[]; verbraucher: Stueck[] }
  /** Angefangene Brennstoffeinheit: Impulse, die noch keine ganze Einheit ergeben. */
  brennstoffRest: number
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
  /** Wert eines Stabs, der an seinem Platz verstellt wird (dann ist von gleich nach). */
  wert?: number
}

export interface Wirkung {
  von: number
  nach: number
  art: 'uran' | 'wasser' | 'turbine' | 'frequenz' | 'verbrauch' | 'verseuchung' | 'stab'
}

export interface Konto {
  start: number
  ende: number
  teile: { text: string; d: number }[]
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
  wirkungen?: Wirkung[]
  konten?: Record<number, Konto>
}

export type Result<T = GameState> = { ok: true; state: T; text?: string } | { ok: false; grund: string }
