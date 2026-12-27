import { darfUebergeben, mussUebergeben, antreten, rundeBeenden, uebergeben } from './ablauf.ts'
import { abdampf, alle, amNetz, bedarfJetzt, cloneState, dampf, eins, feld, freiDampf, freiWasser, frisch, heil, kaputt, n, wasser } from './anlage.ts'
import { fuehreAus, koppeln, legalMoves, pruefe, uranMitEins } from './moves.ts'
import { istNass, istUran, nachbarn } from './gitter.ts'
import { nextInt } from './rng.ts'
import { risiko } from './risiko.ts'
import { anlageLaeuft } from './round.ts'
import type { GameState, Move, Tile } from './types.ts'

export type BotArt = 'vorsichtig' | 'gierig' | 'planlos' | 'wechselnd' | 'repariert'
export const BOT_ARTEN: BotArt[] = ['vorsichtig', 'gierig', 'planlos', 'wechselnd', 'repariert']

interface Gewicht {
  weitblick: number
  geld: number
  rost: number
  spannung: number
  waerme: number
  /** Ab diesem Risiko wird übergeben. */
  mut: number
  /** Was ein sicheres Ende in Punkten kostet. */
  angst: number
}

const GEWICHT: Record<BotArt, Gewicht> = {
  vorsichtig: { weitblick: 4, geld: 1.2, rost: 0.7, spannung: 0.7, waerme: 1.2, mut: 0.06, angst: 130 },
  gierig: { weitblick: 3, geld: 2.5, rost: 0.35, spannung: 0.3, waerme: 0.5, mut: 0.3, angst: 25 },
  wechselnd: { weitblick: 4, geld: 1.6, rost: 0.8, spannung: 0.5, waerme: 0.9, mut: 1, angst: 60 },
  planlos: { weitblick: 1, geld: 1, rost: 0, spannung: 0, waerme: 0, mut: 1, angst: 0 },
  repariert: { weitblick: 4, geld: 1.2, rost: 0.7, spannung: 0.7, waerme: 1.2, mut: 0.06, angst: 130 },
}

/** Wie weh ein schwarzer Chip auf diesem Feld tut. */
function rostWert(s: GameState, t: Tile): number {
  const k = n(t, 'schwarz')
  if (k === 0) return 0
  if (t.kind === 'fluss') return k * 0.5
  if (t.kind === 'endlager' || t.kind === 'filter') return k * 0.12
  const wichtig: Partial<Record<Tile['kind'], number>> = {
    kammer: 2.2, trommel: 1, turbine: 1.2, generator: 1.2, kondensator: 1, stab: 1.4, werkstatt: 0.6, becken: 0.5,
    tauscher: 0.7, bypass: 0.5, druck: 0.3, entgaser: 0.6, kuehlturm: 0.5, sicherheit: 0.4, bremse: 0.2, automatik: 0.2, notaus: 0.2,
  }
  const w = wichtig[t.kind] ?? 0.5
  return w * k + (kaputt(s, t) ? w * 2.5 : 0) + (heil(s, t) === 1 ? w : 0)
}

