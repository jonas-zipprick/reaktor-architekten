# Reaktor-Architekten – Bei mir lief er noch!

Spielbarer Browser-Prototyp eines Schichtleiter-Brettspiels. Keine Installation, kein Konto, kein Server.

## Starten

```bash
cd web
npm install
npm run dev
```

Die angezeigte Adresse im Browser öffnen. Für das Telefon dieselbe Seite im lokalen Netz oder nach der Veröffentlichung öffnen.

## Tests

```bash
cd web
npm test
```

## Bedienung

- Anlage aufbauen, Plättchen antippen, Aktionen im unteren Menü wählen.
- Wasser: Quelle antippen, „Wasser von hier bewegen“, dann das Ziel.
- Spielfeld mit einem Finger verschieben, mit zwei Fingern zoomen.
- Entwicklermodus, Regelannahmen und Playtest-Bericht sind in der Partie erreichbar.

Die Spiellogik liegt in `web/src/game` und ist von der Oberfläche getrennt.

Netzspannung, Bedarfskarten, Fluss und radioaktive Kreisläufe sind Teil der Partie. Alle neuen Zahlenwerte stehen im Entwicklermodus. Alte Spielstände werden beim Laden ergänzt.
