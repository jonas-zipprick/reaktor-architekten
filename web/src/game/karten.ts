import type { CardId, TileKind } from './types.ts'

export interface CardInfo {
  name: string
  text: string
  amt: string
  stempel: string
  /** Wohin die Karte gespielt wird. */
  ziel: 'tisch' | TileKind[]
}

const MASCHINEN: TileKind[] = [
  'kammer', 'trommel', 'turbine', 'generator', 'stab', 'kondensator', 'pumpe', 'becken', 'bypass', 'druck', 'kuehlturm',
  'sicherheit', 'entgaser', 'filter', 'werkstatt', 'endlager', 'bremse', 'automatik', 'notaus', 'tauscher',
]

export const CARD_INFO: Record<CardId, CardInfo> = {
  schwager: {
    name: 'Mein Schwager im Wasserministerium',
    text: 'Ein Feld wird randvoll mit sauberem Wasser. Der See wird nicht mehr gebraucht.',
    amt: 'Ministerium für Wasserwirtschaft',
    stempel: 'GENEHMIGT',
    ziel: ['kammer', 'becken', 'kondensator', 'tauscher'],
  },
  held: {
    name: 'Held der Arbeit',
    text: 'Jeder Strom dieser Runde bringt doppelt Rubel. Das Plakat hängt schon.',
    amt: 'Abteilung Agitation',
    stempel: 'VERDIENT',
    ziel: 'tisch',
  },
  brigade: {
    name: 'Stoßbrigade',
    text: 'Du bekommst 3 zusätzliche Handgriffe. Die Brigade wird später gefragt.',
    amt: 'Komsomol, Bezirksleitung',
    stempel: 'FREIWILLIG',
    ziel: 'tisch',
  },
  muell: {
    name: 'Nächtliche Müllabfuhr',
    text: 'Fluss, Filter und Endlager sind morgen früh leer. Wohin, steht nicht im Protokoll.',
    amt: 'Kommunalbetriebe',
    stempel: 'NICHT ERFASST',
    ziel: 'tisch',
  },
  pioniere: {
    name: 'Pioniertruppen',
    text: 'Ein Feld verliert alle schwarzen Chips. Die Soldaten stellen keine Fragen und beantworten keine.',
    amt: 'Militärbezirk',
    stempel: 'GEHEIM',
    ziel: MASCHINEN,
  },
  statistik: {
    name: 'Statistische Bereinigung',
    text: 'Die Spannung ist 0. Sie war immer 0.',
    amt: 'Zentralverwaltung für Statistik',
    stempel: 'KORRIGIERT',
    ziel: 'tisch',
  },
  stromausfall: {
    name: 'Planmäßiger Stromausfall',
    text: 'Der Bedarf dieser Runde ist 0. Die Bevölkerung geht heute früher schlafen.',
    amt: 'Netzleitstelle Kiew',
    stempel: 'GEPLANT',
    ziel: 'tisch',
  },
  parteitag: {
    name: 'Festbeleuchtung zum Parteitag',
    text: 'Der Bedarf dieser Runde steigt um 4. Die Fassade muss heller sein als die Lage.',
    amt: 'Zentralkomitee',
    stempel: 'FESTLICH',
    ziel: 'tisch',
  },
  ddr: {
    name: 'Export in die DDR',
    text: 'Überschuss dieser Runde hebt die Spannung nicht. Bezahlt wird er trotzdem.',
    amt: 'Außenhandel',
    stempel: 'BRUDERHILFE',
    ziel: 'tisch',
  },
  sitzung: {
    name: 'Dringende Parteisitzung',
    text: 'Du übergibst sofort, auch mitten in der Runde. Das Protokoll geht vor.',
    amt: 'Parteikomitee des Werks',
    stempel: 'SOFORT',
    ziel: 'tisch',
  },
  ueberstunden: {
    name: 'Angeordnete Überstunden',
    text: 'Die nächste Schicht muss mindestens 3 Runden durchhalten.',
    amt: 'Gewerkschaft',
    stempel: 'ANGEORDNET',
    ziel: 'tisch',
  },
  trockeneis: {
    name: 'Trockeneis aus Murmansk',
    text: 'Eine Kammer verliert alle Wärme. Der Lieferschein lautet auf Speiseeis.',
    amt: 'Fischereiflotte Nord',
    stempel: 'EILIG',
    ziel: ['kammer'],
  },
  moskau: {
    name: 'Experte aus Moskau',
    text: 'Der Stecker sitzt sofort im Netz, bei jeder Drehzahl und ohne Schaden. Er fasst nichts an, er schaut nur.',
    amt: 'Akademie der Wissenschaften',
    stempel: 'ANGEGLICHEN',
    ziel: ['netz'],
  },
  bescheinigung: {
    name: 'Unbedenklichkeitsbescheinigung',
    text: 'Diese Runde wird keine Verschleißkarte gezogen. Rost ist Ansichtssache.',
    amt: 'Technische Aufsicht',
    stempel: 'UNBEDENKLICH',
    ziel: 'tisch',
  },
  bauteil: {
    name: 'Das Ministerium schickt ein Bauteil',
    text: 'Ein zufälliges Feld wird angebaut. Bestellt war etwas anderes.',
    amt: 'Ministerium für Mittleren Maschinenbau',
    stempel: 'GELIEFERT',
    ziel: 'tisch',
  },
}

export const ALLE_KARTEN = Object.keys(CARD_INFO) as CardId[]
