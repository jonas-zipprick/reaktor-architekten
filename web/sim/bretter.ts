/** Prüft das quadratische Brett: vier Nachbarn, jede Kante einer Richtung einmal, Beispiel der Wärme. */
import { kantenDerRunde, RICHTUNGEN } from '../src/game/ausbreitung.ts'
import { baueBrett, nachbarn } from '../src/game/brett.ts'
import { neuePartie } from '../src/game/partie.ts'
import { simulationsTakt } from '../src/game/simulation.ts'

const b = baueBrett(6, 6)
if (nachbarn(b, 0).length !== 2 || nachbarn(b, 7).length !== 4) {
  console.error('Nachbarn stimmen nicht.')
  process.exit(1)
}
for (const richtung of RICHTUNGEN) {
  const kanten = kantenDerRunde(6, 6, richtung)
  const keys = new Set(kanten.map((k) => (k.a < k.b ? `${k.a}-${k.b}` : `${k.b}-${k.a}`)))
  if (keys.size !== kanten.length || kanten.length !== 6 * 5) {
    console.error(`${richtung} wertet Kanten nicht genau einmal.`)
    process.exit(1)
  }
}

const s = neuePartie({ szenario: 'lehre', spieler: ['Sim'], seed: 'brett', balance: { breite: 2, hoehe: 2, richtungFest: 1 } })
s.brett = baueBrett(2, 2)
s.brett.ufer = s.brett.ufer.map(() => false)
s.plaetze = [6, 1, 2, 4].map((wert) => ({ teil: 'wasser', wert, verseucht: false }))
s.balance = { ...s.balance, wasserTausch: 1, uranWasser: 0, uranUran: 0, frequenzTausch: 0, turbineWirkung: 0 }
const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
const werte = lauf.state.plaetze.map((z) => z?.wert).join(' ')
if (werte !== '5 1 3 4') {
  console.error(`Beispiel C ergab ${werte}`)
  process.exit(1)
}
console.log('Quadratisches Brett und Beispiel C geprüft.')
