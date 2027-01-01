/** Was auf einem Platz des Spielbretts liegen kann. Wasser, Uran, Frequenzwürfel, Stäbe und Verbraucher sind Würfel. Elektrizität und Frequenz sind derselbe Würfel. */
export type Teil = 'wasser' | 'uran' | 'elektrizitaet' | 'stab' | 'netz'

export interface Stueck {
  teil: Teil
  /** Augenzahl der Würfel, 0 für Chips. Bei Frequenz und Verbrauchern die Augenzahl. */
  wert: number
  /** Grüne Scheibe darunter. */
  verseucht: boolean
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

export interface Brett {
  breite: number
  hoehe: number
  /** Gehört der Platz zum Reaktorkern? */
  kern: boolean[]
  /** Unterste Reihe: Wasser kühlt dort ab. */
  ufer: boolean[]
  /** Gesperrte Kante „a-b“ mit a < b. Leer, solange das Büro keine Wand setzt. */
  balken: Record<string, Balken>
  loecher: string[]
  endlager: boolean[]
  lagerhof: boolean[]
  /** Turbinenplätze. Dampf daneben oder darauf gibt einmal je Runde ab. */
  turbinen: number[]
}

export type Phase = 'spiel' | 'uebergabe' | 'ende'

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
  /** So viel hebt ein erreichendes Uran das andere. */
  uranSchub: number
  /** So viel kühlt Uran ab, das Wasser getroffen und kein Neutron abbekommen hat. */
  uranKuehlung: number
  /** So viele Uran-Impulse verbrauchen eine Einheit Brennstoff. */
  brennstoffTeiler: number
  /** Wärmepunkte, die ein Dampf an der Turbine abgibt, und Frequenzpunkte, die dabei entstehen. */
  turbinenLeistung: number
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
  startkapital: number
  /** Anteil des Vermögens, den eine Kernschmelze kostet, in Prozent. */
  kernschmelzProzent: number
  /** Spielfeldbreite einer neuen Partie. */
  breite: number
  hoehe: number
  /** Früherer Mindestunterschied. Wasser gibt Wärme ab, sobald es wärmer ist. */
  waermeDiff: number
  /** Höchstens so viel wird bei einer Kanteninteraktion übertragen. */
  waermeMenge: number
  /** 0 lässt die Richtungswahl offen, 1 Nord nach Süd, 2 Süd nach Nord, 3 West nach Ost, 4 Ost nach West. */
  richtungFest: number
  /** Wärme, die Uran bei einer Interaktion höchstens abgibt. */
  quellenWaerme: number
  /** Einzelne Interaktionen. 0 schaltet sie ab. */
  wasserTausch: number
  uranWasser: number
  uranUran: number
  stabWirkung: number
  frequenzTausch: number
  turbineWirkung: number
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
  fluss: { gruen: number }
  /** Schadensmarker: Heizimpulse, die Uran am Maximum weiter bekommen hat. */
  schaden: number
  /** Was noch im Vorrat liegt und aufs Brett darf. */
  vorrat: { netz: number; verbraucher: number }
  /** Zurückgelegte Frequenzwürfel und Verbraucher behalten Wert und Verseuchung. */
  lager: { frequenz: Stueck[]; verbraucher: Stueck[] }
  /** Angefangene Brennstoffeinheit: Impulse, die noch keine ganze Einheit ergeben. */
  brennstoffRest: number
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
  /** Richtung der zuletzt beendeten Runde. Vor dem Rundenende bleibt sie leer. */
  letzteRichtung: 'NS' | 'SN' | 'WO' | 'OW' | null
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
  /** Gewählte Richtung, erst beim Rundenende sichtbar. */
  richtung?: 'NS' | 'SN' | 'WO' | 'OW'
  phase?: string
  linie?: number[]
  paar?: [number, number]
}

export type Result<T = GameState> = { ok: true; state: T; text?: string } | { ok: false; grund: string }
