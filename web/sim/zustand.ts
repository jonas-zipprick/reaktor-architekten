// Spielt eine Partie mit einem Bot bis zu einer Runde und gibt den Stand als JSON aus (für Screenshots und Tests im Browser).
import { botZug, type BotArt } from '../src/game/bots.ts'
import { neuePartie, type Szenario } from '../src/game/partie.ts'

const [seed = 'bild', szenario = 'zufall', bisRunde = '10', art = 'vorsichtig'] = process.argv.slice(2)
let s = neuePartie({ szenario: szenario as Szenario, spieler: ['Jonas'], seed })
let schutz = 0
while (s.phase !== 'ende' && s.runde < Number(bisRunde) && schutz++ < 2000) {
  const n = botZug(s, art as BotArt)
  if (!n) break
  s = n
}
process.stdout.write(JSON.stringify(s))