export function bewerte(s: GameState, g: Gewicht): number {
  let v = 0
  let lauf = s
  let nutz = 1
  let bestDreh = -9
  for (let r = 1; r <= g.weitblick; r++) {
    const kasse = lauf.schichtkasse
    const a = anlageLaeuft(lauf, 'leise')
    if (a.geschmolzen || a.stillgelegt) return v - (r === 1 ? 900 : r === 2 ? 60 : r === 3 ? 14 : 5)
    v += (a.state.schichtkasse - kasse) * g.geld * nutz
    lauf = a.state
    if (!amNetz(lauf) && heil(lauf, eins(lauf, 'turbine')) > 0) {
      const dreh = n(eins(lauf, 'turbine'), 'dreh')
      bestDreh = Math.max(bestDreh, 6 - Math.abs(dreh - s.balance.syncDrehzahl) * 1.2 - r * 0.8)
    }
    for (const k of alle(lauf, 'kammer')) {
      const h = n(k, 'waerme')
      v -= g.waerme * h * h * 0.35 * nutz
      for (const w of k.uranWurf ?? []) if (w > 3) v -= g.waerme * (w - 3) * (w - 3) * 0.3 * nutz
      if (n(k, 'uran') > 0 && umsUran(k).nass === 0) v -= g.waerme * 3.2 * nutz
    }
    v -= g.spannung * Math.abs(lauf.spannung) * nutz * 0.6
    nutz *= 0.8
  }
  if (!amNetz(s)) v -= 14 - Math.max(-6, bestDreh)
  for (const t of lauf.tiles) v -= rostWert(lauf, t) * g.rost
  let reserve = 0
  for (const t of lauf.tiles) reserve += wasser(t) * (t.kind === 'kammer' ? 0.35 : 0.2)
  v += Math.min(4, reserve)
  v -= n(eins(lauf, 'fluss'), 'gruen') * 0.25
  // Nur Dampf auf der Turbine wird diese Runde Strom. Trommel und Kammer muss der Spieler erst tragen.
  if (amNetz(lauf)) v += Math.min(n(eins(lauf, 'netz'), 'strom') + n(eins(lauf, 'turbine'), 'dreh'), bedarfJetzt(lauf)) * 0.3
  v -= (abdampf(eins(lauf, 'turbine')) + wasser(eins(lauf, 'turbine'))) * 0.8
  for (const k of alle(lauf, 'kammer')) v -= dampf(k) * 0.45
  for (const t of alle(lauf, 'tauscher')) v -= dampf(t) * 0.45
  for (const t of alle(lauf, 'trommel')) v -= dampf(t) * 0.2
  return v
}

/** Schafft Wasser und übrigen Dampf von der Turbine, dann frischen Dampf auf die Turbine. Eine Trommel nimmt Dampf nur auf, wenn sie da ist. */
function trageDampf(s: GameState, wege?: Move[]): void {
  const turbine = eins(s, 'turbine')
  const trommel = alle(s, 'trommel').find((t) => !kaputt(s, t))
  while (s.handgriffe > 0 && wasser(turbine) > 0) {
    const kammer = alle(s, 'kammer').find((k) => luft(s, k) > 0 && pruefe(s, 'wasser', turbine.id, k.id).max > 0)
    const kond = alle(s, 'kondensator').find((k) => freiWasser(s, k) > 0)
    const ziel = kammer ?? kond ?? eins(s, 'fluss')
    const m = legalMoves(s)
      .filter((x) => x.fam === 'wasser' && x.from === turbine.id && x.to === ziel.id && (ziel !== kammer || x.n <= luft(s, ziel)))
      .sort((a, b) => b.n - a.n)[0]
    if (!m) break
    fuehreAus(s, m)
    wege?.push(m)
  }
  while (s.handgriffe > 0 && abdampf(turbine) > 0) {
    const kond = alle(s, 'kondensator').find((k) => freiWasser(s, k) > 0)
    const ziel = kond ?? eins(s, 'fluss')
    const m = legalMoves(s)
      .filter((x) => x.fam === 'dampf' && x.from === turbine.id && x.to === ziel.id)
      .sort((a, b) => b.n - a.n)[0]
    if (!m) break
    fuehreAus(s, m)
    wege?.push(m)
  }
  const knapp = () => alle(s, 'kammer').some((k) => n(k, 'uran') > 0 && umsUran(k).nass < 2 && umsUran(k).frei.length > 0)
  const tragbar = (quelle: Tile) => dampf(quelle)
  const quellen = () => [...alle(s, 'kammer'), ...alle(s, 'tauscher'), ...(trommel ? [trommel] : [])]
  if (trommel) {
    for (const quelle of [...alle(s, 'kammer'), ...alle(s, 'tauscher')]) {
      while (s.handgriffe > (knapp() ? 1 : 0) && tragbar(quelle) > 0 && freiDampf(s, trommel) <= 0 && dampf(trommel) > 0 && freiDampf(s, turbine) > 0) {
        const frei = legalMoves(s)
          .filter((x) => x.fam === 'dampf' && x.from === trommel.id && x.to === turbine.id)
          .sort((a, b) => b.n - a.n)[0]
        if (!frei) break
        fuehreAus(s, frei)
        wege?.push(frei)
      }
      while (s.handgriffe > (knapp() ? 1 : 0) && tragbar(quelle) > 0 && freiDampf(s, trommel) > 0) {
        const m = legalMoves(s)
          .filter((x) => x.fam === 'dampf' && x.from === quelle.id && x.to === trommel.id && x.n <= tragbar(quelle))
          .sort((a, b) => b.n - a.n)[0]
        if (!m) break
        fuehreAus(s, m)
        wege?.push(m)
      }
    }
  }
  const dreh = n(turbine, 'dreh')
  const liefern = amNetz(s) ? Math.min(dreh, Math.max(0, bedarfJetzt(s) - s.spannung)) : 0
  const ziel = amNetz(s)
    ? Math.max(liefern, s.balance.syncDrehzahl - Math.max(0, dreh - liefern))
    : Math.max(0, s.balance.syncDrehzahl - dreh)
  const kammerVoll = () => alle(s, 'kammer').some((k) => dampf(k) > 0 && freiWasser(s, k) <= 0)
  for (const quelle of quellen()) {
    while (s.handgriffe > (knapp() ? 1 : 0) && tragbar(quelle) > 0 && (frisch(turbine) < ziel || kammerVoll()) && freiDampf(s, turbine) > 0) {
      const m = legalMoves(s)
        .filter((x) => x.fam === 'dampf' && x.from === quelle.id && x.to === turbine.id && x.n <= tragbar(quelle) && (kammerVoll() || frisch(turbine) + x.n <= ziel))
        .sort((a, b) => b.n - a.n)[0]
      if (!m) break
      fuehreAus(s, m)
      wege?.push(m)
    }
  }
}

