// node sim/trace.ts seed lehre|zweite|zufall art maxRunden
import { neuePartie } from '../src/game/partie.ts'
import { botZug, type BotArt } from '../src/game/bots.ts'
import type { GameState, Szenario } from '../src/game/types.ts'

const [seed = 'x', sz = 'zufall', art = 'vorsichtig', max = '60'] = process.argv.slice(2)
let s = neuePartie({ seed, szenario: sz as Szenario, spieler: ['A'] })
const zeichen = (s: GameState, p: number): string => {
  const z = s.plaetze[p]
  const k = s.brett.kern[p] ? '*' : s.brett.endlager[p] ? 'e' : s.brett.lagerhof[p] ? 'l' : ' '
  if (!z) return ` ${k}. `
  const v = z.verseucht ? 'g' : ' '
  const c = { wasser: 'w', uran: 'U', elektrizitaet: 'e', stab: 'S', schwarz: 'x', netz: 'N' }[z.teil]
  return `${k}${c}${z.wert || ' '}${v}`
}
const bild = (s: GameState) => {
  const b = s.brett
  for (let r = 0; r < b.hoehe; r++) {
    let z = r % 2 ? '  ' : ''
    for (let c = 0; c < b.breite; c++) z += zeichen(s, r * b.breite + c)
    console.log('   ' + z)
  }
}
while (s.phase !== 'ende' && s.runde <= Number(max)) {
  console.log(`R${s.runde} S${s.schicht}.${s.rundenInSchicht} HG${s.handgriffe} Kasse ${s.schichtkasse}/${s.players[0].rubel} Schaden ${s.schaden} Brennstoff ${s.stats.abbrand}/${s.balance.brennstoff} Kiste ${s.kiste.uran}/${s.kiste.stab} Fluss ${s.fluss.schwarz}/${s.fluss.gruen}`)
  bild(s)
  const vor = s.log.length
  s = botZug(s, art as BotArt)
  for (const l of s.log.slice(vor)) console.log('     · ' + l.text)
}
console.log(s.phase, s.ende?.kette)
bild(s)
