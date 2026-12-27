import { describe, expect, it } from 'vitest'
import { antreten, darfUebergeben, mussUebergeben, neuePartie, rundeBeenden, uebergeben } from './ablauf.ts'
import { abdampf, add, alle, amNetz, eins, feld, kaputt, n, wasser } from './anlage.ts'
import { DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance, mergeMechanics } from './config.ts'
import { griffe, koppeln, legalMoves, pruefe, ziehe } from './moves.ts'
import { risiko } from './risiko.ts'
import { anlageLaeuft } from './round.ts'
import type { Chip, Fam, GameState, TileKind } from './types.ts'
import { LEHR_URAN, LEHR_WASSER } from './ablauf.ts'
import { istUran, leereKammer, nachbarn as gitterNachbarn, ordneGitter } from './gitter.ts'
import { umsUran } from './bots.ts'
import { vorschau } from './vorschau.ts'
import { tipp } from '../ui/einfuehrung.ts'
import { anlagenWege } from './wege.ts'
import { aufbau, naechsteFam, zelleBei } from '../ui/aufbau.ts'
import { besteLage, legeFelder } from '../ui/layout.ts'
import { leitung, luftZurLeitung, nachbarn, weg } from '../ui/leitungen.ts'
import { feldPunkt, feldUnter } from '../ui/treffer.ts'

const ohneRost = { ...DEFAULT_MECHANICS, alterung: false, kontakte: false }

function werk(felder: TileKind[], extra: Partial<Parameters<typeof neuePartie>[0]> = {}): GameState {
  return neuePartie({ szenario: 'zufall', spieler: ['Jonas'], seed: 'test', felder, mechanics: ohneRost, ...extra })
}

function zug(s: GameState, fam: Fam, from: string, to: string, k: number): GameState {
  const r = ziehe(s, { fam, from, to, n: k })
  if (!r.ok) throw new Error(`${fam} ${from} → ${to}: ${r.grund}`)
  return r.state
}

const auf = (s: GameState, id: string) => feld(s, id)!

/** Setzt die Uranwürfel in der Kammer der Reihe nach auf feste Augen. */
function uranAugen(s: GameState, augen: number[], id = 'kammer-1'): void {
  const t = auf(s, id)
  ordneGitter(t)
  let k = 0
  for (const z of t.gitter ?? []) if (z && istUran(z.chip) && k < augen.length) z.wurf = augen[k++]
  ordneGitter(t)
}

function uranEins(s: GameState, id = 'kammer-1'): void {
  uranAugen(s, Array.from({ length: 10 }, () => 1), id)
}

/** Belegt die Kammer Platz für Platz: [Platz, Chip, Augen]. Plätze 0 bis 2, 3 bis 6, 7 bis 9 sind die drei Reihen. */
function kammer(s: GameState, belegung: [number, Chip, number][], id = 'kammer-1'): void {
  const t = auf(s, id)
  const g = leereKammer(t.gitter?.length || 10)
  for (const [i, chip, wurf] of belegung) g[i] = { chip, wurf }
  t.gitter = g
  t.chips = {}
  for (const z of g) if (z) t.chips[z.chip] = (t.chips[z.chip] ?? 0) + 1
  ordneGitter(t)
}

const platz = (s: GameState, i: number, id = 'kammer-1') => auf(s, id).gitter?.[i] ?? null

describe('Grundkreislauf', () => {
  it('macht aus Wasser neben dem Uran Dampf und lässt den Abdampf auf der Turbine', () => {
    let s = werk(['stab', 'kondensator'])
    kammer(s, [[4, 'uran', 1], [0, 'wasser', 1], [1, 'wasser', 1]])
    s = rundeBeenden(s).state
    expect(auf(s, 'kammer-1').dampfWurf).toEqual([2, 2])
    expect(n(auf(s, 'kammer-1'), 'strahldampf')).toBe(2)
    expect(n(auf(s, 'kammer-1'), 'uran')).toBe(1)
    expect(n(auf(s, 'kammer-1'), 'waerme')).toBe(0)
    expect(wasser(auf(s, 'kammer-1'))).toBe(0)
    s = zug(s, 'dampf', 'kammer-1', 'turbine-1', 1)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'turbine-1'), 'dreh')).toBe(1)
    expect(n(auf(s, 'turbine-1'), 'strahlabdampf')).toBe(0)
    expect(n(auf(s, 'turbine-1'), 'strahl')).toBe(1)
    expect(auf(s, 'turbine-1').wurf).toEqual([1])
    expect(auf(s, 'kammer-1').dampfWurf).toEqual([3])
    expect(n(auf(s, 'kondensator-1'), 'strahl')).toBe(0)
    s = zug(s, 'wasser', 'turbine-1', 'kammer-1', 1)
    expect(n(auf(s, 'kammer-1'), 'strahl')).toBe(1)
    expect(auf(s, 'kammer-1').wurf).toEqual([1])
    expect(n(auf(s, 'turbine-1'), 'strahl')).toBe(0)
  })

  it('koppelt erst nach Drehzahl 8 und senkt sie je Elektrizitätschip um 1', () => {
    let s = werk(['kondensator', 'trommel'])
    auf(s, 'trommel-1').chips = { dampf: 6 }
    auf(s, 'trommel-1').dampfWurf = [2, 2, 2, 2, 2, 2]
    s = zug(s, 'dampf', 'trommel-1', 'turbine-1', 3)
    s = zug(s, 'dampf', 'trommel-1', 'turbine-1', 3)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'turbine-1'), 'dreh')).toBe(6)
    expect(koppeln(s).ok).toBe(false)
    auf(s, 'trommel-1').chips = { dampf: 2 }
    auf(s, 'trommel-1').dampfWurf = [2, 2]
    s = zug(s, 'wasser', 'turbine-1', 'kondensator-1', Math.min(3, n(auf(s, 'turbine-1'), 'wasser') + n(auf(s, 'turbine-1'), 'strahl')))
    s = zug(s, 'dampf', 'trommel-1', 'turbine-1', 2)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'turbine-1'), 'dreh')).toBe(8)
    expect(s.achtErreicht).toBe(true)
    const gekoppelt = koppeln(s)
    expect(gekoppelt.ok).toBe(true)
    if (!gekoppelt.ok) throw new Error(gekoppelt.grund)
    s = gekoppelt.state
    expect(amNetz(s)).toBe(true)
    s = zug(s, 'strom', 'turbine-1', 'netz-1', 2)
    expect(n(auf(s, 'turbine-1'), 'dreh')).toBe(6)
    expect(n(auf(s, 'netz-1'), 'strom')).toBe(2)
  })

  it('gibt vor der ersten Kopplung keine Elektrizitätschips', () => {
    const s = werk(['stab'])
    add(auf(s, 'turbine-1'), 'dreh', 8)
    expect(pruefe(s, 'strom', 'turbine-1', 'netz-1').max).toBe(0)
    expect(koppeln(s).ok).toBe(true)
  })
})