function wendeAn(s: GameState, m: Move): GameState {
  const next = cloneState(s)
  fuehreAus(next, m)
  return next
}

function fuelleWasser(s: GameState, ziel: Tile, braucht: number, wege: Move[]): void {
  const da = () => ziel.kind === 'kammer' || ziel.kind === 'tauscher' ? wasser(ziel) + dampf(ziel) : wasser(ziel)
  while (s.handgriffe > 0 && da() < braucht) {
    const quelle = [eins(s, 'turbine'), ...alle(s, 'kondensator'), ...alle(s, 'becken')].sort((a, b) => wasser(b) - wasser(a))[0]
    const von = quelle && wasser(quelle) > 0 ? quelle : eins(s, 'fluss')
    const m = legalMoves(s)
      .filter((x) => x.fam === 'wasser' && x.from === von.id && x.to === ziel.id)
      .sort((a, b) => b.n - a.n)[0]
    if (!m) return
    fuehreAus(s, m)
    wege.push(m)
  }
}

/** Freie Kammerplätze, die man mit Wasser füllen darf. Zwei bleiben für die Wärme frei. */
function luft(s: GameState, k: Tile): number {
  return k.kind === 'kammer' ? freiWasser(s, k) - 2 : freiWasser(s, k)
}

/** Was rund um Uran und Wärme in der Kammer liegt. */
export function umsUran(k: Tile) {
  const g = k.gitter ?? []
  const L = g.length
  const uran = g.map((z, i) => (istUran(z?.chip) ? i : -1)).filter((i) => i >= 0)
  const neben = [...new Set(uran.flatMap((i) => nachbarn(L, i)))].filter((j) => !istUran(g[j]?.chip))
  const steigt = uran.filter((i) => nachbarn(L, i).some((j) => istUran(g[j]?.chip)) && !nachbarn(L, i).some((j) => g[j]?.chip === 'absorption'))
  const bremst = g.map((z, i) => (z?.chip === 'absorption' && nachbarn(L, i).some((j) => istUran(g[j]?.chip) && nachbarn(L, j).some((m) => istUran(g[m]?.chip))) ? i : -1)).filter((i) => i >= 0)
  const warm = g.map((z, i) => (z?.chip === 'waerme' ? i : -1)).filter((i) => i >= 0)
  return {
    uran,
    frei: neben.filter((j) => g[j] === null),
    nass: neben.filter((j) => istNass(g[j]?.chip)).length,
    steigt,
    bremst,
    /** Wärme, neben der kein Wasser liegt, das sie aufnehmen könnte. */
    kalteWaerme: warm.filter((i) => !nachbarn(L, i).some((j) => istNass(g[j]?.chip) && g[j]!.wurf < 6)).length,
  }
}

