import type { Balance, CardId, ComponentKind, Mechanics } from './types'

export const CORE_KINDS: ComponentKind[] = [
  'brennkammer',
  'brennstabsteuerung',
  'dampferzeuger',
  'wasserzufuhr',
  'turbine',
  'generator',
  'netzanschluss',
  'dampfsammler',
]

export const EXTRA_KINDS: ComponentKind[] = [
  'brennkammer',
  'brennstabsteuerung',
  'kuehlwasserbecken',
  'wasserpumpe',
  'kuehlturm',
  'bypassventil',
  'turbinenventil',
  'druckbehaelter',
  'kondensator',
  'deaerator',
  'sicherheitsventil',
  'turbinenbremse',
  'werkstatt',
  'abfalllager',
  'synchronisationsautomatik',
  'notabschaltung',
  'wasserfilter',
  'waermetauscher',
  'dekontamination',
  'rueckhaltebecken',
  'endlager',
  'strahlenschutz',
]

export const KIND_LABEL: Record<ComponentKind, string> = {
  brennkammer: 'Brennkammer',
  dampferzeuger: 'Dampferzeuger',
  wasserzufuhr: 'Wasserzufuhr',
  turbine: 'Turbine',
  generator: 'Generator',
  netzanschluss: 'Netzanschluss',
  dampfsammler: 'Dampfsammler',
  brennstabsteuerung: 'Kontrollstab',
  kuehlwasserbecken: 'Kühlwasserbecken',
  wasserpumpe: 'Wasserpumpe',
  kuehlturm: 'Kühlturm',
  bypassventil: 'Bypassventil',
  turbinenventil: 'Turbinenventil',
  druckbehaelter: 'Druckbehälter',
  kondensator: 'Kondensator',
  deaerator: 'Deaerator',
  sicherheitsventil: 'Sicherheitsventil',
  turbinenbremse: 'Turbinenbremse',
  werkstatt: 'Werkstatt',
  abfalllager: 'Abfalllager',
  synchronisationsautomatik: 'Synchronisationsautomatik',
  notabschaltung: 'Notabschaltung',
  wasserfilter: 'Wasserfilter',
  waermetauscher: 'Wärmetauscher',
  dekontamination: 'Dekontaminationsanlage',
  rueckhaltebecken: 'Rückhaltebecken',
  endlager: 'Radioaktives Endlager',
  strahlenschutz: 'Strahlenschutzabteilung',
}

