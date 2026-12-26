import { neuePartie } from '../src/game/ablauf.ts'
import { botZug } from '../src/game/bots.ts'
let nie = 0
for (let i = 0; i < Number(process.argv[2]); i++) {
  let best = 99
  let kinds = ''
  for (const art of ['vorsichtig', 'gierig'] as const) {
    let s = neuePartie({ seed: `s${i}`, szenario: 'zufall', spieler: ['A'] })
    kinds = s.tiles.map((t) => t.kind).join(' ')
    while (s.phase !== 'ende' && s.runde < 14 && !s.warAmNetz) s = botZug(s, art)
    if (s.warAmNetz) best = Math.min(best, s.stats.anfahrRunde)
  }
  if (best === 99) { nie++; console.log(`s${i}`, kinds) }
}
console.log('nie', nie)
