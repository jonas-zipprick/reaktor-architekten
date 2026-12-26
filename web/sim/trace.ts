import { neuePartie } from '../src/game/ablauf.ts'
import { botZug, type BotArt } from '../src/game/bots.ts'
import { mergeBalance } from '../src/game/config.ts'
const [seed, sz, art, max] = process.argv.slice(2)
let s = neuePartie({ seed, szenario: sz as 'lehre', spieler: ['A'], balance: mergeBalance({}) })
const zeig = () => s.tiles.map((t) => `${t.name}[${Object.entries(t.chips).filter(([, v]) => v).map(([k, v]) => `${k}${v}`).join(' ')}]`).join(' ')
while (s.phase !== 'ende' && s.runde <= Number(max)) {
  console.log(`R${s.runde} S${s.schicht}.${s.rundenInSchicht} H${s.handgriffe} Kasse ${s.schichtkasse}/${s.players[0].rubel} Sp ${s.spannung} Bed ${s.bedarf} ${s.players[0].hand}`)
  console.log('   ' + zeig())
  s = botZug(s, art as BotArt)
}
console.log(s.phase, s.ende, zeig())
