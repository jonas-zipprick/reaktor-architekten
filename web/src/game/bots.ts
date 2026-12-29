import { plaetzeZahl } from './brett.ts'
import { darfUebergeben, rundeBeenden, stilllegen, uebergeben } from './partie.ts'
import { nextInt } from './rng.ts'
import type { GameState, Ort, Zug } from './types.ts'
import { quelleGrund, ziehe, ziele } from './zuege.ts'

export type BotArt = 'vorsichtig' | 'gierig' | 'wechselnd' | 'planlos'
export const STILLLEGEN_AB = 60
export const BOT_ARTEN: BotArt[] = ['vorsichtig', 'gierig', 'wechselnd', 'planlos']

function kandidaten(s: GameState): Zug[] {
  const out: Zug[] = []
  const quellen: Ort[] = ['fluss', 'vorrat', 'vorrat-verbraucher', 'kiste-uran', 'kiste-stab']
  for (let p = 0; p < plaetzeZahl(s.brett); p++) if (!quelleGrund(s, p)) quellen.push(p)
  for (const von of quellen) {
    if (quelleGrund(s, von)) continue
    for (const nach of ziele(s, von)) out.push({ von, nach, ...(von === 'kiste-stab' ? { wert: 3 } : {}) })
  }
  return out
}

export function botZug(s0: GameState, art: BotArt): GameState {
  let s = s0
  if (s.phase === 'uebergabe') return s
  if (s.runde >= STILLLEGEN_AB) return stilllegen(s)
  const schritte = art === 'gierig' ? 4 : 2
  for (let i = 0; i < schritte && s.handgriffe > 0; i++) {
    const zuege = kandidaten(s)
    if (!zuege.length) break
    const zug = zuege[nextInt(s, zuege.length)]
    const r = ziehe(s, zug)
    if (r.ok) s = r.state
  }
  if (darfUebergeben(s).ok && s.schichtkasse >= (art === 'gierig' ? 8 : 4)) {
    const u = uebergeben(s, true)
    if (u.ok) return u.state
  }
  return rundeBeenden(s, true, false, true).state
}
