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
    regel: 'Gibt immer Wasser und nimmt alles, auch schwarze Chips. Was drin schwimmt, kommt mit dem nächsten Wasser zurück.',
    schwarz: 'Je 3 Chips im Fluss kosten jede Runde 1 Rubel Strafe. Danach treibt einer davon.',
    zone: 'wasser',
  },
  lager: {
    name: 'Uranlager',
    regel: 'Gibt immer Uran. In eine Kammer kippt der Kran nur die volle Ladung, auf den Kontrollstab legt er einzelne Stücke.',
    schwarz: 'Rostet nicht. Fragen Sie nicht, warum.',
    zone: 'kern',
  },
  kammer: {
    name: 'Kammer',
    regel: 'Jedes Uran erzeugt am Rundenende 1 Wärme. Je 1 Wärme und 1 Wasser werden zu 1 Dampf in der Kammer. Den Dampf trägst du selbst zur Trommel.',
    schwarz: 'Schwarze Chips nehmen der Wärme Platz weg. Passt die Wärme nicht mehr hinein, schmilzt der Kern.',
    zone: 'kern',
  },
  trommel: {
    name: 'Dampftrommel',
    regel: 'Nimmt den Dampf auf, den du aus der Kammer herträgst. Am Rundenende strömt alles, was hier liegt, zur Turbine.',
    schwarz: 'Passt Dampf nicht hinein, reißt die Trommel: Der Dampf ist weg, dazu 1 schwarzer Chip.',
    zone: 'dampf',
  },
  turbine: {
    name: 'Turbine',
    regel: 'Ohne Netz dreht jeder Dampf sie um 1 hoch, am Netz wird er zu Strom. Über Drehzahl 10 nimmt sie Schaden.',
    schwarz: 'Mehr Dampf als freie Plätze geht durch, kostet aber je 1 schwarzen Chip.',
    zone: 'strom',
  },
  generator: {
    name: 'Generator',
    regel: 'Hier liegt der Netzstecker. Steck ihn bei Drehzahl 8 ins Netz, jede Stufe daneben kostet 1 schwarzen Chip.',
    schwarz: 'Liefert je Runde höchstens so viel Strom, wie Plätze frei sind.',
    zone: 'strom',
  },
  netz: {
    name: 'Netz',
    regel: 'Steckt der Stecker hier, wird Dampf zu Strom. Strom minus Bedarf verschiebt die Spannung, bei mehr als 5 bricht das Netz zusammen.',
    schwarz: 'Gehört dem Ministerium. Verschleißt offiziell nicht.',
    zone: 'strom',
  },
  stab: {
    name: 'Kontrollstab',
    regel: 'Uran liegt hier still. Von hier und nach hier lässt es sich stückweise in die Kammern schieben.',
    schwarz: 'Je schwarzer Chip passt 1 Uran weniger zurück. Ist alles schwarz, klemmen die Stäbe.',
    ohne: 'Uran kommt nur als volle Ladung und nicht wieder heraus. Jede Kammer läuft auf Volllast.',
    zone: 'kern',
  },
  kondensator: {
    name: 'Kondensator',
    regel: 'Macht aus Dampf wieder Wasser, solange Plätze frei sind.',
    schwarz: 'Was nicht hineinpasst, ist verloren und landet im Fluss.',
    ohne: 'Aller Dampf geht nach der Turbine verloren und landet im Fluss.',
    zone: 'wasser',
  },
  pumpe: {
    name: 'Umwälzpumpe',
    regel: 'Einmal je Runde trägt ein Handgriff aus Becken oder Kondensator so viel Wasser, wie die Pumpe Plätze hat, plus die normale Hand. Du wählst Quelle und Ziel.',
    schwarz: 'Je schwarzer Chip trägt dieser Handgriff 1 Wasser weniger.',
    ohne: 'Wasser trägst du von Hand, 3 je Handgriff.',
    zone: 'wasser',
  },
  becken: {
    name: 'Kühlbecken',
    regel: 'Lagert 6 Wasser und beginnt voll. Von hier trägst du das Wasser selbst weiter.',
    schwarz: 'Je schwarzer Chip passt 1 Wasser weniger hinein.',
    ohne: 'Keine Reserve. Was fehlt, kommt aus dem Fluss.',
    zone: 'wasser',
  },
  bypass: {
    name: 'Bypass',
    regel: 'Dampf, der hier liegt, geht am Rundenende an der Turbine vorbei in den Kondensator.',
    schwarz: 'Je schwarzer Chip passt 1 Dampf weniger durch.',
    ohne: 'Jeder Dampf muss durch die Turbine, ob es passt oder nicht.',
    zone: 'dampf',
  },
  druck: {
    name: 'Druckbehälter',
    regel: 'Hält bis zu 4 Dampf zurück, so lange du willst. Zurück geht es nur über die Trommel.',
    schwarz: 'Bekommt er randvoll einen schwarzen Chip, platzt er und beschädigt die Trommel um 2.',
    ohne: 'Dampf lässt sich nicht aufheben.',
    zone: 'dampf',
  },
  kuehlturm: {
    name: 'Kühlturm',
    regel: 'Leg Wärme aus einer Kammer hierher. Am Rundenende ist sie weg, und niemand hat etwas davon.',
    schwarz: 'Je schwarzer Chip passt 1 Wärme weniger hinein.',
    ohne: 'Wärme verlässt die Kammer nur als Dampf.',
    zone: 'kern',
  },
  sicherheit: {
    name: 'Sicherheitsventil',
    regel: 'Dampf, den du hier hineinlegst, ist am Rundenende weg und landet im Fluss. So schaffst du Dampf fort, der nicht durch die Turbine soll.',
    schwarz: 'Je schwarzer Chip 1 Dampf weniger. Das Wasser ist verloren und landet im Fluss.',
    ohne: 'Läuft die Trommel über, reißt sie.',
    zone: 'dampf',
  },
  entgaser: {
    name: 'Entgaser',
    regel: 'Opfere 1 Dampf: Am Rundenende wird 1 Verschleißkarte weniger gezogen. Der Dampf wird zu Wasser.',
    schwarz: 'Fällt aus, wenn beide Plätze schwarz sind.',
    ohne: 'Der Rost arbeitet jede Runde voll.',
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
    regel: 'Nimmt bis zu 3 Drehzahl von der Turbine, solange sie nicht am Netz hängt.',
    schwarz: 'Je schwarzer Chip bremst sie 1 weniger.',
    ohne: 'Ohne Dampf läuft die Turbine nur um 2 je Runde aus.',
    zone: 'strom',
  },
  automatik: {
    name: 'Synchronautomatik',
    regel: 'Der Netzstecker passt ab Drehzahl 4 immer, ohne Schaden.',
    schwarz: 'Fällt aus, wenn beide Plätze schwarz sind.',
    ohne: 'Wer nicht genau 8 trifft, beschädigt den Generator.',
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
    regel: 'Liegt hier Wasser, nimmt er am Rundenende Wärme aus den Kammern und macht daraus Dampf, der nicht strahlt. Den Dampf trägst du selbst zur Trommel. Übrige Wärme darfst du auch selbst hierher legen.',
    schwarz: 'Fällt er aus, kocht das saubere Wasser wieder in der Kammer und strahlt.',
    ohne: 'Alles Wasser im Kreislauf strahlt.',
    zone: 'wasser',
  },
}

export const KERN: TileKind[] = ['fluss', 'lager', 'kammer', 'trommel', 'turbine', 'generator', 'netz']

export const ALLE: TileKind[] = Object.keys(TILE_INFO) as TileKind[]

export const EXTRAS: TileKind[] = ALLE.filter((k) => k === 'kammer' || !KERN.includes(k))

export function istSlot(kind: TileKind): kind is SlotKind {
  return kind !== 'fluss' && kind !== 'lager' && kind !== 'netz'
}