export const KIND_RULE: Record<ComponentKind, string> = {
  brennkammer:
    'Grüne Uran-Chips reagieren nur hier. Jeder Chip erzeugt eine Wärme. Kühlwasser kommt in die Kammer. Am laufenden Kern wird es radioaktiv, blau mit grünem Marker. Ohne Wärmetauscher wird dieses Wasser zu Dampf. Mit Wärmetauscher bleibt es im Primärkreislauf.',
  dampferzeuger:
    'Ohne Wärmetauscher macht der Dampferzeuger aus dem gekühlten Kammerwasser Dampf. Mit Wärmetauscher verdampft er nur sauberes Sekundärwasser. Radioaktives Wasser bleibt draußen.',
  wasserzufuhr:
    'Für einen Aktionspunkt kommen zwei Wasserchips zufällig aus dem Fluss. Die bisherige Verunreinigung der Zuleitung bleibt, wenn diese Mechanik an ist.',
  turbine:
    'Ohne Netz hebt jeder Dampf die Drehzahl. Reibung senkt sie wieder. Am Netz erzeugt verarbeiteter Dampf Strom.',
  generator:
    'Muss mit passender Drehzahl und Phase ans Netz. Die Phasenanzeige hat zwei Zeiger mit je sechs Stellungen.',
  netzanschluss: 'Zeigt, ob das Kraftwerk Strom ins Netz speist.',
  dampfsammler:
    'Sammelt den Dampf der Runde. Von hier wird er als Chip weitergelegt.',
  brennstabsteuerung:
    'Hier liegen die grünen Uran-Chips und reagieren nicht. Schiebe sie in die zugehörige Kammer, dann erzeugen sie Wärme. Zurück auf den Stab hören sie auf.',
  kuehlwasserbecken: 'Speichert Wasser und kann den Dampferzeuger speisen. Startet voll.',
  wasserpumpe: 'Bewegt mit einer Aktion mehr Wasser als das Tragen von Hand.',
  kuehlturm: 'Entfernt Wärme aus einer Brennkammer. Diese Wärme erzeugt keinen Strom.',
  bypassventil: 'Leitet Dampf an der Turbine vorbei zum Kondensator oder ins Freie.',
  turbinenventil: 'Bestimmt, wie viel Dampf zur Turbine darf. Der Rest braucht einen Druckbehälter.',
  druckbehaelter: 'Speichert Dampf über die Betriebsrunde und die Schicht hinaus.',
  kondensator: 'Macht aus Dampf wieder Wasser. Verunreinigung bleibt erhalten.',
  deaerator: 'Nutzt Dampf, um verunreinigtes Wasser zu reinigen. Der Abfall muss gelagert werden.',
  sicherheitsventil: 'Lässt Dampf kontrolliert ab. Das Wasser ist verloren.',
  turbinenbremse: 'Senkt die Drehzahl um bis zu zwei Stufen.',
  werkstatt: 'Entfernt Verschleiß. Die schwarzen Chips müssen ins Abfalllager.',
  abfalllager: 'Nimmt schwarze Chips auf. Ist es voll, kann nichts mehr eingelagert werden.',
  synchronisationsautomatik: 'Erleichtert das Schließen des Netzschalters.',
  notabschaltung: 'Zieht die Uran-Chips aus allen Kammern zurück auf die Kontrollstäbe. Vorhandene Wärme bleibt. Es entsteht Verschleiß.',
  wasserfilter: 'Reinigt Wasser beim Durchleiten, bis der Filter voll ist. Grüne Strahlenmarker bleiben.',
  waermetauscher:
    'Trennt die Kreisläufe. Primärwasser liegt auf Kammer und Wärmetauscher und wird radioaktiv. Sekundärwasser im Dampferzeuger bleibt natürlich. Wärme geht hinüber, Wasser nicht.',
  dekontamination:
    'Kostet eine Aktion und reinigt bis zu zwei radioaktive Wasser. Die grünen Marker müssen ins Endlager.',
  rueckhaltebecken: 'Speichert acht Wasser, auch belastetes, und hält es von der Umwelt fern.',
  endlager: 'Nimmt sechs grüne Kontaminationsmarker auf. Danach ist es voll.',
  strahlenschutz: 'Solange sie arbeitet, kosten Reparaturen kontaminierter Maschinen keinen Extra-Aktionspunkt.',
}