function fuelleKammer(s: GameState, kammer: Tile, wege: Move[]): void {
  const um = umsUran(kammer)
  const fehlt = Math.min(luft(s, kammer), Math.min(um.frei.length, Math.max(0, 3 * um.uran.length - um.nass)) + um.kalteWaerme)
  if (fehlt <= 0) return
  fuelleWasser(s, kammer, wasser(kammer) + dampf(kammer) + fehlt, wege)
}

/** Eine volle Kammer kann Wärme nirgends ablegen. Der heißeste Dampf geht dann zuerst hinaus. */
function entlasteKammern(s: GameState, wege: Move[]): void {
  for (const kammer of alle(s, 'kammer')) {
    for (let schutz = 0; schutz < 4 && s.handgriffe > 0 && dampf(kammer) > 0; schutz++) {
      const nachher = feld(anlageLaeuft(s, 'leise').state, kammer.id)
      const eng = freiWasser(s, kammer) <= 1 || (nachher ? n(nachher, 'waerme') > n(kammer, 'waerme') : false)
      if (!eng) break
      const g = kammer.gitter ?? []
      const von = g.reduce((best, z, i) => (z && istNass(z.chip) && z.wurf >= 2 && (best < 0 || z.wurf > g[best]!.wurf) ? i : best), -1)
      if (von < 0) break
      const ziel = [eins(s, 'turbine'), ...alle(s, 'trommel'), ...alle(s, 'kondensator'), ...alle(s, 'sicherheit'), eins(s, 'fluss')]
        .find((t) => t && !kaputt(s, t) && pruefe(s, 'dampf', kammer.id, t.id).max > 0)
      if (!ziel) break
      const m: Move = { fam: 'dampf', from: kammer.id, to: ziel.id, n: 1, von }
      fuehreAus(s, m)
      wege.push(m)
    }
  }
}

/** Bremst Uran, das neben Uran hoch steigt, und holt Absorption zurück, die nichts mehr bremst. */
function steuereKern(s: GameState, wege: Move[]): void {
  for (const kammer of alle(s, 'kammer')) {
    for (let schutz = 0; schutz < 4 && s.handgriffe > 0; schutz++) {
      const g = kammer.gitter ?? []
      const um = umsUran(kammer)
      const hoch = um.steigt.filter((i) => g[i]!.wurf >= 3)
      const platz = hoch.flatMap((i) => nachbarn(g.length, i)).find((j) => g[j] === null)
      const stab = alle(s, 'stab').find((t) => n(t, 'absorption') > 0 && !kaputt(s, t))
      if (platz === undefined || !stab || pruefe(s, 'absorption', stab.id, kammer.id).max <= 0) break
      const m: Move = { fam: 'absorption', from: stab.id, to: kammer.id, n: 1, nach: platz }
      fuehreAus(s, m)
      wege.push(m)
    }
    const ueber = n(kammer, 'absorption') - umsUran(kammer).bremst.length
    for (let i = 0; i < ueber && s.handgriffe > 0; i++) {
      const stab = alle(s, 'stab').find((t) => !kaputt(s, t) && heil(s, t) - n(t, 'absorption') > 0)
      if (!stab) break
      const g = kammer.gitter ?? []
      const bremst = umsUran(kammer).bremst
      const von = g.findIndex((z, j) => z?.chip === 'absorption' && !bremst.includes(j))
      if (von < 0 || pruefe(s, 'absorption', kammer.id, stab.id).max <= 0) break
      const m: Move = { fam: 'absorption', from: kammer.id, to: stab.id, n: 1, von }
      fuehreAus(s, m)
      wege.push(m)
    }
  }
  entlasteKammern(s, wege)
  for (let schutz = 0; schutz < 3 && s.handgriffe > 0 && anlageLaeuft(s, 'leise').geschmolzen; schutz++) {
    const kammer = alle(s, 'kammer').find((k) => uranMitEins(k) > 0)
    if (!kammer) break
    const m = legalMoves(s).find((x) => x.fam === 'uran' && x.from === kammer.id && x.to === 'lager-1')
    if (!m) break
    fuehreAus(s, { ...m, n: 1 })
    wege.push({ ...m, n: 1 })
  }
}

