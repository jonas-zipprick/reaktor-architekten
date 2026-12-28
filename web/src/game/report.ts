import { neuePartie, type Szenario } from './partie.ts'
import { botZug, type BotArt } from './bots.ts'
import { NATUR_GRENZE } from './runde.ts'
import type { Balance, GameState, TeilLage } from './types.ts'

export interface PartieErgebnis {
  seed: string
  arten: BotArt[]
  runden: number
  abgebrochen: boolean
  angefahren: number
  rubel: number[]
  ursache: string
  wassili: boolean
  taeter: number
  /** Runden, in denen die Natur werfen musste, und die meisten grünen Scheiben im Fluss. */
  naturWuerfe: number
  flussMax: number
  ende: GameState
}

export function spielePartie(opt: { seed: string; szenario: Szenario; arten: BotArt[]; balance?: Partial<Balance>; teile?: TeilLage[]; maxRunden?: number }): PartieErgebnis {
  let s = neuePartie({ seed: opt.seed, szenario: opt.szenario, spieler: opt.arten.map((a, i) => `${a} ${i + 1}`), balance: opt.balance, teile: opt.teile })
  const max = opt.maxRunden ?? 120
  let schutz = 0
  let naturWuerfe = 0
  let flussMax = 0
  while (s.phase !== 'ende' && s.runde <= max && schutz++ < max * 3) {
    const runde = s.runde
    s = botZug(s, opt.arten[s.aktiv])
    if (s.log.length > 30) s.log = s.log.slice(-30)
    if ((s.runde !== runde || s.ende?.art === 'verseucht') && s.fluss.gruen > NATUR_GRENZE) naturWuerfe++
    flussMax = Math.max(flussMax, s.fluss.gruen)
  }
  return {
    seed: opt.seed,
    arten: opt.arten,
    runden: s.runde,
    abgebrochen: s.phase !== 'ende',
    angefahren: s.stats.anfahrRunde,
    rubel: s.players.map((p, i) => p.rubel + (s.phase !== 'ende' && i === s.aktiv ? s.schichtkasse : 0)),
    ursache: ursache(s),
    wassili: Boolean(s.ende?.wassili),
    taeter: s.aktiv,
    naturWuerfe,
    flussMax,
    ende: s,
  }
}

/** Grobe Einordnung, woran der Kern geschmolzen ist. */
export function ursache(s: GameState): string {
  if (!s.ende) return 'lebt noch'
  if (s.ende.art === 'freiwillig') return 'stillgelegt'
  if (s.ende.art === 'abgebrannt') return 'Brennstoff abgebrannt'
  if (s.ende.art === 'verseucht') return 'Natur verseucht'
  const k = s.ende.kette.at(-1) ?? ''
  if (k.includes('Wärme')) return 'Wärme ohne Platz'
  if (k.includes('Spaltprodukt')) return 'Spaltprodukt ohne Platz'
  return 'Kernschmelze'
}

export function schnitt(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length
}

export function quantil(xs: number[], q: number): number {
  if (xs.length === 0) return 0
  const sort = xs.slice().sort((a, b) => a - b)
  return sort[Math.min(sort.length - 1, Math.floor(q * sort.length))]
}

export interface Zusammenfassung {
  partien: number
  rundenMedian: number
  runden10: number
  runden90: number
  rundenMax: number
  ueberleben: number
  nichtAngefahren: number
  anfahrMedian: number
  rubelMedian: number
  rubelSchnitt: number
  wassili: number
  schichtlaenge: number
  blackout: number
  ueberspannung: number
  strom: number
  spaltprodukte: number
  verseucht: number
  naturGeworfen: number
  naturWuerfe: number
  flussMax: number
  ursachen: Record<string, number>
}

export function fasseZusammen(ps: PartieErgebnis[]): Zusammenfassung {
  const ursachen: Record<string, number> = {}
  for (const p of ps) ursachen[p.ursache] = (ursachen[p.ursache] ?? 0) + 1
  const runden = ps.map((p) => p.runden)
  const rubel = ps.flatMap((p) => p.rubel)
  const an = ps.filter((p) => p.angefahren > 0).map((p) => p.angefahren)
  const buch = ps.flatMap((p) => p.ende.stats.schichtBuch.map((b) => b.runden))
  const anteil = (x: number) => x / Math.max(1, ps.length)
  return {
    partien: ps.length,
    rundenMedian: quantil(runden, 0.5),
    runden10: quantil(runden, 0.1),
    runden90: quantil(runden, 0.9),
    rundenMax: runden.length === 0 ? 0 : Math.max(...runden),
    ueberleben: anteil(ps.filter((p) => p.abgebrochen).length),
    nichtAngefahren: anteil(ps.filter((p) => p.angefahren === 0).length),
    anfahrMedian: quantil(an, 0.5),
    rubelMedian: quantil(rubel, 0.5),
    rubelSchnitt: schnitt(rubel),
    wassili: anteil(ps.filter((p) => p.wassili).length),
    schichtlaenge: schnitt(buch),
    blackout: schnitt(ps.map((p) => p.ende.stats.blackout)),
    ueberspannung: schnitt(ps.map((p) => p.ende.stats.ueberspannung)),
    strom: schnitt(ps.map((p) => p.ende.stats.strom)),
    spaltprodukte: schnitt(ps.map((p) => p.ende.stats.spaltprodukte)),
    verseucht: schnitt(ps.map((p) => p.ende.stats.verseucht)),
    naturGeworfen: anteil(ps.filter((p) => p.naturWuerfe > 0).length),
    naturWuerfe: schnitt(ps.map((p) => p.naturWuerfe)),
    flussMax: quantil(ps.map((p) => p.flussMax), 0.5),
    ursachen,
  }
}