describe('Kammergitter', () => {
  it('startet die Lehranlage mit 3 Uran, 2 Absorption und Wasser rund um den leeren Mittelplatz', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'start' })
    expect(n(auf(s, 'lager-1'), 'uran')).toBe(3)
    expect(n(auf(s, 'stab-1'), 'absorption')).toBe(2)
    expect(n(auf(s, 'stab-1'), 'uran')).toBe(0)
    expect(n(auf(s, 'kammer-1'), 'uran')).toBe(0)
    expect(auf(s, 'kammer-1').gitter).toHaveLength(10)
    for (const i of LEHR_WASSER) expect(platz(s, i)?.chip, `Platz ${i}`).toBe('wasser')
    expect(platz(s, LEHR_URAN)).toBeNull()
  })

  it('hebt jeden Wasserwürfel neben dem Uran um dessen Augenzahl und lässt Wasser weiter weg liegen', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3], [0, 'wasser', 1], [2, 'wasser', 1]])
    s = rundeBeenden(s).state
    expect(platz(s, 0)).toEqual({ chip: 'strahldampf', wurf: 4 })
    expect(platz(s, 2)).toEqual({ chip: 'wasser', wurf: 1 })
  })

  it('hebt Uran neben Uran um 1 je Nachbar, ausgehend vom Stand vor dem Rundenende, und höchstens bis 6', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 2], [5, 'uran', 6], [0, 'uran', 1]])
    s = rundeBeenden(s).state
    expect(platz(s, 4)?.wurf).toBe(4)
    expect(platz(s, 5)?.wurf).toBe(6)
    expect(platz(s, 0)?.wurf).toBe(2)
  })

  it('hebt Uran mit Absorption daneben nicht, es fällt auf 1 und heizt diese Runde trotzdem', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 1], [3, 'absorption', 0], [0, 'wasser', 1]])
    s = rundeBeenden(s).state
    expect(platz(s, 4)?.wurf).toBe(1)
    expect(platz(s, 5)?.wurf).toBe(2)
    expect(platz(s, 0)).toEqual({ chip: 'strahldampf', wurf: 4 })
  })

  it('lässt Uran ohne Uran daneben auf 1 fallen', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3]])
    s = rundeBeenden(s).state
    expect(platz(s, 4)).toEqual({ chip: 'uran', wurf: 1 })
  })

  it('lässt nur Uran, das 1 zeigt, zurück ins Zwischenlager', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3], [0, 'uran', 1]])
    expect(pruefe(s, 'uran', 'kammer-1', 'lager-1').max).toBe(1)
    expect(ziehe(s, { fam: 'uran', from: 'kammer-1', to: 'lager-1', n: 1, von: 4 }).ok).toBe(false)
    s = zug(s, 'uran', 'kammer-1', 'lager-1', 1)
    expect(platz(s, 0)).toBeNull()
    expect(platz(s, 4)?.wurf).toBe(3)
    expect(pruefe(s, 'uran', 'kammer-1', 'lager-1').max).toBe(0)
    expect(pruefe(s, 'uran', 'kammer-1', 'lager-1').grund).toContain('1 zeigt')
  })

  it('würfelt neues Uran beim Hineinlegen und legt es auf den angetippten Platz', () => {
    const s = werk(['stab'])
    kammer(s, [[0, 'wasser', 1]])
    const r = ziehe(s, { fam: 'uran', from: 'lager-1', to: 'kammer-1', n: 1, nach: 4 })
    if (!r.ok) throw new Error(r.grund)
    const auge = platz(r.state, 4)?.wurf ?? 0
    expect(platz(r.state, 4)?.chip).toBe('uran')
    expect(auge).toBeGreaterThanOrEqual(1)
    expect(auge).toBeLessThanOrEqual(3)
    const t = rundeBeenden(r.state).state
    expect(platz(t, 0)?.wurf).toBe(1 + auge)
  })

  it('verlegt einen Chip innerhalb der Kammer mit einem Handgriff', () => {
    const s = werk(['stab'])
    kammer(s, [[0, 'wasser', 1], [4, 'uran', 3]])
    const vorher = s.handgriffe
    const r = ziehe(s, { fam: 'wasser', from: 'kammer-1', to: 'kammer-1', n: 1, von: 0, nach: 9 })
    if (!r.ok) throw new Error(r.grund)
    expect(platz(r.state, 0)).toBeNull()
    expect(platz(r.state, 9)).toEqual({ chip: 'wasser', wurf: 1 })
    expect(r.state.handgriffe).toBe(vorher - 1)
    const u = ziehe(r.state, { fam: 'uran', from: 'kammer-1', to: 'kammer-1', n: 1, von: 4, nach: 0 })
    if (!u.ok) throw new Error(u.grund)
    expect(platz(u.state, 0)).toEqual({ chip: 'uran', wurf: 3 })
  })

  it('lässt Wasser höchstens auf 6 steigen und legt den Rest als Wärme auf den nächsten freien Platz', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 3], [1, 'wasser', 1]])
    s = rundeBeenden(s).state
    expect(platz(s, 1)).toEqual({ chip: 'strahldampf', wurf: 6 })
    expect(platz(s, 0)?.chip).toBe('waerme')
    expect(n(auf(s, 'kammer-1'), 'waerme')).toBe(1)
    expect(s.phase).toBe('spiel')
  })

  it('verbraucht liegende Wärme, indem sie Wasser daneben um 1 hebt', () => {
    let s = werk(['stab'])
    kammer(s, [[0, 'waerme', 0], [3, 'wasser', 1]])
    s = rundeBeenden(s).state
    expect(platz(s, 0)).toBeNull()
    expect(platz(s, 3)).toEqual({ chip: 'strahldampf', wurf: 2 })
  })

  it('lässt Wärme ohne Wasser daneben liegen, ohne dass etwas schmilzt', () => {
    let s = werk(['stab'])
    kammer(s, [[0, 'waerme', 0], [9, 'waerme', 0]])
    for (let i = 0; i < 6; i++) s = rundeBeenden(s, true).state
    expect(s.phase).toBe('spiel')
    expect(n(auf(s, 'kammer-1'), 'waerme')).toBe(2)
  })

  it('schmilzt, wenn Wärme keinen freien Platz mehr findet', () => {
    let s = werk(['stab'])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 3], [1, 'wasser', 1], ...[0, 2, 3, 6, 7, 8, 9].map((i) => [i, 'schwarz', 0] as [number, Chip, number])])
    expect(vorschau(s).geschmolzen).toBe('kammer-1')
    s = rundeBeenden(s, true).state
    expect(s.phase).toBe('ende')
    expect(s.ende?.art).toBe('schmelze')
  })

  it('nimmt auf dem Kontrollstab kein Uran und schiebt Absorption hin und zurück', () => {
    let s = werk(['stab'])
    expect(pruefe(s, 'uran', 'lager-1', 'stab-1').max).toBe(0)
    expect(pruefe(s, 'uran', 'stab-1', 'kammer-1').max).toBe(0)
    s = zug(s, 'absorption', 'stab-1', 'kammer-1', 2)
    expect(n(auf(s, 'kammer-1'), 'absorption')).toBe(2)
    expect(n(auf(s, 'stab-1'), 'absorption')).toBe(0)
    s = zug(s, 'absorption', 'kammer-1', 'stab-1', 1)
    expect(n(auf(s, 'kammer-1'), 'absorption')).toBe(1)
    expect(n(auf(s, 'stab-1'), 'absorption')).toBe(1)
  })

  it('trägt Uran aus dem Zwischenlager in die Kammer und wieder zurück', () => {
    let s = werk(['stab'])
    s = zug(s, 'uran', 'lager-1', 'kammer-1', 2)
    expect(n(auf(s, 'lager-1'), 'uran')).toBe(1)
    expect(n(auf(s, 'kammer-1'), 'uran')).toBe(2)
    expect(auf(s, 'kammer-1').uranWurf?.every((w) => w >= 1 && w <= 3)).toBe(true)
    uranEins(s)
    s = zug(s, 'uran', 'kammer-1', 'lager-1', 1)
    expect(n(auf(s, 'lager-1'), 'uran')).toBe(2)
    expect(n(auf(s, 'kammer-1'), 'uran')).toBe(1)
    expect(auf(s, 'lager-1').uranWurf?.every((w) => w === 0)).toBe(true)
  })

  it('leert mit der Notabschaltung alle Kammern', () => {
    let s = werk(['notaus', 'kammer'])
    s = zug(s, 'uran', 'lager-1', 'kammer-1', 3)
    auf(s, 'kammer-2').chips.uran = 1
    uranEins(s, 'kammer-2')
    s = zug(s, 'uran', 'kammer-1', 'notaus-1', 1)
    expect(alle(s, 'kammer').map((k) => n(k, 'uran'))).toEqual([0, 0])
    expect(n(auf(s, 'notaus-1'), 'schwarz')).toBe(1)
  })
})

