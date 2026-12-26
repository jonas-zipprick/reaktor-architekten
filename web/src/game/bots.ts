import { darfUebergeben, mussUebergeben, karteSpielbar, kartenZiele, antreten, rundeBeenden, spieleKarte, uebergeben } from './ablauf.ts'
import { abdampf, alle, amNetz, bedarfJetzt, cloneState, dampf, eins, freiDampf, freiWasser, frisch, heil, kaputt, n, wasser } from './anlage.ts'
import { fuehreAus, legalMoves } from './moves.ts'
import { nextInt } from './rng.ts'
import { risiko } from './risiko.ts'
import { uranAugen } from './wasser.ts'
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
    if (!amNetz(lauf) && heil(lauf, eins(lauf, 'generator')) > 0) {
      const dreh = n(eins(lauf, 'turbine'), 'dreh')
      bestDreh = Math.max(bestDreh, 6 - Math.abs(dreh - s.balance.syncDrehzahl) * 1.2 - r * 0.8)
    }
    v -= g.waerme * lauf.kritikalitaet * lauf.kritikalitaet * 0.2 * nutz
    for (const k of alle(lauf, 'kammer')) {
      const h = n(k, 'waerme')
      v -= g.waerme * h * h * 0.35 * nutz
      if (n(k, 'uran') > 0 && wasser(k) === 0) v -= g.waerme * 3.2 * nutz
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
  if (amNetz(lauf)) v += Math.min(dampf(eins(lauf, 'turbine')), bedarfJetzt(lauf)) * 0.3
  v -= abdampf(eins(lauf, 'turbine')) * 0.8
  for (const k of alle(lauf, 'kammer')) v -= dampf(k) * 0.45
  for (const t of alle(lauf, 'tauscher')) v -= dampf(t) * 0.45
  for (const t of alle(lauf, 'trommel')) v -= dampf(t) * 0.2
  return v
}

