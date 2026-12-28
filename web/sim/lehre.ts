// Folgt nur Wassilis Hinweisen und prüft, ob die Einführung ans Netz, durch einen Uranpuls und zur ersten Übergabe bringt.
import { aufbauFertig, neuePartie, platziere, rundeBeenden, uebergeben } from '../src/game/partie.ts'
import { ziehe } from '../src/game/zuege.ts'
import { istEingefuehrt, tipp } from '../src/ui/einfuehrung.ts'
import { vorschau } from '../src/ui/useSpiel.ts'

const partien = Number(process.argv[2] ?? 200)
const laut = process.argv[3]
let amNetz = 0
let geschmolzen = 0
let fertig = 0
let haengt = 0
const netzRunden: number[] = []
const fertigRunden: number[] = []
const endRunden: number[] = []

for (let i = 0; i < partien; i++) {
  let s = neuePartie({ seed: `lehre-${i}`, szenario: 'lehre', spieler: ['Neu'] })
  let schritte = 0
  let gemeldet = false
  while (s.phase !== 'ende' && s.runde < 60 && schritte++ < 600) {
    const t = tipp(s, s.phase === 'spiel' ? vorschau(s).schmilzt : false)
    if (laut === String(i)) console.log(`R${s.runde} HG${s.handgriffe} ${s.phase}`, t?.text ?? '(nichts)')
    if (!gemeldet && istEingefuehrt(s)) {
      gemeldet = true
      fertig++
      fertigRunden.push(s.runde)
    }
    if (s.phase === 'aufbau') {
      const t = tipp(s)
      if (t?.von !== undefined && t.nach !== undefined) {
        const r = ziehe(s, { von: t.von, nach: t.nach, wert: t.wert })
        if (r.ok) s = r.state
        else {
          haengt++
          console.log(`lehre-${i} Aufbau: „${t.text}“ geht nicht: ${r.grund}`)
        }
        continue
      }
      const r = aufbauFertig(s)
      if (r.ok) s = r.state
      else haengt++
      continue
    }
    if (s.phase === 'platzieren') {
      const r = platziere(s, t?.nach as number, true)
      if (r.ok) s = r.state
      else {
        haengt++
        s = rundeBeenden(s, true, true).state
      }
      continue
    }
    if (t?.von !== undefined && t.nach !== undefined) {
      const r = ziehe(s, { von: t.von, nach: t.nach, wert: t.wert })
      if (r.ok) {
        s = r.state
        continue
      }
      haengt++
      console.log(`lehre-${i} R${s.runde}: „${t.text}“ geht nicht: ${r.grund}`)
    }
    if (t?.knopf === 'uebergabe') {
      const r = uebergeben(s, true)
      if (r.ok) s = r.state
      else {
        haengt++
        s = rundeBeenden(s, true).state
      }
    } else s = rundeBeenden(s, true).state
  }
  if (s.stats.anfahrRunde > 0) {
    amNetz++
    netzRunden.push(s.stats.anfahrRunde)
  }
  endRunden.push(s.runde)
  if (s.ende?.art === 'schmelze') {
    geschmolzen++
    console.log(`lehre-${i} schmilzt in Runde ${s.runde}${s.ende?.wassili ? ' bei Wassili' : ''}`)
  }
}

const median = (x: number[]) => x.sort((a, b) => a - b)[Math.floor(x.length / 2)]
console.log(
  `${partien} Einführungen: ${amNetz} am Netz (Median Runde ${median(netzRunden)}), ${fertig} abgeschlossen (Median Runde ${median(fertigRunden)}), ${geschmolzen} geschmolzen, Ende Median Runde ${median(endRunden)}, ${haengt} unausführbare Hinweise`,
)