describe('Wasser, Dreck und Strahlung', () => {
  it('bringt Dreck aus dem Fluss mit und hinterlässt Kesselstein, sobald das dreckige Wasser kocht', () => {
    let s = zug(werk([]), 'wasser', 'fluss-1', 'kammer-1', 3)
    expect(n(auf(s, 'kammer-1'), 'schmutz')).toBe(2)
    expect(n(auf(s, 'kammer-1'), 'schwarz')).toBe(0)
    expect(n(auf(s, 'fluss-1'), 'schwarz')).toBe(0)
    const t = auf(s, 'kammer-1')
    t.gitter![4] = { chip: 'uran', wurf: 1 }
    t.gitter![5] = { chip: 'uran', wurf: 1 }
    t.chips.uran = 2
    s = rundeBeenden(s).state
    expect(n(auf(s, 'kammer-1'), 'schmutz')).toBe(0)
    expect(n(auf(s, 'kammer-1'), 'schwarz')).toBe(2)
  })

  it('fängt Dreck im Filter, bis er voll ist', () => {
    const s = zug(werk(['filter']), 'wasser', 'fluss-1', 'kammer-1', 3)
    expect(n(auf(s, 'kammer-1'), 'schwarz')).toBe(0)
    expect(n(auf(s, 'filter-1'), 'schwarz')).toBe(2)
  })

  it('verseucht den Fluss, wenn strahlendes Wasser hineinkommt, und holt es wieder zurück', () => {
    let s = werk(['becken'])
    auf(s, 'becken-1').chips = { strahl: 3 }
    auf(s, 'fluss-1').chips = {}
    s = zug(s, 'wasser', 'becken-1', 'fluss-1', 3)
    expect(n(auf(s, 'fluss-1'), 'gruen')).toBe(3)
    s = zug(s, 'wasser', 'fluss-1', 'kammer-1', 2)
    expect(n(auf(s, 'kammer-1'), 'strahl')).toBe(2)
    expect(auf(s, 'kammer-1').wurf).toEqual([1, 1])
    expect(n(auf(s, 'fluss-1'), 'gruen')).toBe(1)
  })

  it('macht mit Wärmetauscher Dampf, der nicht strahlt', () => {
    const s = werk(['tauscher', 'kondensator'])
    auf(s, 'tauscher-1').chips = { wasser: 2, waerme: 2 }
    const t = anlageLaeuft(s).state
    expect(n(auf(t, 'tauscher-1'), 'dampf')).toBe(2)
    expect(n(auf(t, 'tauscher-1'), 'strahldampf')).toBe(0)
    expect(n(auf(t, 'kammer-1'), 'waerme')).toBe(0)
    expect(pruefe(t, 'dampf', 'tauscher-1', 'turbine-1').max).toBe(6)
  })

  it('bläst Dampf in den Fluss und lässt bei strahlendem Dampf einen grünen Chip', () => {
    let s = werk(['kondensator'])
    auf(s, 'kammer-1').chips = { dampf: 1, strahldampf: 1 }
    s = zug(s, 'dampf', 'kammer-1', 'fluss-1', 1)
    expect(n(auf(s, 'fluss-1'), 'gruen')).toBe(0)
    s = zug(s, 'dampf', 'kammer-1', 'fluss-1', 1)
    expect(n(auf(s, 'fluss-1'), 'gruen')).toBe(1)
    expect(n(auf(s, 'kammer-1'), 'strahldampf') + n(auf(s, 'kammer-1'), 'dampf')).toBe(0)
  })

  it('lässt Wasser als Würfel mit 1 liegen und hebt es erst mit der Hitze', () => {
    let s = werk(['stab', 'kondensator'])
    expect(auf(s, 'kondensator-1').wurf).toEqual([1, 1, 1, 1])
    s = zug(s, 'wasser', 'kondensator-1', 'kammer-1', 1)
    expect(wasser(auf(s, 'kammer-1'))).toBe(1)
    expect(auf(s, 'kammer-1').wurf).toEqual([1])
    expect(n(auf(s, 'kammer-1'), 'strahldampf') + n(auf(s, 'kammer-1'), 'dampf')).toBe(0)
    s = zug(s, 'uran', 'lager-1', 'kammer-1', 1)
    uranEins(s)
    s = rundeBeenden(s).state
    expect(wasser(auf(s, 'kammer-1'))).toBe(0)
    expect(n(auf(s, 'kammer-1'), 'strahldampf')).toBe(1)
    expect(auf(s, 'kammer-1').dampfWurf).toEqual([2])
  })

  it('trägt höchstens so viel Wasser, wie in eine Hand passt', () => {
    const s = werk(['becken', 'kondensator'])
    expect(pruefe(s, 'wasser', 'becken-1', 'kammer-1').max).toBe(10)
    const t = zug(s, 'wasser', 'becken-1', 'kammer-1', 6)
    expect(wasser(auf(t, 'kammer-1'))).toBe(3)
    expect(auf(t, 'kammer-1').wurf).toEqual([1, 1, 1])
  })
})