/** Schafft Abdampf von der Turbine, dann frischen Dampf auf die Turbine. Eine Trommel nimmt Dampf nur auf, wenn sie da ist. */
function trageDampf(s: GameState, wege?: Move[]): void {
  const turbine = eins(s, 'turbine')
  const trommel = alle(s, 'trommel').find((t) => !kaputt(s, t))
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
  const knapp = () => alle(s, 'kammer').some((k) => n(k, 'uran') > 0 && wasser(k) < Math.max(1, s.kritikalitaet + uranAugen(k)))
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
  const ziel = amNetz(s) ? bedarfJetzt(s) : Math.max(0, s.balance.syncDrehzahl - n(turbine, 'dreh'))
  for (const quelle of quellen()) {
    while (s.handgriffe > (knapp() ? 1 : 0) && tragbar(quelle) > 0 && frisch(turbine) < ziel && freiDampf(s, turbine) > 0) {
      const m = legalMoves(s)
        .filter((x) => x.fam === 'dampf' && x.from === quelle.id && x.to === turbine.id && x.n <= tragbar(quelle) && frisch(turbine) + x.n <= ziel)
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
    const quelle = [...alle(s, 'kondensator'), ...alle(s, 'becken')].sort((a, b) => wasser(b) - wasser(a))[0]
    const von = quelle && wasser(quelle) >= 3 ? quelle : eins(s, 'fluss')
    const m = legalMoves(s)
      .filter((x) => x.fam === 'wasser' && x.from === von.id && x.to === ziel.id)
      .sort((a, b) => b.n - a.n)[0]
    if (!m) return
    fuehreAus(s, m)
    wege.push(m)
  }
}

function fuelleKammer(s: GameState, kammer: Tile, wege: Move[]): void {
  const braucht = n(kammer, 'uran') > 0
  const soll = braucht ? Math.max(1, Math.min(6, s.kritikalitaet + Math.max(uranAugen(kammer), n(kammer, 'uran')))) : n(kammer, 'waerme')
  fuelleWasser(s, kammer, soll, wege)
}

function uranZahl(s: GameState): number {
  return alle(s, 'kammer').reduce((a, k) => a + Math.max(uranAugen(k), n(k, 'uran')), 0)
}

function absZahl(s: GameState): number {
  return alle(s, 'kammer').reduce((a, k) => a + n(k, 'absorption'), 0)
}

/** Hält den Balken in einem Bereich, aus dem noch Dampf wird und die Kammer nicht schmilzt. */
function steuereKern(s: GameState, wege: Move[]): void {
  const kammern = alle(s, 'kammer')
  if (kammern.length === 0) return
  const plaetze = Math.max(1, Math.min(...kammern.map((k) => heil(s, k))) * kammern.length)
  const ziel = Math.max(1, Math.min(3, plaetze - 2))
  const zielKammer = () => kammern.find((k) => n(k, 'uran') > 0) ?? kammern[0]
  while (s.handgriffe > 0 && s.kritikalitaet + uranZahl(s) - absZahl(s) > ziel + 1) {
    const stab = alle(s, 'stab').find((t) => n(t, 'absorption') > 0 && !kaputt(s, t))
    const kammer = zielKammer()
    if (stab) {
      const m = legalMoves(s).find((x) => x.fam === 'absorption' && x.from === stab.id && x.to === kammer.id)
      if (m) {
        fuehreAus(s, m)
        wege.push(m)
        continue
      }
    }
    const voll = kammern.find((k) => n(k, 'uran') > 0)
    if (!voll) break
    const m = legalMoves(s)
      .filter((x) => x.fam === 'uran' && x.from === voll.id && x.to === 'lager-1')
      .sort((a, b) => b.n - a.n)[0]
    if (!m) break
    fuehreAus(s, m)
    wege.push(m)
  }
  while (s.handgriffe > 0 && uranZahl(s) > 0 && s.kritikalitaet + uranZahl(s) - absZahl(s) < ziel && absZahl(s) > 0) {
    const stab = alle(s, 'stab').find((t) => !kaputt(s, t) && heil(s, t) - n(t, 'absorption') > 0)
    const kammer = kammern.find((k) => n(k, 'absorption') > 0)
    if (!stab || !kammer) break
    const m = legalMoves(s).find((x) => x.fam === 'absorption' && x.from === kammer.id && x.to === stab.id)
    if (!m) break
    fuehreAus(s, m)
    wege.push(m)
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
    if (s.kritikalitaet + 3 - absZahl(s) > heil(s, k)) continue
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
  if (s.handgriffe > 0) {
    const entgaser = alle(s, 'entgaser').find((t) => !kaputt(s, t) && (t.chips.dampf ?? 0) + (t.chips.strahldampf ?? 0) === 0)
    const quelle = [...alle(s, 'trommel'), ...alle(s, 'kammer')].find((t) => (t.chips.dampf ?? 0) + (t.chips.strahldampf ?? 0) > 1)
    if (entgaser && quelle) {
      const m = legalMoves(s).find((x) => x.fam === 'dampf' && x.from === quelle.id && x.to === entgaser.id && x.n === 1)
      if (m) fuehreAus(s, m)
    }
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
function fahreAn(s: GameState): Move[] | null {
  if (amNetz(s) || heil(s, eins(s, 'generator')) <= 0 || heil(s, eins(s, 'turbine')) <= 0) return null
  const stecker = legalMoves(s).find((m) => m.fam === 'stecker')
  if (stecker && Math.abs(n(eins(s, 'turbine'), 'dreh') - s.balance.syncDrehzahl) <= 1) return [stecker]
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
      const fehlt = Math.abs(n(eins(lauf, 'turbine'), 'dreh') - s.balance.syncDrehzahl)
      const wert = r + fehlt * 1.5
      if (fehlt <= 1 && wert < hoch) {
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
  if (anfahrt) {
    // Nach dem Einstecken sind meist noch Handgriffe übrig, um Wasser nachzutragen.
    const nach = anfahrt.reduce(wendeAn, s)
    return amNetz(nach) ? [...anfahrt, ...plane(nach, art, breite)] : anfahrt
  }
  const g = GEWICHT[art]
  type Ast = { s: GameState; wert: number; weg: Move[] }
  let best: Ast = { s, wert: bewerte(s, g), weg: [] }
  let strahl: Ast[] = [best]
  const kandidaten: Ast[] = [best]
  while (strahl[0].weg.length < 9) {
    const neu: Ast[] = []
    for (const ast of strahl) {
      for (const m of legalMoves(ast.s)) {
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

function versucheKarte(s: GameState, art: BotArt): GameState {
  const p = s.players[s.aktiv]
  if (p.hand.length === 0 || s.karteGespielt) return s
  const g = GEWICHT[art]
  const basis = bewerte(s, g)
  let best = s
  let bestWert = basis + (p.hand.length >= s.balance.kartenMax ? 0.4 : 1.6)
  p.hand.forEach((karte, i) => {
    if (karte === 'sitzung' || karte === 'ueberstunden') return
    if (karte === 'moskau' && ![eins(s, 'turbine'), ...alle(s, 'kammer'), ...alle(s, 'trommel'), ...alle(s, 'tauscher')].some((t) => dampf(t) > 0)) return
    if (!karteSpielbar(s, karte).ok) return
    const ziele = kartenZiele(s, karte)
    for (const z of ziele === 'tisch' ? [undefined] : ziele) {
      const r = spieleKarte(s, i, z, true)
      if (!r.ok) continue
      let wert = bewerte(r.state, g)
      if (karte === 'brigade') wert += s.handgriffe <= 2 ? 3 : 0.5
      if (karte === 'bauteil') wert += 1.8
      if (karte === 'bescheinigung') wert += s.verschleissStufe * 1.6 * g.rost
      if (wert > bestWert) {
        bestWert = wert
        best = r.state
      }
    }
  })
  return best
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
      if (nextInt(holder, 8) === 0 && z.players[z.aktiv].hand.length > 0) {
        const idx = nextInt(holder, z.players[z.aktiv].hand.length)
        const ziele = kartenZiele(z, z.players[z.aktiv].hand[idx])
        const r = spieleKarte(z, idx, ziele === 'tisch' ? undefined : ziele[nextInt(holder, Math.max(1, ziele.length))], true)
        if (r.ok) z = r.state
        if (z.phase !== 'spiel') return z
      }
      const moves = legalMoves(z)
      if (moves.length === 0) break
      z = wendeAn(z, moves[nextInt(holder, moves.length)])
    }
    return rundeBeenden(z, true).state
  }
  z = versucheKarte(z, art)
  if (z.phase !== 'spiel') return z
  trageDampf(z)
  ladeFrisch(z, [])
  steuereKern(z, [])
  for (const k of alle(z, 'kammer')) if (n(k, 'uran') > 0 || n(k, 'waerme') > 0) fuelleKammer(z, k, [])
  sichereKammern(z, [])
  for (const m of plane(z, art)) z = wendeAn(z, m)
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
    if (t.kind !== 'kammer' && t.kind !== 'turbine' && t.kind !== 'trommel' && t.kind !== 'generator') continue
    if (heil(z, t) > 1 || n(t, 'schwarz') === 0) continue
    if (t.kind === 'kammer' && n(t, 'uran') > 0) continue
    const m = legalMoves(z).find((x) => x.fam === 'schwarz' && x.from === t.id && x.to === 'fluss-1')
    if (m) fuehreAus(z, m)
  }
  return rundeBeenden(z, true).state
}