export const CARD_INFO: Record<CardId, { name: string; text: string; stamp: string }> = {
  see: {
    name: 'Der See wird nicht gebraucht',
    text: 'Sechs verunreinigte Wasserchips erscheinen an der Zufuhr. Der See hat davon nichts gewusst.',
    stamp: 'GENEHMIGT',
  },
  express: {
    name: 'Expresslieferung aus Kasachstan',
    text: 'Zwei Brennkammern werden mit Brennstoff aufgefüllt. Die Begleitpapiere sind vorsorglich schon unterschrieben.',
    stamp: 'EILIG',
  },
  held: {
    name: 'Held der Arbeit',
    text: 'Die Einnahmen dieser Betriebsrunde zählen doppelt. Das Plakat hängt schon im Flur.',
    stamp: 'AUSGEZEICHNET',
  },
  budget: {
    name: 'Sonderbudget',
    text: 'Drei zusätzliche Aktionen in dieser Runde. Die Quittungen folgen im nächsten Fünfjahrplan.',
    stamp: 'BEWILLIGT',
  },
  muell: {
    name: 'Illegale Müllentsorgung',
    text: 'Bis zu vier schwarze Chips verschwinden endgültig. Niemand hat etwas gesehen.',
    stamp: 'NICHT ERFASST',
  },
  militaer: {
    name: 'Militärisches Instandsetzungskommando',
    text: 'Eine Maschine wird vollständig repariert. Die Soldaten stellen keine Fragen.',
    stamp: 'GEHEIM',
  },
  statistik: {
    name: 'Statistische Bereinigung',
    text: 'Der Verschleiß einer Maschine zählt in dieser Runde nicht. Die Tabelle ist wieder freundlich.',
    stamp: 'KORRIGIERT',
  },
  partei: {
    name: 'Dringende Parteisitzung',
    text: 'Die Schicht endet sofort, noch vor der Produktion. Das Protokoll ist wichtiger als der Dampf.',
    stamp: 'SOFORT',
  },
  ueberstunden: {
    name: 'Angeordnete Überstunden',
    text: 'Die nächste Schicht muss mindestens drei Betriebsrunden übernehmen.',
    stamp: 'ANGEORDNET',
  },
  general: {
    name: 'Generalüberholung',
    text: 'Ein zufälliges Zusatzmodul wird durch ein neues ersetzt. Das alte gilt als nie geliefert.',
    stamp: 'ERSETZT',
  },
  unbedenklich: {
    name: 'Unbedenklichkeitsbescheinigung',
    text: 'Eine lokale Geldstrafe dieser Runde entfällt. Der Schaden bleibt trotzdem.',
    stamp: 'UNBEDENKLICH',
  },
  grenzwerte: {
    name: 'Anpassung der Grenzwerte',
    text: 'Eine Überdrehzahl- oder Überlaststrafe entfällt. Physikalische Folgen bleiben.',
    stamp: 'ANGEPASST',
  },
  moskau: {
    name: 'Experte aus Moskau',
    text: 'Die Generatorphase wird einmalig an die Netzphase angeglichen.',
    stamp: 'ANGEGLICHEN',
  },
  stromausfall: {
    name: 'Planmäßiger Stromausfall',
    text: 'Der aktuelle Bedarf sinkt um drei, aber nicht unter null. Die Bevölkerung nennt es Fürsorge.',
    stamp: 'GEPLANT',
  },
  sperrstunde: {
    name: 'Nächtliche Ausgangssperre',
    text: 'Der aktuelle Bedarf wird halbiert und aufgerundet. Die Straßenlaternen bleiben trotzdem an.',
    stamp: 'VERORDNET',
  },
  export: {
    name: 'Export in die DDR',
    text: 'Bis zu vier eingespeiste Energie verlassen das Netz, ohne die Spannung zu heben. Die Rechnung geht trotzdem raus.',
    stamp: 'EXPORT',
  },
  parteitag: {
    name: 'Festbeleuchtung zum Parteitag',
    text: 'Der aktuelle Bedarf steigt um vier. Die Fassade muss heller sein als die Wahrheit.',
    stamp: 'FESTLICH',
  },
  netzgrenzen: {
    name: 'Anpassung der Netzgrenzwerte',
    text: 'Für diese Betriebsrunde gelten Grenzwerte von plus und minus acht. Physik bleibt Physik.',
    stamp: 'ERWEITERT',
  },
  importe: {
    name: 'Ausländische Stromimporte',
    text: 'Drei Energie zählen zur Einspeisung, ohne zusätzliches Einkommen. Die Herkunft bleibt unscharf.',
    stamp: 'IMPORT',
  },
  fische: {
    name: 'Die Fische waren schon vorher tot',
    text: 'Eine Umweltgeldstrafe entfällt. Die Marker im Fluss bleiben, wo sie sind.',
    stamp: 'ERLEDIGT',
  },
  messgeraete: {
    name: 'Neukalibrierung der Messgeräte',
    text: 'Umweltstrafen dieser Betriebsrunde entfallen. Die Messwerte selbst ändern sich nicht.',
    stamp: 'KALIBRIERT',
  },
  nebenfluss: {
    name: 'Umleitung eines Nebenflusses',
    text: 'Fünf unbelastete Wassersteine kommen in den Fluss. Welcher Fluss, bleibt intern.',
    stamp: 'UMGELEITET',
  },
  sperrgebiet: {
    name: 'Militärisches Sperrgebiet',
    text: 'Drei Betriebsrunden lang gibt es keine Umweltinspektion und keine neue Umweltstrafe.',
    stamp: 'GESPERRT',
  },
  gewaesser: {
    name: 'Auszeichnung für Gewässerschutz',
    text: 'Drei Rubel, unabhängig vom Fluss. Die Urkunde ist wasserdicht, der Fluss nicht.',
    stamp: 'GEEHRT',
  },
  staatsgeheimnis: {
    name: 'Staatsgeheimnis',
    text: 'Die finanziellen Folgen eines Umweltstörfalls entfallen. Der Störfall bleibt.',
    stamp: 'GEHEIM',
  },
  endlagerkarte: {
    name: 'Sondergenehmigung für Endlagerung',
    text: 'Ein Endlager fasst vier Marker mehr. Die Genehmigung gilt als vorläufig endgültig.',
    stamp: 'GENEHMIGT',
  },
}

export const ALL_CARDS = Object.keys(CARD_INFO) as CardId[]