describe('Dampf', () => {
  it('lässt Dampf auf dem Bypass liegen, bis ihn jemand fortträgt', () => {
    let s = werk(['bypass', 'kondensator'])
    auf(s, 'kondensator-1').chips = {}
    auf(s, 'kammer-1').chips = { strahldampf: 4 }
    s = zug(s, 'dampf', 'kammer-1', 'bypass-1', 3)
    s = zug(s, 'dampf', 'kammer-1', 'turbine-1', 1)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'turbine-1'), 'dreh')).toBe(1)
    expect(n(auf(s, 'bypass-1'), 'strahldampf')).toBe(3)
    expect(wasser(auf(s, 'kondensator-1'))).toBe(0)
    s = zug(s, 'dampf', 'bypass-1', 'kondensator-1', 3)
    expect(n(auf(s, 'kondensator-1'), 'strahlabdampf')).toBe(3)
    expect(wasser(auf(s, 'kondensator-1'))).toBe(0)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'kondensator-1'), 'strahl')).toBe(3)
    expect(auf(s, 'kondensator-1').wurf).toEqual([1, 1, 1])
  })

  it('lässt den Würfel im Kondensator beim Ablegen auf seiner Zahl und senkt ihn erst am Rundenende um 1', () => {
    let s = werk(['bypass', 'kondensator'])
    auf(s, 'kondensator-1').chips = { wasser: 1 }
    auf(s, 'kondensator-1').wurf = [1]
    kammer(s, [[0, 'dampf', 3], [1, 'dampf', 2]])
    s = zug(s, 'dampf', 'kammer-1', 'kondensator-1', 2)
    const kond = auf(s, 'kondensator-1')
    expect(abdampf(kond)).toBe(2)
    expect(kond.dampfWurf?.slice().sort()).toEqual([2, 3])
    expect(wasser(kond)).toBe(1)
    expect(griffe(s, kond)).toEqual([{ fam: 'wasser', da: 1, max: 1 }])
    expect(legalMoves(s).some((m) => m.from === 'kondensator-1' && m.fam === 'dampf')).toBe(false)
    expect(ziehe(s, { fam: 'dampf', from: 'kondensator-1', to: 'turbine-1', n: 1 }).ok).toBe(false)
    s = rundeBeenden(s).state
    expect(wasser(auf(s, 'kondensator-1'))).toBe(2)
    expect(auf(s, 'kondensator-1').wurf).toEqual([1, 1])
    expect(abdampf(auf(s, 'kondensator-1'))).toBe(1)
    expect(auf(s, 'kondensator-1').dampfWurf).toEqual([2])
    s = rundeBeenden(s).state
    expect(wasser(auf(s, 'kondensator-1'))).toBe(3)
    expect(abdampf(auf(s, 'kondensator-1'))).toBe(0)
  })

  it('zählt Dampf im Kondensator gegen die freien Plätze', () => {
    const s = werk(['bypass', 'kondensator'])
    auf(s, 'kondensator-1').chips = { wasser: 3, abdampf: 3 }
    auf(s, 'kondensator-1').wurf = [1, 1, 1]
    auf(s, 'kondensator-1').dampfWurf = [2, 2, 2]
    auf(s, 'kammer-1').chips = { dampf: 1 }
    expect(pruefe(s, 'dampf', 'kammer-1', 'kondensator-1').max).toBe(0)
    expect(pruefe(s, 'wasser', 'fluss-1', 'kondensator-1').max).toBe(0)
  })

  it('bleibt in der Trommel, bis ihn jemand auf die Turbine trägt', () => {
    const s = werk(['trommel'])
    auf(s, 'trommel-1').chips = { dampf: 3 }
    const t = anlageLaeuft(s).state
    expect(n(auf(t, 'trommel-1'), 'dampf')).toBe(3)
    expect(n(auf(t, 'turbine-1'), 'dreh')).toBe(0)
    expect(pruefe(s, 'dampf', 'trommel-1', 'turbine-1').max).toBe(6)
  })

  it('dreht die Turbine bis 8 und hält sie dort ohne Schaden', () => {
    const s = werk(['kondensator'])
    add(auf(s, 'turbine-1'), 'dreh', 4)
    auf(s, 'turbine-1').chips = { dampf: 4, dreh: 4 }
    const t = anlageLaeuft(s).state
    expect(n(auf(t, 'turbine-1'), 'dreh')).toBe(8)
    expect(n(auf(t, 'turbine-1'), 'schwarz')).toBe(0)
  })

  it('kocht auch weiter, wenn die Trommel kaputt ist', () => {
    const s = werk(['stab', 'trommel'])
    auf(s, 'kammer-1').chips = { uran: 1, wasser: 1 }
    auf(s, 'kammer-1').wurf = [1]
    uranEins(s)
    auf(s, 'trommel-1').chips = { schwarz: 8 }
    const t = rundeBeenden(s).state
    expect(n(auf(t, 'kammer-1'), 'strahldampf')).toBe(1)
    expect(pruefe(t, 'dampf', 'kammer-1', 'turbine-1').max).toBeGreaterThan(0)
  })

  it('bleibt nach dem Kochen in der Kammer, bis ihn jemand trägt', () => {
    let s = werk(['stab'])
    auf(s, 'kammer-1').chips = { wasser: 1 }
    s = zug(s, 'uran', 'lager-1', 'kammer-1', 1)
    uranEins(s)
    s = rundeBeenden(s).state
    expect(n(auf(s, 'kammer-1'), 'strahldampf')).toBe(1)
    expect(pruefe(s, 'dampf', 'kammer-1', 'turbine-1').max).toBe(6)
    s = zug(s, 'dampf', 'kammer-1', 'turbine-1', 1)
    expect(n(auf(s, 'turbine-1'), 'strahldampf')).toBe(1)
    expect(n(auf(s, 'kammer-1'), 'strahldampf')).toBe(0)
  })

  it('bläst Dampf sofort ab, wenn er auf das Sicherheitsventil kommt', () => {
    let s = werk(['sicherheit', 'kondensator'])
    auf(s, 'kammer-1').chips = { dampf: 2 }
    s = zug(s, 'dampf', 'kammer-1', 'sicherheit-1', 2)
    expect(n(auf(s, 'sicherheit-1'), 'dampf')).toBe(0)
    expect(n(auf(s, 'kammer-1'), 'dampf')).toBe(0)
  })

  it('lässt einen randvollen Druckbehälter stehen, solange kein schwarzer Chip dazukommt', () => {
    const s = werk(['druck'])
    auf(s, 'druck-1').chips = { dampf: 4 }
    const t = anlageLaeuft(s).state
    expect(n(auf(t, 'druck-1'), 'dampf')).toBe(4)
    expect(n(auf(t, 'turbine-1'), 'schwarz')).toBe(0)
  })
})

