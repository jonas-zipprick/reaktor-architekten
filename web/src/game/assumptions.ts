export const RULE_ASSUMPTIONS: { title: string; text: string }[] = [
  {
    title: 'Bedarfsbeginn',
    text: 'Der Bedarfsmesser bleibt bis zur ersten erfolgreichen Netzsynchronisation aus. Danach wird jede Betriebsrunde abgerechnet, auch wenn das Netz später getrennt ist. Dann zählt die Einspeisung als null. Ein Netzzusammenbruch setzt die Spannung auf 0 zurück.',
  },
  {
    title: 'Turbinenleistung',
    text: 'Die wirtschaftliche Turbinenleistung startet bei acht, damit die Einspeisung den Bedarf der Stufe III übertreffen kann. Der Wert bleibt im Entwicklermodus änderbar.',
  },
  {
    title: 'Fluss',
    text: 'Das Startwasser der Zufuhr wird aus dem Fluss gezogen. Das Kühlwasserbecken bleibt eine eigene Anlagenfüllung. Gefördertes Flusswasser erhält zusätzlich die bisherige schwarze Verunreinigung, wenn diese Mechanik an ist. Abgelassenes und nicht kondensiertes Wasser geht mit allen Markern in den Fluss.',
  },
  {
    title: 'Wasserkreislauf',
    text: 'Ein betriebsbereiter Wärmetauscher trennt die Kreisläufe. Primärwasser liegt auf dem Wärmetauscher und wird radioaktiv, wenn eine Brennkammer läuft. Der Dampferzeuger verdampft dann nur Sekundärwasser, und zwar höchstens so viel Wärme, wie der Wärmetauscher schafft. Ohne Wärmetauscher wird verdampftes Wasser radioaktiv, wenn die gekühlte Kammer läuft.',
  },
  {
    title: 'Export und Import',
    text: 'Export in die DDR nimmt bis zu vier bereits eingespeiste Energie aus der Netzabrechnung, das Einkommen bleibt. Stromimporte erhöhen nur die Einspeisung.',
  },
  {
    title: 'Kontaminierte Reparatur',
    text: 'Eine radioaktive Maschine kostet einen zusätzlichen Aktionspunkt, außer die Strahlenschutzabteilung ist betriebsbereit. Der Austausch über die Generalüberholung kostet die zusätzlichen Entsorgungsrubel.',
  },
  {
    title: 'Startwasser',
    text: 'Die Startwasserchips der Zufuhr werden aus dem Fluss gezogen. Ein vorhandenes Kühlwasserbecken startet zusätzlich voll, weil die Grundausstattung und das Becken getrennt beschrieben sind.',
  },
  {
    title: 'Wasser bewegen',
    text: 'Wasser darf im Prototyp zwischen Zufuhr, Becken, Dampferzeuger und Kondensator bewegt werden, unabhängig von der Entfernung. Ohne nutzbare Pumpe gelten zwei Chips je Aktion, mit Pumpe die Pumpenkapazität. Die Pumpenkapazität gilt zugleich als Grenze pro Betriebsrunde; ist sie erschöpft, bleibt das Tragen von Hand möglich.',
  },
  {
    title: 'Brennstoffnachschub',
    text: 'Brennstoff kommt aus einem unbegrenzten Betriebslager. Nachladen kostet einen Aktionspunkt und füllt bis zur Brennkammerkapazität. Es gibt keine zusätzliche Brennstoffwirtschaft.',
  },
  {
    title: 'Brennstabsteuerung',
    text: 'Jede Steuerung wird beim Aufbau einer Brennkammer zugeordnet. Start mit Steuerung setzt Stufe 1, ohne Steuerung Stufe 3. Eine Steuerungsaktion ändert die Stufe um eins; Stufe 0 schaltet ab.',
  },
  {
    title: 'Kühlreihenfolge',
    text: 'Bei mehreren Brennkammern bestimmt die eingestellte Reihenfolge, welche zuerst Wasser erhält. Verunreinigtes Wasser im Dampferzeuger wird zuerst verdampft. Der erzeugte Dampf liegt im Sammler.',
  },
  {
    title: 'Dampfverteilung',
    text: 'Bypass, Sicherheitsventil, Deaerator und Druckbehälter sind freiwillige Umleitungen während der Verteilung. Ohne Turbinenventil geht der restliche Dampf automatisch zur Turbine. Mit Turbinenventil muss zurückgehaltener Dampf in einen Druckbehälter passen, sonst ist die Verteilung ungültig.',
  },
  {
    title: 'Fehlender Kondensator',
    text: 'Bypassdampf ohne Kondensator und Turbinenabdampf ohne Kondensator verlieren das Wasser. Was der Kondensator in dieser Runde nicht mehr schafft, geht ebenfalls verloren.',
  },
  {
    title: 'Netzphasen',
    text: 'Beide Zeiger haben sechs Stellungen. Nach der Turbinenarbeit rückt das Netz um eine Stellung vor. Der Generator rückt um Drehzahl minus Synchrondrehzahl plus eins vor. Bei Drehzahl 6 bleiben gleiche Zeiger gleich. Die manuelle Korrektur verschiebt nur den Generatorzeiger.',
  },
  {
    title: 'Synchronisationsautomatik',
    text: 'Ist sie vorhanden und nicht defekt, darf der Netzschalter bei Drehzahl 6 geschlossen werden, auch wenn die Zeiger nicht übereinstimmen. Die Zeiger werden dann angeglichen.',
  },
  {
    title: 'Fehlgeschlagene Synchronisation',
    text: 'Der Netzschalter darf trotz Warnung geschlossen werden. Stimmen die Bedingungen nicht, bleibt das Netz offen, der Generator erhält Verschleiß und es fällt eine Geldstrafe an.',
  },
  {
    title: 'Netzbetrieb',
    text: 'Am Netz hält das Netz die Drehzahl auf der Synchrondrehzahl. Nur Dampf bis zur wirtschaftlichen Turbinenleistung erzeugt Strom. Überschuss erzeugt Verschleiß, aber keinen zusätzlichen Rubel. Danach geht der Dampf zum Kondensator.',
  },
  {
    title: 'Haltbarkeit',
    text: 'Bauteile ohne eigene Verarbeitungszahl haben eine Haltbarkeit von vier, die Brennkammer von sechs. Jeder Verschleißchip senkt Kapazität oder Haltbarkeit um eins. Bei null ist das Bauteil defekt.',
  },
  {
    title: 'Abfall ohne Lager',
    text: 'Ohne Abfalllager landen schwarze Chips aus Deaerator und Filter auf einem offenen Hofstapel ohne Aufnahmegrenze. Die Werkstattreparatur verlangt weiterhin ein Abfalllager mit freiem Platz, wie in der Regel beschrieben.',
  },
  {
    title: 'Filter',
    text: 'Der Filter reinigt beim Wasserdurchlauf, ohne eigenen Aktionspunkt. Ist er voll, reinigt er nicht mehr. Die Werkstatt kann Filterchips ins Abfalllager legen.',
  },
  {
    title: 'Vergifteter Brennstoff',
    text: 'Vergifteter Brennstoff brennt normal. Pro vergifteter Brennkammer und Runde gilt dieselbe Verschleißchance wie bei verunreinigtem Wasser.',
  },
  {
    title: 'Kernschmelze',
    text: 'Geprüft wird nach Kühlung und Produktion und erneut, falls Alterung die Wärmekapazität unter die vorhandene Wärme senkt. Die Partie endet sofort. Es gibt keine Rundenzahl als Spielende.',
  },
  {
    title: 'Regierungskontakte',
    text: 'Ein Kontakt pro Runde, kostenlos, während der Steuerungsphase. Neue Kontakte gibt es für jeweils vier selbst erzeugte Energie, höchstens fünf Handkarten. Gezogene Karten kommen aus einem gemischten, wieder aufgefüllten Stapel.',
  },
  {
    title: 'Besondere Karten',
    text: 'Illegale Müllentsorgung und das Militärkommando entfernen schwarze Chips endgültig. Die Generalüberholung ersetzt ein zufälliges Zusatzmodul durch eine neue, unverschlissene Kopie eines anderen oder desselben Typs aus dem Ziehvorrat. Die Parteisitzung darf die Mindestschicht umgehen.',
  },
  {
    title: 'Nachbarschaft',
    text: 'Benachbarte Felder haben im ersten Prototyp keine Sonderregeln. Der Schalter bleibt erhalten und ist ohne Wirkung, bis solche Regeln ergänzt werden. Leitungen lassen sich einblenden; sie ändern die Regeln nicht.',
  },
  {
    title: 'Solomodus',
    text: 'Dieselbe Person spielt alle Schichten. Die Hand bleibt erhalten. Schichtübergabe setzt das Kraftwerk nicht zurück.',
  },
  {
    title: 'Sandkasten',
    text: 'Das Szenario startet mit großzügigen Vorräten und geöffnetem Entwicklermodus. Bauteile dürfen frei ersetzt und verschoben werden. Die Aktionspunktgrenze ist zunächst aus.',
  },
]
