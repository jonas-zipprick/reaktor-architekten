import { neuePartie, type Szenario } from './ablauf.ts'
import { botZug, type BotArt } from './bots.ts'
import type { Balance, CardId, GameState, Mechanics, TileKind } from './types.ts'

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
  felder: Partial<Record<TileKind, number>>
  ende: GameState
}

export function spielePartie(opt: {
  seed: string
  szenario: Szenario
  arten: BotArt[]
  balance?: Balance
  mechanics?: Mechanics
  felder?: TileKind[]
  maxRunden?: number
}): PartieErgebnis {
  let s = neuePartie({
    seed: opt.seed,
    szenario: opt.szenario,
    spieler: opt.arten.map((a, i) => `${a} ${i + 1}`),
    balance: opt.balance,
    mechanics: opt.mechanics,
    felder: opt.felder,
  })
  const max = opt.maxRunden ?? 120
  let schutz = 0
  while (s.phase !== 'ende' && s.runde <= max && schutz++ < max * 3) {
    s = botZug(s, opt.arten[s.aktiv])
    if (s.log.length > 30) s.log = s.log.slice(-30)
  }
  const felder: Partial<Record<TileKind, number>> = {}
  for (const t of s.tiles) felder[t.kind] = (felder[t.kind] ?? 0) + 1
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
    felder,
    ende: s,
  }
}

/** Grobe Einordnung, woran die Kammer gestorben ist. */
export function ursache(s: GameState): string {
  if (!s.ende || s.ende.art === 'freiwillig') return 'lebt noch'
  if (s.ende.art === 'blackout') return 'dritter Blackout'
  const k = s.tiles.find((t) => t.id === s.ende?.kammerId)
  if (!k) return 'unbekannt'
  const p = s.balance.plaetze
  const schwarz = (kind: keyof typeof p) => s.tiles.filter((t) => t.kind === kind)
  const alleKaputt = (kind: keyof typeof p) => schwarz(kind).length > 0 && schwarz(kind).every((t) => (t.chips.schwarz ?? 0) >= p[kind])
  if (alleKaputt('trommel')) return 'Dampftrommel zerstört'
  if ((k.chips.schwarz ?? 0) >= 4) return 'Kammer verschlissen'
  if (alleKaputt('kondensator')) return 'Kondensator ausgefallen'
  return 'trocken gelaufen'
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
  reparaturen: number
  ursachen: Record<string, number>
  karten: Partial<Record<CardId, number>>
}

export function fasseZusammen(ps: PartieErgebnis[]): Zusammenfassung {
  const ursachen: Record<string, number> = {}
  const karten: Partial<Record<CardId, number>> = {}
  for (const p of ps) {
    ursachen[p.ursache] = (ursachen[p.ursache] ?? 0) + 1
    for (const [k, v] of Object.entries(p.ende.stats.karten)) karten[k as CardId] = (karten[k as CardId] ?? 0) + (v ?? 0)
  }
  const runden = ps.map((p) => p.runden)
  const rubel = ps.flatMap((p) => p.rubel)
  const an = ps.filter((p) => p.angefahren > 0).map((p) => p.angefahren)
  const buch = ps.flatMap((p) => p.ende.stats.schichtBuch.map((b) => b.runden))
  return {
    partien: ps.length,
    rundenMedian: quantil(runden, 0.5),
    runden10: quantil(runden, 0.1),
    runden90: quantil(runden, 0.9),
    rundenMax: runden.length === 0 ? 0 : Math.max(...runden),
    ueberleben: ps.filter((p) => p.abgebrochen).length / Math.max(1, ps.length),
    nichtAngefahren: ps.filter((p) => p.angefahren === 0).length / Math.max(1, ps.length),
    anfahrMedian: quantil(an, 0.5),
    rubelMedian: quantil(rubel, 0.5),
    rubelSchnitt: schnitt(rubel),
    wassili: ps.filter((p) => p.wassili).length / Math.max(1, ps.length),
    schichtlaenge: schnitt(buch),
    blackout: schnitt(ps.map((p) => p.ende.stats.blackout)),
    ueberspannung: schnitt(ps.map((p) => p.ende.stats.ueberspannung)),
    strom: schnitt(ps.map((p) => p.ende.stats.strom)),
    reparaturen: schnitt(ps.map((p) => p.ende.stats.reparaturen)),
    ursachen,
    karten,
  }
}