function sichereKammern(s: GameState, wege: Move[]): void {
  steuereKern(s, wege)
  for (const k of alle(s, 'kammer')) {
    if (n(k, 'uran') <= 0 && n(k, 'waerme') <= 0) continue
    fuelleKammer(s, k, wege)
  }
}

function ladeFrisch(s: GameState, wege: Move[]): void {
  const kammern = alle(s, 'kammer')
  const lager = eins(s, 'lager')
  for (const k of kammern) {
    if (k !== kammern[0] && n(k, 'uran') === 0) continue
    if (n(k, 'uran') > 0 || s.handgriffe <= 0) continue
    if (wasser(k) <= 0 && s.handgriffe < 2) continue
    if (freiWasser(s, k) <= 0) continue
    const m = legalMoves(s)
      .filter((x) => x.fam === 'uran' && x.from === lager.id && x.to === k.id)
      .sort((a, b) => a.n - b.n)[0]
    if (!m) continue
    fuehreAus(s, { ...m, n: 1 })
    wege.push({ ...m, n: 1 })
  }
}

/** Trägt schwarze Chips weg, bevor irgendetwas anderes geschieht. Die Kammer gibt nichts her. */
function repariereZuerst(s: GameState): void {
  for (let schutz = 0; schutz < 24; schutz++) {
    const rost = s.tiles
      .filter((t) => t.kind !== 'fluss' && t.kind !== 'endlager' && t.kind !== 'filter' && n(t, 'schwarz') > 0)
      .filter((t) => legalMoves(s).some((m) => m.fam === 'schwarz' && m.from === t.id))
      .sort((a, b) => heil(s, a) - heil(s, b) || n(b, 'schwarz') - n(a, 'schwarz'))[0]
    if (!rost) return
    const ziel = s.tiles.find((t) => t.kind === 'endlager' && heil(s, t) > 0)?.id ?? 'fluss-1'
    const m = legalMoves(s)
      .filter((x) => x.fam === 'schwarz' && x.from === rost.id && x.to === ziel)
      .sort((a, b) => b.n - a.n)[0]
    if (!m) return
    fuehreAus(s, m)
  }
}

function raeumeNebenfelder(s: GameState): void {
  for (const turm of alle(s, 'kuehlturm')) {
    if (s.handgriffe <= 0 || n(turm, 'waerme') <= 0) continue
    const tauscher = alle(s, 'tauscher').find((t) => !kaputt(s, t))
    const ziel = tauscher ?? eins(s, 'fluss')
    const m = legalMoves(s)
      .filter((x) => x.fam === 'waerme' && x.from === turm.id && x.to === ziel.id)
      .sort((a, b) => b.n - a.n)[0]
    if (m) fuehreAus(s, m)
  }
  for (const bremse of alle(s, 'bremse')) {
    if (s.handgriffe <= 0 || n(bremse, 'dreh') <= 0) continue
    const m = legalMoves(s).find((x) => x.fam === 'dreh' && x.from === bremse.id && x.to === 'fluss-1')
    if (m) fuehreAus(s, m)
  }
}

function fuelleTauscher(s: GameState, wege: Move[]): void {
  for (const t of alle(s, 'tauscher')) {
    if (kaputt(s, t)) continue
    fuelleWasser(s, t, Math.max(0, heil(s, t) - (t.chips.dampf ?? 0) - (t.chips.strahldampf ?? 0)), wege)
  }
}

/**
 * Anfahren mit Plan: Uranmenge wählen, Wasser nachtragen und durchrechnen, wann die Turbine
 * auf Netzdrehzahl ist. Ohne Aussicht darauf entscheidet die allgemeine Suche.
 */
