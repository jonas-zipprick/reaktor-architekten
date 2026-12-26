import { neuePartie } from '../src/game/ablauf.ts'
import { botZug, type BotArt } from '../src/game/bots.ts'
import { mergeBalance } from '../src/game/config.ts'
import { risiko } from '../src/game/risiko.ts'
const [sz, art, zahl, b] = process.argv.slice(2)
const patch: Record<string, number> = {}
for (const t of (b ?? '').split(',').filter(Boolean)) { const [k, v] = t.split('='); patch[k] = Number(v) }
const st: number[][] = [], ri: number[][] = [], sw: number[][] = [], ri2: number[][] = []
for (let i = 0; i < Number(zahl); i++) {
  let s = neuePartie({ seed: `v${i}`, szenario: sz as 'lehre', spieler: ['A'], balance: mergeBalance(patch) })
  while (s.phase !== 'ende' && s.runde < 80) {
    const vor = s.stats.strom, r = s.runde, rest = s.tiles.reduce((a, t) => a + (t.kind === 'fluss' ? 0 : t.chips.schwarz ?? 0), 0)
    const vorR = risiko(s, 30)
    s = botZug(s, art as BotArt)
    ;(st[r] ??= []).push(s.stats.strom - vor); (sw[r] ??= []).push(rest); (ri[r] ??= []).push(vorR); (ri2[r] ??= []).push(s.verschleissStufe)
  }
}
const m = (x: number[]) => (x.reduce((a, c) => a + c, 0) / x.length)
for (let r = 1; r < st.length; r += 2) if (st[r]) console.log(`R${r} lebend ${st[r].length} Strom ${m(st[r]).toFixed(1)} Schwarz ${m(sw[r]).toFixed(0)} Risiko vor Zug ${(m(ri[r]) * 100).toFixed(0)}% Stufe ${m(ri2[r]).toFixed(1)}`)