describe('Ende', () => {
  it('schmilzt, wenn die Wärme nicht mehr auf die freien Plätze passt', () => {
    const s = werk([])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 3], [1, 'wasser', 1], ...[0, 2, 3, 6, 7, 8, 9].map((i) => [i, 'schwarz', 0] as [number, Chip, number])])
    s.schichtkasse = 9
    s.players[0].rubel = 21
    const v = vorschau(s)
    expect(v.geschmolzen).toBe('kammer-1')
    expect(v.warnungen['kammer-1'].stufe).toBe('schlimm')
    const t = rundeBeenden(s).state
    expect(t.phase).toBe('ende')
    expect(t.players[0].rubel).toBe(10)
    expect(t.ende?.verloren).toBe(9)
  })

  it('meldet kein Schmelzrisiko, solange die Wärme auf die freien Plätze passt', () => {
    const s = werk([])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 3], [1, 'wasser', 1]])
    expect(risiko(s)).toBe(0)
  })

  it('lässt niemanden schwarze Chips aus der Kammer holen und legt sie still, wenn alle Plätze schwarz sind', () => {
    const s = werk(['stab'])
    auf(s, 'kammer-1').chips = { schwarz: 3 }
    expect(griffe(s, auf(s, 'kammer-1')).some((g) => g.fam === 'schwarz')).toBe(false)
    expect(pruefe(s, 'schwarz', 'kammer-1', 'fluss-1').max).toBe(0)
    expect(pruefe(s, 'schwarz', 'kammer-1', 'fluss-1').grund).toContain('niemand')
    auf(s, 'kammer-1').chips = { schwarz: 10 }
    const t = rundeBeenden(s).state
    expect(t.phase).toBe('spiel')
    expect(kaputt(t, auf(t, 'kammer-1'))).toBe(true)
    expect(pruefe(t, 'uran', 'lager-1', 'kammer-1').max).toBe(0)
  })

  it('lädt nach einem Blackout die Kammer nicht von selbst', () => {
    const s = werk(['stab', 'kondensator'])
    s.warAmNetz = true
    s.spannung = -5
    s.bedarf = [3, 3]
    const t = anlageLaeuft(s).state
    expect(t.stats.blackout).toBe(1)
    expect(n(auf(t, 'kammer-1'), 'uran')).toBe(0)
  })
})

describe('Schicht', () => {
  it('sichert die Schichtkasse erst bei der Übergabe und nur vor dem ersten Handgriff', () => {
    let s = werk(['stab'], { spieler: ['Jonas', 'Mia'] })
    expect(darfUebergeben(s).ok).toBe(false)
    s = rundeBeenden(s).state
    s.schichtkasse = 7
    const angefasst = zug(s, 'wasser', 'fluss-1', 'kammer-1', 1)
    expect(darfUebergeben(angefasst).ok).toBe(false)
    const r = uebergeben(s)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.players[0].rubel).toBe(17)
    expect(r.state.phase).toBe('uebergabe')
    expect(r.state.aktiv).toBe(1)
    expect(antreten(r.state).handgriffe).toBe(6)
  })

  it('endet spätestens, wenn keine Handgriffe mehr übrig sind', () => {
    let s = werk(['stab'])
    const folge = [s.handgriffe]
    for (let i = 0; i < 8; i++) {
      s = rundeBeenden(s).state
      folge.push(s.handgriffe)
    }
    expect(folge).toEqual([6, 6, 6, 5, 5, 5, 5, 5, 5])
    expect(mussUebergeben(s)).toBe(false)
  })

  it('gibt allein dem Genossen Wassili eine Runde, ohne ihm Geld zu lassen', () => {
    let s = werk(['stab'])
    s = rundeBeenden(s).state
    s.schichtkasse = 4
    const r = uebergeben(s)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.players[0].rubel).toBe(14)
    expect(r.state.runde).toBe(s.runde + 1)
    expect(r.state.schicht).toBe(2)
    expect(r.state.phase).toBe('spiel')
  })
})

describe('Karten', () => {
  it('gibt keine Regierungskontakte und zieht keine Schadenskarten', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'ohne-karten' })
    expect(s.players[0].hand).toEqual([])
    expect(s.verschleissStapel).toEqual([])
    const nach = rundeBeenden(s, true).state
    expect(nach.tiles.every((t) => t.kind === 'fluss' || (t.chips.schwarz ?? 0) === 0)).toBe(true)
  })
})

