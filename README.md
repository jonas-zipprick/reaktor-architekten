# Reaktor-Architekten – Bei mir lief er noch!

Ein Brettspiel im Browser: Alle bedienen nacheinander dasselbe sowjetische Kraftwerk, verdienen Rubel und übergeben, bevor es jemand merkt. Allein oder zu mehreren am selben Gerät, ohne Konto und ohne Server.

Die vollständigen Regeln stehen in [REGELN.md](REGELN.md), in der App unter „Menü“ und „Regelheft“.

## Bedienung

- Chip antippen, dann ein leuchtendes Feld antippen. Ziehen geht auch.
- Das Fragezeichen auf einem Feld, Rechtsklick oder langes Drücken erklärt das Feld.
- „Gleich“ zeigt, was am Rundenende von selbst passiert.
- Tasten: `E` beendet die Runde, `Strg+Z` nimmt einen Handgriff zurück, `Esc` legt Chips zurück.
- Das Konstruktionsbüro im Menü enthält Balancewerte, optionale Mechaniken, Zustandseditor, Seeds, Spielstände und Playtest-Berichte.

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
- `web/src/ui`: Brett, Leisten, Regelheft, Konstruktionsbüro
- `web/sim`: automatische Partien ohne Oberfläche

Die App hat bewusst keinen Service Worker und läuft nur online, damit immer der neueste Stand startet. `web/public/sw.js` räumt den früheren ab und muss liegen bleiben. Offene Tabs prüfen selbst auf einen neuen Stand (`web/src/aktualitaet.ts`).

```bash
npm run playtest -- 120                # vier Spielweisen auf beiden Anlagen
npm run playtest -- 80 --hotseat       # drei Spielweisen gegeneinander
npm run playtest -- 60 --felder-wert   # was jedes Zusatzfeld bringt
npm run playtest -- 60 --b handgriffe=5,abbrand=false
node sim/lehre.ts 1000                 # folgt nur den Hinweisen der Einführung
```