/** Macht die Turbine frei und trägt so viel Dampf hin, dass die Drehzahl nach der Stromabgabe wieder steigen kann. */
function halteTurbine(s: GameState): void {
  trageDampf(s)
  const turbine = eins(s, 'turbine')
  for (const kond of alle(s, 'kondensator')) {
    while (s.handgriffe > 0 && freiWasser(s, kond) <= 0) {
      const kammer = alle(s, 'kammer').find((k) => luft(s, k) > 0)
      if (!kammer) break
      const m = legalMoves(s)
        .filter((x) => x.fam === 'wasser' && x.from === kond.id && x.to === kammer.id && x.n <= luft(s, kammer))
        .sort((a, b) => b.n - a.n)[0]
      if (!m) break
      fuehreAus(s, m)
    }
  }
  trageDampf(s)
  for (const quelle of [...alle(s, 'kammer'), ...alle(s, 'tauscher')]) {
    while (s.handgriffe > 0 && dampf(quelle) > 0 && freiDampf(s, turbine) > 0 && n(turbine, 'dreh') + frisch(turbine) < s.balance.maxDrehzahl) {
      const m = legalMoves(s)
        .filter((x) => x.fam === 'dampf' && x.from === quelle.id && x.to === turbine.id)
        .sort((a, b) => b.n - a.n)[0]
      if (!m) break
      fuehreAus(s, m)
    }
  }
}

function liefereStrom(s: GameState, wege?: Move[]): void {
  if (!amNetz(s)) return
  const netz = eins(s, 'netz')
  const turbine = eins(s, 'turbine')
  const soll = Math.max(0, bedarfJetzt(s) - s.spannung - n(netz, 'strom'))
  let fehlt = Math.min(soll, n(turbine, 'dreh'), Math.max(0, s.balance.spannungsgrenze - 1 - s.spannung))
  while (s.handgriffe > 0 && fehlt > 0) {
    const m = legalMoves(s)
      .filter((x) => x.fam === 'strom' && x.from === turbine.id && x.to === netz.id && x.n <= fehlt)
      .sort((a, b) => b.n - a.n)[0]
    if (!m) break
    fuehreAus(s, m)
    wege?.push(m)
    fehlt -= m.n
  }
}

function fahreAn(s: GameState): Move[] | null {
  if (amNetz(s) || heil(s, eins(s, 'turbine')) <= 0) return null
  if (s.achtErreicht || n(eins(s, 'turbine'), 'dreh') >= s.balance.syncDrehzahl) return []
  let best: Move[] | null = null
  let hoch = Infinity
  const starts: (Move | null)[] = [null, ...legalMoves(s).filter((m) => m.fam === 'uran' && m.n === 1)]
  for (const start of starts) {
    const z = cloneState(s)
    const weg: Move[] = []
    trageDampf(z, weg)
    if (start) {
      fuehreAus(z, start)
      weg.push(start)
    }
    steuereKern(z, weg)
    for (const k of alle(z, 'kammer')) if (n(k, 'uran') > 0) fuelleKammer(z, k, weg)
    fuelleTauscher(z, weg)
    if (risiko(z, 16) > 0.1) continue
    let lauf = z
    for (let r = 1; r <= 10; r++) {
      const a = anlageLaeuft(lauf, 'leise')
      if (a.geschmolzen || a.stillgelegt) break
      lauf = a.state
      const fehlt = Math.max(0, s.balance.syncDrehzahl - n(eins(lauf, 'turbine'), 'dreh'))
      const wert = r + fehlt * 1.5
      if (fehlt === 0 && wert < hoch) {
        hoch = wert
        best = weg
      }
      lauf.handgriffe = s.balance.handgriffe
      trageDampf(lauf)
      steuereKern(lauf, [])
      for (const k of alle(lauf, 'kammer')) if (n(k, 'uran') > 0) fuelleKammer(lauf, k, [])
      fuelleTauscher(lauf, [])
    }
  }
  return best
}

/** Schmale Strahlsuche über die Handgriffe einer Runde. */
export function plane(s: GameState, art: BotArt, breite = 3): Move[] {
  const anfahrt = fahreAn(s)
  if (anfahrt) return anfahrt
  const g = GEWICHT[art]
  type Ast = { s: GameState; wert: number; weg: Move[] }
  let best: Ast = { s, wert: bewerte(s, g), weg: [] }
  let strahl: Ast[] = [best]
  const kandidaten: Ast[] = [best]
  while (strahl[0].weg.length < 9) {
    const neu: Ast[] = []
    for (const ast of strahl) {
      for (const m of legalMoves(ast.s)) {
        if (m.fam === 'strom' || m.fam === 'absorption') continue
        if (m.fam === 'uran' && feld(ast.s, m.from)?.kind === 'kammer') continue
        const z = wendeAn(ast.s, m)
        neu.push({ s: z, wert: bewerte(z, g), weg: [...ast.weg, m] })
      }
    }
    if (neu.length === 0) break
    neu.sort((a, b) => b.wert - a.wert)
    strahl = neu.slice(0, breite)
    kandidaten.push(...strahl)
  }
  kandidaten.sort((a, b) => b.wert - a.wert)
  let hoch = -Infinity
  for (const k of kandidaten.slice(0, 7)) {
    const wert = k.wert - 0.02 * k.weg.length - risiko(k.s, 16) * g.angst
    if (wert > hoch) {
      hoch = wert
      best = k
    }
  }
  return best.weg
}