describe('Zufallsanlagen', () => {
  it('sind gleich bei gleichem Seed und kommen auch ohne Kontrollstab vor', () => {
    const a = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'x1' })
    const b = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'x1' })
    expect(a.tiles).toEqual(b.tiles)
    let ohne = 0
    for (let i = 0; i < 200; i++) {
      const s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: `y${i}` })
      expect(s.tiles).toHaveLength(15)
      if (alle(s, 'stab').length === 0) ohne++
    }
    expect(ohne).toBeGreaterThan(20)
  })

  it('lassen sich alle mit derselben schlichten Handregel anfahren', () => {
    for (let i = 0; i < 400; i++) {
      let s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: `z${i}`, mechanics: ohneRost })
      for (let r = 0; r < 28 && !amNetz(s); r++) {
        if (s.achtErreicht || n(eins(s, 'turbine'), 'dreh') >= 8) {
          const k = koppeln(s)
          if (k.ok) s = k.state
          break
        }
        const nass = wasser(auf(s, 'turbine-1'))
        if (nass > 0 && s.handgriffe > 0) {
          const ziel = pruefe(s, 'wasser', 'turbine-1', 'kammer-1').max > 0 ? 'kammer-1' : (s.tiles.find((t) => t.kind === 'kondensator' && pruefe(s, 'wasser', 'turbine-1', t.id).max > 0)?.id ?? 'fluss-1')
          s = zug(s, 'wasser', 'turbine-1', ziel, Math.min(3, nass, pruefe(s, 'wasser', 'turbine-1', ziel).max))
        }
        while (abdampf(auf(s, 'turbine-1')) > 0 && s.handgriffe > 0) {
          const ziel = s.tiles.find((t) => t.kind === 'kondensator' && pruefe(s, 'dampf', 'turbine-1', t.id).max > 0)?.id ?? 'fluss-1'
          const k = Math.min(3, abdampf(auf(s, 'turbine-1')), pruefe(s, 'dampf', 'turbine-1', ziel).max)
          if (k <= 0) break
          s = zug(s, 'dampf', 'turbine-1', ziel, k)
        }
        const dampfDa = (auf(s, 'kammer-1').chips.dampf ?? 0) + (auf(s, 'kammer-1').chips.strahldampf ?? 0)
        const fehlt = Math.max(0, 8 - n(auf(s, 'turbine-1'), 'dreh'))
        const platzTurbine = pruefe(s, 'dampf', 'kammer-1', 'turbine-1').max
        if (dampfDa > 0 && fehlt > 0 && platzTurbine > 0 && s.handgriffe > 0) s = zug(s, 'dampf', 'kammer-1', 'turbine-1', Math.min(3, dampfDa, fehlt, platzTurbine))
        const k1 = auf(s, 'kammer-1')
        const stab = s.tiles.find((t) => t.kind === 'stab' && n(t, 'absorption') > 0)
        const steigt = umsUran(k1).steigt.filter((j) => (k1.gitter![j]?.wurf ?? 0) >= 3)
        const brems = steigt.flatMap((j) => gitterNachbarn(k1.gitter!.length, j)).find((m) => k1.gitter![m] === null)
        if (stab && brems !== undefined && s.handgriffe > 0 && pruefe(s, 'absorption', stab.id, 'kammer-1').max > 0) {
          const r = ziehe(s, { fam: 'absorption', from: stab.id, to: 'kammer-1', n: 1, nach: brems })
          if (r.ok) s = r.state
        }
        if (risiko(s) > 0 && s.handgriffe > 0 && pruefe(s, 'uran', 'kammer-1', 'lager-1').max > 0) s = zug(s, 'uran', 'kammer-1', 'lager-1', 1)
        if (n(auf(s, 'kammer-1'), 'uran') === 0 && s.handgriffe > 0 && pruefe(s, 'uran', 'lager-1', 'kammer-1').max > 0) {
          s = zug(s, 'uran', 'lager-1', 'kammer-1', 1)
        }
        const um = umsUran(auf(s, 'kammer-1'))
        const soll = um.uran.length > 0 ? Math.min(um.frei.length, Math.max(0, 3 - um.nass)) : 0
        if (soll > 0 && s.handgriffe > 1) {
          const quelle = s.tiles.find((t) => (t.kind === 'becken' || t.kind === 'kondensator') && wasser(t) > 0)?.id ?? 'fluss-1'
          if (pruefe(s, 'wasser', quelle, 'kammer-1').max > 0) s = zug(s, 'wasser', quelle, 'kammer-1', Math.min(soll, pruefe(s, 'wasser', quelle, 'kammer-1').max))
        }
        s = rundeBeenden(s, true).state
        expect(s.phase, `z${i}`).toBe('spiel')
      }
      expect(amNetz(s), `z${i}`).toBe(true)
    }
  })
})

