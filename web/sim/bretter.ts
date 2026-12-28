/**
 * Prüft, dass kein Brett unspielbar sein kann.
 *
 * 1. Jede Seite jedes normalen Teils: keine Wand auf einem Durchgang, alle sechs Plätze hängen innen zusammen,
 *    ein Turbinenplatz liegt direkt am Trafo.
 * 2. Alle Lagen von Netzteil, Endlagerteil und Lagerhof auf den 12 Feldern, mit beiden Seiten: 1320 × 8 = 10 560 Bretter.
 *    Die übrigen 9 Felder bekommen das ungünstigste normale Teil, ringsum dicht bis auf die Durchgänge. Was damit spielbar ist,
 *    ist mit jedem echten Teil spielbar, denn echte Teile haben höchstens weniger Wände am Rand und hängen innen zusammen.
 * 3. Zur Probe zufällige echte Bretter, dazu Lehranlage und Zweite Anlage.
 *
 * Aufruf: node sim/bretter.ts [zufallsbretter]
 */
import { DURCHGAENGE, LEHR_TEILE, RAND, SONDERTEILE, TEILE, ZWEITE_TEILE, baueBrett, netzOrte, pruefeBrett, pruefeSeite, trafoOrte, zufallsTeile } from '../src/game/brett.ts'
import type { Seite } from '../src/game/brett.ts'
import { hashSeed } from '../src/game/rng.ts'
import type { TeilLage } from '../src/game/types.ts'

const zufall = Number(process.argv[2] ?? 100000)
let fehler = 0

let seiten = 0
for (const t of TEILE) {
  if (SONDERTEILE.includes(t.id)) continue
  for (const s of t.seiten) {
    seiten++
    const f = pruefeSeite(s)
    if (f.length) {
      fehler++
      console.log(`${t.id} ${s.name}: ${f.join('; ')}`)
    }
  }
}
console.log(`Seiten normaler Teile geprüft: ${seiten}`)

const durch = Object.values(DURCHGAENGE) as string[]
const PRUEFTEIL: Seite = { name: 'Prüfteil', text: 'ringsum dicht bis auf die Durchgänge', dicht: RAND.filter((k) => !durch.includes(k)) }
const sonder = TEILE.filter((t) => SONDERTEILE.includes(t.id))

let lagen = 0
const felder = Array.from({ length: 12 }, (_, i) => i)
for (const a of felder)
  for (const b of felder)
    for (const c of felder) {
      if (a === b || a === c || b === c) continue
      for (let m = 0; m < 8; m++) {
        lagen++
        const teile: TeilLage[] = []
        const eigene = new Map<TeilLage, Seite>()
        felder.forEach((f) => {
          const k = [a, b, c].indexOf(f)
          const lage: TeilLage = k < 0 ? { id: 'X', seite: 'Prüfteil', x: f % 3, y: Math.floor(f / 3) } : { id: sonder[k].id, seite: sonder[k].seiten[(m >> k) & 1].name, x: f % 3, y: Math.floor(f / 3) }
          teile.push(lage)
          if (k < 0) eigene.set(lage, PRUEFTEIL)
        })
        const brett = baueBrett(3, 4, teile, eigene)
        const fest = new Set(netzOrte(teile, brett.breite))
        const f = pruefeBrett(brett, fest, [])
        if (f.length) {
          fehler++
          if (fehler < 10) console.log(`Netz ${a}, Endlager ${b}, Lagerhof ${c}, Seiten ${m}: ${f.join('; ')}`)
        }
      }
    }
console.log(`Lagen der Sonderteile geprüft: ${lagen}`)

const echt = (teile: TeilLage[], name: string) => {
  const spalten = Math.max(...teile.map((t) => t.x)) + 1
  const reihen = Math.max(...teile.map((t) => t.y)) + 1
  const brett = baueBrett(spalten, reihen, teile)
  const trafos = trafoOrte(teile, brett.breite)
  const f = pruefeBrett(brett, new Set([...trafos, ...netzOrte(teile, brett.breite)]), trafos)
  if (f.length) {
    fehler++
    if (fehler < 20) console.log(`${name}: ${f.join('; ')}`)
  }
}
echt(LEHR_TEILE, 'Lehranlage')
echt(ZWEITE_TEILE, 'Zweite Anlage')
for (let i = 0; i < zufall; i++) echt(zufallsTeile({ rng: hashSeed(`brett|${i}`) }), `Zufallsbrett ${i}`)
console.log(`Echte Bretter geprüft: ${zufall + 2}`)
console.log(fehler ? `${fehler} Fehler` : 'Kein unspielbares Brett.')
process.exit(fehler ? 1 : 0)
