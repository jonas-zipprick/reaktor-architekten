// Folgt nur Wassilis Hinweisen und prüft, ob die Einführung ans Netz und durch die ersten Runden bringt.
import { neuePartie, rundeBeenden, uebergeben } from '../src/game/ablauf.ts'
import { feld } from '../src/game/anlage.ts'
import { griffe, koppeln, pruefe, ziehe } from '../src/game/moves.ts'
import type { Fam } from '../src/game/types.ts'
import { istEingefuehrt, tipp } from '../src/ui/einfuehrung.ts'

const partien = Number(process.argv[2] ?? 200)
const laut = process.argv[3]
let amNetz = 0
let geschmolzen = 0
let fertig = 0
let haengt = 0
const netzRunden: number[] = []
const fertigRunden: number[] = []

for (let i = 0; i < partien; i++) {
  let s = neuePartie({ seed: `lehre-${i}`, szenario: 'lehre', spieler: ['Neu'] })
  let schritte = 0
  while (s.phase === 'spiel' && s.runde < 40 && schritte++ < 280) {
    const t = tipp(s)
    if (laut === String(i)) console.log(`R${s.runde} HG${s.handgriffe}`, t?.text ?? '(nichts)')
    if (istEingefuehrt(s) && !t?.von) {
      fertig++
      fertigRunden.push(s.runde)
      break
    }
    if (t?.schalter) {
      const r = koppeln(s)
      if (r.ok) {
        s = r.state
        continue
      }
      haengt++
      console.log(`lehre-${i} R${s.runde}: „${t.text}“ geht nicht: ${r.grund}`)
    }
    if (t?.von && t.nach) {
      const von = feld(s, t.von)
      const fam = von && griffe(s, von).map((g) => g.fam).find((f: Fam) => pruefe(s, f, t.von as string, t.nach as string).max > 0)
      const max = von && fam ? Math.min(griffe(s, von).find((g) => g.fam === fam)!.max, pruefe(s, fam, t.von, t.nach).max) : 0
      const r = fam ? ziehe(s, { fam, from: t.von, to: t.nach, n: Math.min(max, t.n ?? max), nach: t.platz }) : { ok: false as const, grund: 'kein Griff' }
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
      else haengt++
    } else s = rundeBeenden(s, true).state
  }
  if (s.stats.anfahrRunde > 0) {
    amNetz++
    netzRunden.push(s.stats.anfahrRunde)
  }
  if (s.phase === 'ende') {
    geschmolzen++
    console.log(`lehre-${i} schmilzt in Runde ${s.runde}${s.ende?.wassili ? ' bei Wassili' : ''}`)
  }
}

const median = (x: number[]) => x.sort((a, b) => a - b)[Math.floor(x.length / 2)]
console.log(`${partien} Einführungen: ${amNetz} am Netz (Median Runde ${median(netzRunden)}), ${fertig} abgeschlossen (Median Runde ${median(fertigRunden)}), ${geschmolzen} geschmolzen, ${haengt} unausführbare Hinweise`)
