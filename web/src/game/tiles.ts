import type { SlotKind, TileKind } from './types.ts'

export interface TileInfo {
  name: string
  /** Höchstens zwei Sätze. Steht im Spiel, im Regelheft und am Tisch auf der Plättchenrückseite. */
  regel: string
  /** Was der Verschleiß hier anrichtet. */
  schwarz: string
  /** Was fehlt, wenn dieses Feld nicht gezogen wurde. */
  ohne?: string
  zone: 'wasser' | 'kern' | 'dampf' | 'strom' | 'hof'
}

export const TILE_INFO: Record<TileKind, TileInfo> = {
  fluss: {
    name: 'Fluss',
    regel: 'Gibt immer Wasser und nimmt alles, auch Dampf und schwarze Chips. Strahlender Dampf lässt 1 grünen Chip zurück. Was drin schwimmt, kommt mit dem nächsten Wasser zurück.',
    schwarz: 'Je 3 Chips im Fluss kosten jede Runde 1 Rubel Strafe. Die Chips bleiben, bis jemand sie herausnimmt.',
    zone: 'wasser',
  },
  lager: {
    name: 'Zwischenlager',
    regel: 'Hier liegt das Uran als Würfel und tut nichts. Trag es in die Kammer, dort wird es gewürfelt. Trag es zurück, wenn der Balken zu hoch steht.',
    schwarz: 'Rostet nicht. Fragen Sie nicht, warum.',
    zone: 'kern',
  },
  kammer: {
    name: 'Kammer',
    regel: 'Uran in der Kammer wird gewürfelt. Seine Augenzahl hebt am Rundenende den Balken, jeder Absorptions-Chip auf dem Reaktor senkt ihn um 1. Die Hitze ist der neue Balkenstand. Wasser zeigt 1. Der Uranwürfel darüber erhitzt zuerst den Würfel unter sich, höchstens so weit, wie er zeigt, und höchstens bis 3. Eine 3 erhitzt zuerst bis auf 3, erst dann geht es zum Würfel rechts daneben. Ab 2 wird daraus Dampf. Ohne Uran fällt der Balken auf 0.',
    schwarz: 'Schwarze Chips bleiben liegen. Niemand geht in die Kammer. Ist kein Wärmeplatz mehr frei, schmilzt der Kern.',
    zone: 'kern',
  },
  trommel: {
    name: 'Dampftrommel',
    regel: 'Nimmt Dampf auf, den du herträgst. Zur Turbine oder am Bypass vorbei trägst du ihn selbst. Ohne Trommel geht der Dampf direkt auf die Turbine.',
    schwarz: 'Passt Dampf nicht hinein, reißt die Trommel: Der Dampf ist weg, dazu 1 schwarzer Chip.',
    zone: 'dampf',
  },
  turbine: {
    name: 'Turbine',
    regel: 'Turbine und Generator sind ein Feld. Frischer Dampf dreht sie um 1 hoch. Danach zeigt der Würfel 1 weniger, aus 2 wird 1. Ein Würfel mit 1 ist wieder Wasser. Ab Drehzahl 8 darfst du den Schieberegler koppeln. Dann nimmst du Elektrizitätschips, jeder senkt die Drehzahl um 1. Die Chips trägst du zum Netz.',
    schwarz: 'Mehr Dampf als freie Plätze geht durch, kostet aber je 1 schwarzen Chip.',
    zone: 'strom',
  },
  generator: {
    name: 'Generator',
    regel: 'Turbine und Generator sind ein Feld. Der eigene Generator kommt nicht mehr vor.',
    schwarz: 'Liefert je Runde höchstens so viel Strom, wie Plätze frei sind.',
    zone: 'strom',
  },
  netz: {
    name: 'Netz',
    regel: 'Elektrizitätschips, die du herträgst, zählen als Strom. Strom minus Bedarf verschiebt die Spannung, bei mehr als 5 bricht das Netz zusammen.',
    schwarz: 'Gehört dem Ministerium. Verschleißt offiziell nicht.',
    zone: 'strom',
  },
  stab: {
    name: 'Kontrollstab',
    regel: 'Nimmt kein Uran. Liefert Absorptions-Chips. Die darfst du jederzeit auf den Reaktor legen und wieder zurücknehmen.',
    schwarz: 'Je schwarzer Chip passt 1 Absorptions-Chip weniger zurück. Ist alles schwarz, klemmen die Stäbe.',
    ohne: 'Ohne Kontrollstab gibt es keine Absorption. Zu viel Uran lässt den Balken steigen, bis die Kammer schmilzt.',
    zone: 'kern',
  },
  kondensator: {
    name: 'Kondensator',
    regel: 'Dampf, den du herträgst, behält beim Ablegen seine Zahl. Am Rundenende senkt der Kondensator jeden Würfel um 1. Zeigt er dann 1, ist er wieder Wasser. Aus 3 wird 2, das dauert eine Runde länger.',
    schwarz: 'Je schwarzer Chip passt 1 Würfel weniger hinein.',
    ohne: 'Ohne Kondensator bläst du den Dampf in den Fluss und nimmst neues Wasser.',
    zone: 'wasser',
  },
  becken: {
    name: 'Kühlbecken',
    regel: 'Lagert 6 Wasser und beginnt voll. Von hier trägst du das Wasser selbst weiter. Ohne Becken kommt das Wasser aus Fluss oder Kondensator.',
    schwarz: 'Je schwarzer Chip passt 1 Wasser weniger hinein.',
    ohne: 'Keine Reserve. Was fehlt, kommt aus dem Fluss.',
    zone: 'wasser',
  },
  bypass: {
    name: 'Bypass',
    regel: 'Dampf, den du hier ablegst, dreht die Turbine nicht. Danach trägst du ihn selbst zum Kondensator oder in den Fluss.',
    schwarz: 'Je schwarzer Chip passt 1 Dampf weniger durch.',
    ohne: 'Jeder Dampf muss durch die Turbine, ob es passt oder nicht.',
    zone: 'dampf',
  },
  druck: {
    name: 'Druckbehälter',
    regel: 'Hält bis zu 4 Dampf zurück, so lange du willst. Zurück trägst du ihn selbst zur Turbine oder, wenn sie da ist, zur Trommel.',
    schwarz: 'Bekommt er randvoll einen schwarzen Chip, platzt er. Die Trommel nimmt 2 schwarze Chips, ohne Trommel die Turbine.',
    ohne: 'Dampf lässt sich nicht aufheben.',
    zone: 'dampf',
  },
  kuehlturm: {
    name: 'Kühlturm',
    regel: 'Leg Wärme aus einer Kammer hierher. Von hier trägst du sie zum Wärmetauscher oder gibst sie in den Fluss ab. Dann ist sie weg.',
    schwarz: 'Je schwarzer Chip passt 1 Wärme weniger hinein.',
    ohne: 'Wärme verlässt die Kammer nur als Dampf.',
    zone: 'kern',
  },
  sicherheit: {
    name: 'Sicherheitsventil',
    regel: 'Dampf, den du hineinlegst, ist sofort weg und landet im Fluss. Strahlender Dampf lässt 1 grünen Chip zurück.',
    schwarz: 'Je schwarzer Chip 1 Dampf weniger. Das Wasser ist verloren und landet im Fluss.',
    ohne: 'Überschüssigen Dampf bläst du direkt in den Fluss.',
    zone: 'dampf',
  },
  entgaser: {
    name: 'Entgaser',
    regel: 'Nimmt keinen Dampf mehr auf. Das Feld kommt im Fünfjahresplan nicht mehr vor.',
    schwarz: 'Fällt aus, wenn beide Plätze schwarz sind.',
    ohne: 'Es fehlt nichts.',
    zone: 'dampf',
  },
  filter: {
    name: 'Wasserfilter',
    regel: 'Fischt schwarze Chips aus jedem Flusswasser, bis er mit 4 voll ist. Leeren musst du ihn selbst.',
    schwarz: 'Voll ist voll. Dann kommt der Dreck wieder durch.',
    ohne: 'Schmutziges Wasser hinterlässt Kesselstein in der Kammer.',
    zone: 'wasser',
  },
  werkstatt: {
    name: 'Werkstatt',
    regel: 'Einmal je Runde kostet Reparieren keinen Handgriff. Und du schaffst bis zu 3 schwarze Chips auf einmal.',
    schwarz: 'Je schwarzer Chip repariert sie 1 weniger.',
    ohne: 'Repariert wird mit bloßer Hand, 1 schwarzer Chip je Handgriff.',
    zone: 'hof',
  },
  endlager: {
    name: 'Endlager',
    regel: 'Nimmt 8 schwarze Chips auf. Endgültig, wie man so sagt.',
    schwarz: 'Ist es voll, bleibt der Fluss.',
    ohne: 'Schwarze Chips können nur in den Fluss.',
    zone: 'hof',
  },
  bremse: {
    name: 'Turbinenbremse',
    regel: 'Nimmt bis zu 3 Drehzahl von der Turbine, solange sie nicht am Netz hängt. Danach trägst du die Drehzahl zurück auf die Turbine oder lässt sie ab.',
    schwarz: 'Je schwarzer Chip bremst sie 1 weniger.',
    ohne: 'Ohne Dampf läuft die Turbine nur um 2 je Runde aus.',
    zone: 'strom',
  },
  automatik: {
    name: 'Synchronautomatik',
    regel: 'Die Kopplung geht schon ab Drehzahl 6.',
    schwarz: 'Fällt aus, wenn beide Plätze schwarz sind.',
    ohne: 'Ohne sie geht die Kopplung erst ab Drehzahl 8.',
    zone: 'strom',
  },
  notaus: {
    name: 'Notabschaltung',
    regel: 'Leg ein Uran aus einer Kammer hierher, und alle Kammern werden sofort leer.',
    schwarz: 'Fällt aus, wenn beide Plätze schwarz sind.',
    ohne: 'Es gibt keinen roten Knopf.',
    zone: 'kern',
  },
  tauscher: {
    name: 'Wärmetauscher',
    regel: 'Trag Wärme und Wasser selbst hierher. Wasser zeigt 1. Jede Wärme hebt einen Wasserwürfel um 1. Ab 2 wird daraus sauberer Dampf, der liegen bleibt.',
    schwarz: 'Fällt er aus, bleibt nur der strahlende Dampf aus der Kammer.',
    ohne: 'Der Dampf aus der Kammer strahlt.',
    zone: 'wasser',
  },
}

export const KERN: TileKind[] = ['fluss', 'lager', 'kammer', 'turbine', 'netz']

export const ALLE: TileKind[] = Object.keys(TILE_INFO) as TileKind[]

export const EXTRAS: TileKind[] = ALLE.filter((k) => k !== 'generator' && (k === 'kammer' || !KERN.includes(k)))

export function istSlot(kind: TileKind): kind is SlotKind {
  return kind !== 'fluss' && kind !== 'lager' && kind !== 'netz'
}
