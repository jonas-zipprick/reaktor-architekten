# Reaktor-Architekten – Bei mir lief er noch!

Ein Brettspiel im Browser: Alle bedienen nacheinander dasselbe sowjetische Kraftwerk, verdienen Rubel und übergeben, bevor es jemand merkt. Allein oder zu mehreren am selben Gerät, ohne Konto und ohne Server.

Die vollständigen Regeln stehen in [REGELN.md](REGELN.md), in der App unter „Menü“ und „Regelheft“.

## Bedienung

- Teil antippen, dann einen leuchtenden Platz oder eine Ablage antippen. Ziehen geht auch.
- Langes Drücken oder Rechtsklick erklärt jeden Platz, jede Ablage und das Netz.
- Die vier Richtungsknöpfe stehen wie Pfeiltasten. Jeder Knopf zeigt nur einen Pfeil in die Flugrichtung: unten ist Nord nach Süd, oben Süd nach Nord, rechts West nach Ost, links Ost nach West. Ein Klick beendet die Runde. Neutronen, Wärmeteilchen, Turbinenschüsse und die Energie zu den Verbrauchern fliegen nur dorthin.
- Tasten: `1` bis `4` oder N/S/O/W wählen die Richtung, `Strg+Z` nimmt einen Handgriff zurück, `Esc` legt das Teil zurück, Tab und Enter bedienen das Brett.
- Das Konstruktionsbüro im Menü enthält Balancewerte, Seeds, Testszenarien und Playtest-Berichte.

## Entwicklung

Node 22 oder neuer.

```bash
cd web
npm install
npm run dev
npm test
npm run build
```

- `web/src/game`: Regeln ohne Oberfläche, Zufall über Seeds
- `web/src/game/brett.ts`: Quadratraster mit den vier Nachbarn Norden, Osten, Süden und Westen
- `web/src/ui`: Brett, Leisten, Regelheft, Konstruktionsbüro
- `web/sim`: automatische Partien ohne Oberfläche

Die App hat bewusst keinen Service Worker und läuft nur online, damit immer der neueste Stand startet. `web/public/sw.js` räumt den früheren ab und muss liegen bleiben. Offene Tabs prüfen selbst auf einen neuen Stand (`web/src/aktualitaet.ts`).

```bash
npm run playtest -- 50                 # vier Spielweisen auf allen drei Anlagen
npm run playtest -- 40 --hotseat       # drei Spielweisen gegeneinander
npm run playtest -- 40 --nur zufall --b brennstoff=10,elektrizitaet=3
node sim/lehre.ts 200                  # folgt nur den Hinweisen der Einführung
node sim/bretter.ts 100000             # prüft, dass kein Brett unspielbar ist
node sim/trace.ts s3 zufall gierig 12  # eine Partie Runde für Runde als Textbrett
node sim/zustand.ts bild zufall 12 gierig > stand.json   # Spielstand zum Importieren
```