describe('Robustheit', () => {
  it('hält jede Zugfolge die Chipzahlen gültig', () => {
    for (let i = 0; i < 40; i++) {
      let s = neuePartie({ szenario: 'zufall', spieler: ['A', 'B'], seed: `r${i}` })
      let k = i * 31
      for (let r = 0; r < 200 && s.phase !== 'ende'; r++) {
        if (s.phase === 'uebergabe') s = antreten(s)
        const moves = legalMoves(s)
        if (moves.length > 0 && k++ % 5 !== 0) {
          const m = moves[(k * 7919) % moves.length]
          const res = ziehe(s, m)
          expect(res.ok, JSON.stringify(m)).toBe(true)
          if (res.ok) s = res.state
        } else if (mussUebergeben(s)) {
          const u = uebergeben(s, true)
          if (u.ok) s = u.state
        } else s = rundeBeenden(s, true).state
        for (const t of s.tiles) {
          for (const [chip, v] of Object.entries(t.chips)) expect(Number.isInteger(v) && (v as number) >= 0, `${t.id} ${chip}`).toBe(true)
          if (t.kind === 'kondensator' || t.kind === 'becken') expect(wasser(t) + n(t, 'schwarz')).toBeLessThanOrEqual(6)
          if (t.kind === 'tauscher') expect(wasser(t) + (t.chips.dampf ?? 0) + (t.chips.strahldampf ?? 0) + n(t, 'waerme') + n(t, 'schwarz')).toBeLessThanOrEqual(4)
        }
      }
    }
  })

  it('meldet eine sichere Schmelze, wenn die Wärme keinen Platz findet', () => {
    const s = werk([])
    kammer(s, [[4, 'uran', 3], [5, 'uran', 3], [1, 'wasser', 1], ...[0, 2, 3, 6, 7, 8, 9].map((i) => [i, 'schwarz', 0] as [number, Chip, number])])
    expect(risiko(s)).toBe(1)
  })

  it('legt den Kontrollstab neben die Kammer und zeigt jeden Chipweg ohne Auswahl', () => {
    const lehre = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'lage' })
    const zufall = neuePartie({ szenario: 'zufall', spieler: ['Neu'], seed: 'lage-zufall' })
    for (const s of [lehre, zufall]) {
      const zellen = legeFelder(s.tiles)
      for (const stab of s.tiles.filter((t) => t.kind === 'stab')) {
        const a = zellen.get(stab.id)!
        const nah = s.tiles.some((t) => {
          if (t.kind !== 'kammer') return false
          const b = zellen.get(t.id)!
          return Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r) === 2
        })
        expect(nah, `${s.szenario} ${stab.id}`).toBe(true)
      }
      const wege = anlagenWege(s)
      expect(wege.some((w) => w.fam === 'wasser' && ((w.von === 'fluss-1' && w.nach.startsWith('becken')) || (w.nach === 'fluss-1' && w.von.startsWith('becken')))) || !s.tiles.some((t) => t.kind === 'becken')).toBe(true)
      expect(wege.some((w) => w.fam === 'uran' && w.von === 'lager-1' && w.nach.startsWith('kammer'))).toBe(true)
      expect(wege.some((w) => w.fam === 'absorption' && w.von.startsWith('stab') && w.nach.startsWith('kammer')) || !s.tiles.some((t) => t.kind === 'stab')).toBe(true)
      const lage = besteLage(s.tiles, 1280, 720)
      expect(lage.punkte).toHaveLength(s.tiles.length)
      const graph = nachbarn(lage.punkte, lage.w)
      expect(graph.every((n) => n.length > 0)).toBe(true)
      const gesehen = new Set([0])
      const offen = [0]
      while (offen.length > 0) {
        const i = offen.pop()!
        for (const j of graph[i]) {
          if (gesehen.has(j)) continue
          gesehen.add(j)
          offen.push(j)
        }
      }
      expect(gesehen.size, `${s.szenario} hängt zusammen`).toBe(s.tiles.length)
    }
    const lehreLage = besteLage(lehre.tiles, 1366, 640)
    const nah = (a: string, b: string) => {
      const i = lehre.tiles.findIndex((t) => t.id === a)
      const j = lehre.tiles.findIndex((t) => t.id === b)
      return Math.hypot(lehreLage.punkte[i].x - lehreLage.punkte[j].x, lehreLage.punkte[i].y - lehreLage.punkte[j].y) <= lehreLage.w * 1.06
    }
    for (const [a, b] of [
      ['lager-1', 'stab-1'],
      ['stab-1', 'kammer-1'],
      ['kammer-1', 'turbine-1'],
      ['turbine-1', 'netz-1'],
      ['turbine-1', 'kondensator-1'],
      ['kammer-1', 'fluss-1'],
      ['kammer-1', 'kondensator-1'],
    ] as const) {
      expect(nah(a, b), `${a} neben ${b}`).toBe(true)
    }
  })

  it('lässt Wärme, Drehzahl und Absorption wieder fort', () => {
    const s = werk(['stab', 'kuehlturm', 'bremse', 'entgaser', 'kondensator'])
    auf(s, 'kuehlturm-1').chips.waerme = 2
    expect(pruefe(s, 'waerme', 'kuehlturm-1', 'fluss-1').max).toBeGreaterThan(0)
    const turm = ziehe(s, { fam: 'waerme', from: 'kuehlturm-1', to: 'fluss-1', n: 2 })
    expect(turm.ok).toBe(true)
    if (!turm.ok) return
    expect(n(auf(turm.state, 'kuehlturm-1'), 'waerme')).toBe(0)
    auf(s, 'bremse-1').chips.dreh = 2
    auf(s, 'turbine-1').chips.dreh = 1
    const bremse = ziehe(s, { fam: 'dreh', from: 'bremse-1', to: 'fluss-1', n: 2 })
    expect(bremse.ok).toBe(true)
    if (!bremse.ok) return
    expect(n(auf(bremse.state, 'bremse-1'), 'dreh')).toBe(0)
    auf(s, 'kammer-1').chips = { absorption: 1 }
    const zurueck = ziehe(s, { fam: 'absorption', from: 'kammer-1', to: 'stab-1', n: 1 })
    expect(zurueck.ok).toBe(true)
    if (!zurueck.ok) return
    expect(n(auf(zurueck.state, 'kammer-1'), 'absorption')).toBe(0)
    expect(pruefe(s, 'uran', 'stab-1', 'kammer-1').max).toBe(0)
  })

  it('führt Leitungen durch die Fugen und nicht quer über die Felder', () => {
    const lage = besteLage(16, 1280, 720)
    const graph = nachbarn(lage.punkte, lage.w)
    expect(graph.every((n) => n.length > 0)).toBe(true)
    const kette = weg(graph, 0, lage.punkte.length - 1)
    expect(kette.length).toBeGreaterThan(2)
    expect(kette[0]).toBe(0)
    expect(kette.at(-1)).toBe(lage.punkte.length - 1)
    const rohr = leitung(lage.punkte, kette, lage.w, graph)
    expect(rohr.d.startsWith('M')).toBe(true)
    const start = lage.punkte[0]
    expect(Math.hypot(rohr.punkte[0].x - start.x, rohr.punkte[0].y - start.y)).toBeGreaterThan(lage.w * 0.42)
    expect(Math.hypot(rohr.punkte[0].x - start.x, rohr.punkte[0].y - start.y)).toBeLessThan(lage.w * 0.52)
    for (const i of kette.slice(1, -1)) {
      expect(luftZurLeitung(rohr.punkte, lage.punkte[i]), `Feld ${i}`).toBeGreaterThan(lage.w * 0.46)
    }
    const nachbar = graph[0][0]
    const kurz = leitung(lage.punkte, [0, nachbar], lage.w, graph)
    expect(luftZurLeitung(kurz.punkte, lage.punkte[0])).toBeGreaterThan(lage.w * 0.42)
    expect(luftZurLeitung(kurz.punkte, lage.punkte[nachbar])).toBeGreaterThan(lage.w * 0.42)
    let laenge = 0
    for (let i = 1; i < rohr.punkte.length; i++) laenge += Math.hypot(rohr.punkte[i].x - rohr.punkte[i - 1].x, rohr.punkte[i].y - rohr.punkte[i - 1].y)
    const luftlinie = Math.hypot(lage.punkte.at(-1)!.x - start.x, lage.punkte.at(-1)!.y - start.y)
    expect(laenge).toBeLessThan(luftlinie * 1.8)
  })

  it('verträgt kaputte Einstellungen', () => {
    expect(mergeBalance('quatsch')).toEqual(DEFAULT_BALANCE)
    expect(mergeBalance({ handgriffe: 'x', plaetze: { kammer: 9, unfug: 3 }, bedarfKarten: [] }).plaetze.kammer).toBe(9)
    expect(mergeMechanics({ xenon: true, foo: 1 }).xenon).toBe(true)
  })

  it('baut die Lehranlage ohne Trommel und Becken', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'schlank' })
    expect(s.tiles).toHaveLength(7)
    expect(s.tiles.some((t) => t.kind === 'trommel' || t.kind === 'becken')).toBe(false)
    expect(n(auf(s, 'lager-1'), 'uran')).toBe(3)
    expect(n(auf(s, 'stab-1'), 'absorption')).toBe(2)
    expect(wasser(auf(s, 'kammer-1'))).toBe(LEHR_WASSER.length)
    expect(pruefe(s, 'wasser', 'fluss-1', 'kammer-1').max).toBeGreaterThan(0)
    expect(anlagenWege(s).some((w) => w.fam === 'dampf' && w.von === 'kammer-1' && w.nach === 'turbine-1')).toBe(true)
  })

  it('bringt die Lehranlage allein mit Wassilis Hinweisen ans Netz', () => {
    for (let i = 0; i < 40; i++) {
      let s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: `lehre${i}` })
      for (let k = 0; k < 60 && !amNetz(s); k++) {
        const t = tipp(s)
        expect(t, `Runde ${s.runde}`).not.toBeNull()
        if (t?.schalter) {
          const k = koppeln(s)
          expect(k.ok, `Runde ${s.runde}: ${t.text}`).toBe(true)
          if (k.ok) s = k.state
        } else if (t?.von && t.nach) {
          const [von, nach] = [t.von, t.nach]
          const m = legalMoves(s)
            .filter((x) => x.from === von && x.to === nach && x.n <= (t.n ?? 3))
            .sort((a, b) => b.n - a.n)[0]
          expect(m, `Runde ${s.runde}: ${t.text}`).toBeDefined()
          const r = ziehe(s, { ...m, nach: t.platz })
          if (!r.ok) throw new Error(`Runde ${s.runde}: ${t.text}: ${r.grund}`)
          s = r.state
        } else if (t?.knopf === 'uebergabe') {
          const u = uebergeben(s, true)
          if (u.ok) s = u.state
        } else s = rundeBeenden(s, true).state
      }
      expect(amNetz(s), `lehre${i}`).toBe(true)
    }
  })

  it('schickt den Würfel mit 1 von der Turbine nicht extra in den Kondensator', () => {
    let s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'eins' })
    s = zug(s, 'uran', 'lager-1', 'kammer-1', 1)
    uranEins(s)
    s = rundeBeenden(s, true).state
    const dampfDa = (auf(s, 'kammer-1').chips.strahldampf ?? 0) + (auf(s, 'kammer-1').chips.dampf ?? 0)
    expect(dampfDa).toBeGreaterThan(0)
    s = zug(s, 'dampf', 'kammer-1', 'turbine-1', 1)
    s = rundeBeenden(s, true).state
    expect(wasser(auf(s, 'turbine-1'))).toBe(1)
    expect(auf(s, 'turbine-1').wurf).toEqual([1])
    const t = tipp(s)
    expect(t?.von).toBe('turbine-1')
    expect(t?.nach).toBe('kammer-1')
    expect(t?.text).not.toContain('Kondensator')
  })

  it('legt das erste Uran auf den Mittelplatz zwischen das Wasser und lässt dann die Runde beenden', () => {
    let s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'wasser' })
    const uranTipp = tipp(s)
    expect(uranTipp?.von).toBe('lager-1')
    expect(uranTipp?.nach).toBe('kammer-1')
    expect(uranTipp?.platz).toBe(LEHR_URAN)
    const r = ziehe(s, { fam: 'uran', from: 'lager-1', to: 'kammer-1', n: 1, nach: uranTipp?.platz })
    if (!r.ok) throw new Error(r.grund)
    s = r.state
    expect(platz(s, LEHR_URAN)?.chip).toBe('uran')
    expect(tipp(s)?.knopf).toBe('runde')
    s = rundeBeenden(s, true).state
    expect(n(auf(s, 'kammer-1'), 'strahldampf') + n(auf(s, 'kammer-1'), 'dampf')).toBe(LEHR_WASSER.length)
  })
})