export interface Zuege {
  state: GameState
  beendet: boolean
}

export function willUebergeben(s: GameState, art: BotArt): boolean {
  if (!darfUebergeben(s).ok) return false
  if (mussUebergeben(s)) return true
  if (art === 'planlos') {
    const holder = { rng: (s.rng ^ (s.runde * 7919)) >>> 0 }
    return nextInt(holder, 6) === 0
  }
  if (art === 'wechselnd') return amNetz(s) && s.rundenInSchicht >= 1 && s.schichtkasse >= 0
  const weg = plane(s, art)
  let z = s
  for (const m of weg) z = wendeAn(z, m)
  const a = anlageLaeuft(z, 'leise')
  const droht = Boolean(a.geschmolzen) || a.stillgelegt || risiko(z, 24) > GEWICHT[art].mut
  if (art === 'vorsichtig' || art === 'repariert') return droht || (s.handgriffe <= 2 && s.schichtkasse > 0)
  return droht && s.schichtkasse > 0
}

/** Spielt eine Runde (oder übergibt). */
export function botZug(s: GameState, art: BotArt): GameState {
  if (s.phase === 'uebergabe') return antreten(s)
  if (willUebergeben(s, art)) {
    const r = uebergeben(s, true)
    if (r.ok) return r.state
  }
  let z = s
  if (art === 'repariert') repariereZuerst(z)
  if (art === 'planlos') {
    const holder = { rng: (s.rng ^ (s.runde * 104729)) >>> 0 }
    for (let i = 0; i < 12; i++) {
      const moves = legalMoves(z)
      if (moves.length === 0) break
      z = wendeAn(z, moves[nextInt(holder, moves.length)])
    }
    return rundeBeenden(z, true).state
  }
  if (z.phase !== 'spiel') return z
  if (!amNetz(z) && (z.achtErreicht || n(eins(z, 'turbine'), 'dreh') >= z.balance.syncDrehzahl)) {
    const k = koppeln(z)
    if (k.ok) z = k.state
  }
  liefereStrom(z)
  trageDampf(z)
  ladeFrisch(z, [])
  steuereKern(z, [])
  for (const k of alle(z, 'kammer')) if (n(k, 'uran') > 0 || n(k, 'waerme') > 0) fuelleKammer(z, k, [])
  sichereKammern(z, [])
  for (const m of plane(z, art)) z = wendeAn(z, m)
  steuereKern(z, [])
  trageDampf(z)
  ladeFrisch(z, [])
  steuereKern(z, [])
  for (const k of alle(z, 'kammer')) if (n(k, 'uran') > 0 || n(k, 'waerme') > 0) fuelleKammer(z, k, [])
  fuelleTauscher(z, [])
  raeumeNebenfelder(z)
  trageDampf(z)
  sichereKammern(z, [])
  for (const t of z.tiles) {
    if (z.handgriffe <= 0) break
    if (t.kind !== 'kammer' && t.kind !== 'turbine' && t.kind !== 'trommel') continue
    if (heil(z, t) > 1 || n(t, 'schwarz') === 0) continue
    if (t.kind === 'kammer' && n(t, 'uran') > 0) continue
    const m = legalMoves(z).find((x) => x.fam === 'schwarz' && x.from === t.id && x.to === 'fluss-1')
    if (m) fuehreAus(z, m)
  }
  if (!amNetz(z) && (z.achtErreicht || n(eins(z, 'turbine'), 'dreh') >= z.balance.syncDrehzahl)) {
    const k = koppeln(z)
    if (k.ok) z = k.state
  }
  halteTurbine(z)
  liefereStrom(z)
  entlasteKammern(z, [])
  return rundeBeenden(z, true).state
}