export const DEFAULT_POOL: Record<string, number> = {
  brennkammer: 4,
  brennstabsteuerung: 3,
  kuehlwasserbecken: 4,
  wasserpumpe: 3,
  kuehlturm: 3,
  bypassventil: 3,
  turbinenventil: 3,
  druckbehaelter: 2,
  kondensator: 3,
  deaerator: 2,
  sicherheitsventil: 2,
  turbinenbremse: 2,
  werkstatt: 2,
  abfalllager: 2,
  synchronisationsautomatik: 1,
  notabschaltung: 1,
  wasserfilter: 2,
  waermetauscher: 3,
  dekontamination: 2,
  rueckhaltebecken: 2,
  endlager: 2,
  strahlenschutz: 1,
}

export const DEFAULT_BALANCE: Balance = {
  randomHexCount: 12,
  startMoney: 20,
  actionsPerRound: 3,
  minRoundsPerShift: 1,
  overtimeRounds: 3,
  fuelPerActiveRound: 1,
  heatAtFull: 3,
  chamberFuelCapacity: 6,
  chamberHeatCapacity: 6,
  chamberDurability: 6,
  startWater: 6,
  intakeDraw: 2,
  intakeStorage: 8,
  pondCapacity: 8,
  pondStartWater: 8,
  pumpCapacity: 4,
  manualWaterMove: 2,
  generatorWaterCapacity: 8,
  collectorBuffer: 12,
  bypassCapacity: 3,
  safetyCapacity: 3,
  vesselCapacity: 4,
  condenserCapacity: 4,
  condenserWaterStorage: 8,
  deaeratorClean: 4,
  deaeratorSteam: 1,
  coolingTowerHeat: 3,
  workshopRepair: 2,
  repairCost: 2,
  wasteCapacity: 6,
  filterCapacity: 4,
  turbineEconomic: 8,
  syncRpm: 6,
  overspeedRpm: 9,
  friction: 1,
  brakeAmount: 2,
  phaseCount: 6,
  gridPhaseStep: 1,
  contaminationWearChance: 0.2,
  agingPerRound: 1,
  emergencyWear: 1,
  incomePerSteam: 1,
  energyPerContact: 4,
  handLimit: 5,
  startContacts: 3,
  meltdownPenalty: 15,
  overspeedFine: 4,
  overloadWear: 1,
  syncFailFine: 3,
  syncFailWear: 1,
  pressureFine: 3,
  pressureWear: 1,
  defaultDurability: 4,
  pool: { ...DEFAULT_POOL },
  voltageMin: -5,
  voltageMax: 5,
  voltageStart: 0,
  demandLevels: 3,
  demandPreview: 1,
  demandNeedsSync: 1,
  collapseFine: 5,
  collapseWear: 1,
  riverStart: 20,
  radiationChance: 1,
  radioRepairExtra: 1,
  radioReplaceCost: 3,
  envLimit1: 3,
  envLimit2: 6,
  envLimit3: 10,
  envLimit4: 15,
  envFine1: 1,
  envFine2: 3,
  envFine3: 5,
  envFine4: 10,
  deconCapacity: 2,
  endCapacity: 6,
  exchangerCapacity: 4,
  retentionCapacity: 8,
  wideLimit: 8,
  exportCap: 4,
  importFeed: 3,
  partyDemand: 4,
  outageDemand: 3,
  sideRiverWater: 5,
  envAward: 3,
  endCardBonus: 4,
  inspectRounds: 3,
  demandDeck: [
    [1, 1, 2, 2, 2, 2, 2, 3, 3, 3],
    [2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
    [3, 4, 4, 5, 5, 5, 6, 6, 7, 7],
  ],
}

export const DEFAULT_MECHANICS: Mechanics = {
  aging: true,
  contamination: true,
  fuel: true,
  manualSync: true,
  cards: true,
  overspeed: true,
  localDamage: true,
  randomPlant: true,
  apLimit: true,
  neighbors: false,
  demand: true,
  radiation: true,
}

export function cloneBalance(balance: Balance): Balance {
  return { ...balance, pool: { ...balance.pool }, demandDeck: balance.demandDeck.map((level) => level.slice()) }
}

export function mergeBalance(base: Balance, patch?: Partial<Balance>): Balance {
  const next = cloneBalance(base)
  if (!patch) return next
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'pool' && value && typeof value === 'object') {
      next.pool = { ...next.pool, ...(value as Record<string, number>) }
    } else if (key === 'demandDeck' && Array.isArray(value)) {
      next.demandDeck = (value as number[][]).map((level) => level.slice())
    } else if (value !== undefined) {
      ;(next as unknown as Record<string, unknown>)[key] = value
    }
  }
  return next
}