describe('Tippen', () => {
  it('nimmt den Chip, auf den man tippt, und sonst den Hinweis', () => {
    const s = werk(['stab', 'kondensator', 'tauscher', 'trommel', 'becken', 'kuehlturm', 'bremse'])
    const faelle: [string, Record<string, number>][] = [
      ['kammer-1', { uran: 1, absorption: 1, strahldampf: 1, wasser: 1, waerme: 1, schwarz: 1 }],
      ['stab-1', { absorption: 1, schwarz: 1 }],
      ['lager-1', { uran: 2 }],
      ['kondensator-1', { wasser: 1, schwarz: 1 }],
      ['becken-1', { wasser: 1, schwarz: 1 }],
      ['tauscher-1', { wasser: 1, dampf: 1, waerme: 1, schwarz: 1 }],
      ['trommel-1', { dampf: 1, schwarz: 1 }],
      ['turbine-1', { dampf: 1, dreh: 2, schwarz: 1 }],
      ['netz-1', { strom: 1 }],
      ['kuehlturm-1', { waerme: 1, schwarz: 1 }],
      ['bremse-1', { dreh: 1, schwarz: 1 }],
      ['fluss-1', { schwarz: 2 }],
    ]
    for (const [id, chips] of faelle) {
      const t = auf(s, id)
      t.chips = { ...chips }
      const plaetze = aufbau(s, t, false)
      const erlaubt = griffe(s, t).map((g) => g.fam)
      for (const p of plaetze) {
        if (!p.chip || !p.fam) continue
        const fam = naechsteFam(plaetze, p.x, p.y, erlaubt, t.kind === 'turbine', t.kind === 'fluss')
        if (erlaubt.includes(p.fam)) expect(fam, `${id} ${p.chip}`).toBe(p.fam)
        else expect(fam, `${id} ${p.chip}`).toBeNull()
      }
    }
    const kammer = auf(s, 'kammer-1')
    kammer.chips = { uran: 1, strahldampf: 1 }
    const plaetze = aufbau(s, kammer, false)
    const erlaubt = griffe(s, kammer).map((g) => g.fam)
    const uranPlatz = plaetze.find((p) => p.chip === 'uran')!
    const leer = plaetze.find((p) => p.zelle !== undefined && !p.chip)!
    expect(naechsteFam(plaetze, uranPlatz.x, uranPlatz.y, erlaubt, false, false, 'dampf')).toBe('uran')
    expect(naechsteFam(plaetze, leer.x, leer.y, erlaubt, false, false, 'dampf')).toBe('dampf')
    expect(zelleBei(plaetze, uranPlatz.x, uranPlatz.y)).toBe(uranPlatz.zelle)
    expect(zelleBei(plaetze, leer.x, leer.y)).toBe(leer.zelle)
  })

  it('trifft das sichtbare Sechseck, auch wenn die Flussfläche darüberliegt', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Neu'], seed: 'klick' })
    const lage = besteLage(s.tiles, 1366, 640)
    const kammer = s.tiles.findIndex((t) => t.id === 'kammer-1')
    const fluss = s.tiles.findIndex((t) => t.id === 'fluss-1')
    const mitte = feldPunkt(lage, kammer, lage.punkte[kammer].x, lage.punkte[kammer].y)!
    expect(feldUnter(s.tiles, lage, lage.punkte[kammer].x, lage.punkte[kammer].y)?.index).toBe(kammer)
    // Ein Punkt knapp unter dem oberen Kammerrand, dort wo das Flussrechteck noch liegt.
    const oben = { x: lage.punkte[kammer].x, y: lage.punkte[kammer].y - lage.w * 0.42 }
    const treffer = feldUnter(s.tiles, lage, oben.x, oben.y)
    expect(treffer?.index).toBe(kammer)
    expect(feldUnter(s.tiles, lage, lage.punkte[fluss].x, lage.punkte[fluss].y)?.index).toBe(fluss)
    expect(mitte.x).toBeCloseTo(0, 0)
  })
})
