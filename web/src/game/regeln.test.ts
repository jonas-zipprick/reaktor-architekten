import { describe, expect, it } from 'vitest'
import { baueBrett, kante, LEHR_TEILE, nachbarn, netzOrte, offeneNachbarn, pruefeBrett, TEILE, uranWirkt, wasserNachbarn, ZWEITE_TEILE, zonen, zufallsTeile } from './brett.ts'
import { DEFAULT_BALANCE } from './config.ts'
import { LEHR, neuePartie, rundeBeenden, stilllegen } from './partie.ts'
import { spielePartie } from './report.ts'
import { naturRisiko } from './runde.ts'
import { simulationsTakt, stabHaeltKuehlung, uranQuellen, uranUeberStab, wertSumme } from './simulation.ts'
import { alsPartie } from './storage.ts'
import type { Balken, GameState, Stueck, Teil } from './types.ts'
import { quelleGrund, ziehe, zielGrund } from './zuege.ts'

function leer(opt: { breite?: number; hoehe?: number; kern?: number[]; ufer?: boolean; balken?: Record<string, Balken>; turbinen?: number[][] } = {}): GameState {
  const s = neuePartie({ szenario: 'zufall', spieler: ['Test'], seed: 'test' })
  const breite = opt.breite ?? 6
  const hoehe = opt.hoehe ?? 4
  const n = breite * hoehe
  s.brett = {
    breite,
    hoehe,
    kern: Array.from({ length: n }, (_, p) => (opt.kern ?? []).includes(p)),
    ufer: Array.from({ length: n }, (_, p) => Boolean(opt.ufer) && Math.floor(p / breite) === hoehe - 1),
    balken: opt.balken ?? {},
    loecher: [],
    turbinen: opt.turbinen ?? [],
    teile: [],
    endlager: Array(n).fill(false),
    lagerhof: Array(n).fill(false),
  }
  s.phase = 'spiel'
  s.kiste = { uran: 0, stab: 0 }
  s.plaetze = Array(n).fill(null)
  s.schaden = 0
  s.brennstoffRest = 0
  s.stats.zerstoert = 0
  s.stats.abbrand = 0
  s.log = []
  s.ende = null
  s.fluss = { gruen: 0 }
  return s
}

const st = (teil: Teil, wert = 0, verseucht = false): Stueck => ({ teil, wert, verseucht })

function takt(s: GameState, wurf = false): GameState {
  return simulationsTakt(s, { leise: true, wurf }).state
}

function bild(s: GameState): string {
  return JSON.stringify({ plaetze: s.plaetze, schaden: s.schaden, fluss: s.fluss, kasse: s.schichtkasse, rest: s.brennstoffRest, abbrand: s.stats.abbrand, rng: s.rng })
}

describe('Gitter', () => {
  it('Nachbarn im versetzten Sechseckgitter', () => {
    const b = { breite: 6, hoehe: 4 }
    expect(nachbarn(b, 1).sort((a, c) => a - c)).toEqual([0, 2, 6, 7])
    expect(nachbarn(b, 7).sort((a, c) => a - c)).toEqual([1, 2, 6, 8, 13, 14])
    for (let p = 0; p < 24; p++) for (const q of nachbarn(b, p)) expect(nachbarn(b, q)).toContain(p)
  })

  it('Wände: dicht trennt alles, ein Wärmetauscher lässt nur Wärme von Wasser zu Wasser durch', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht', [kante(7, 13)]: 'tauscher' } })
    expect(offeneNachbarn(s.brett, 7)).not.toContain(8)
    expect(offeneNachbarn(s.brett, 7)).not.toContain(13)
    expect(wasserNachbarn(s.brett, 7)).not.toContain(8)
    expect(wasserNachbarn(s.brett, 7)).toContain(13)
  })

  it('Zonen: ein geschlossener Balkenring trennt, Züge bleiben in der Zone', () => {
    const ring: Record<string, Balken> = {}
    for (const q of nachbarn({ breite: 6, hoehe: 4 }, 8)) ring[kante(8, q)] = 'dicht'
    const s = leer({ balken: ring })
    const z = zonen(s.brett)
    expect(z[8]).not.toBe(z[9])
    s.plaetze[0] = st('wasser', 1)
    expect(zielGrund(s, 0, 8)).toMatch(/Zonen/)
    expect(zielGrund(s, 0, 23)).toBeNull()
  })

  it('alle drei Anlagen sind spielbar', () => {
    for (let i = 0; i < 8; i++) {
      const teile = zufallsTeile({ rng: 1000 + i })
      const b = baueBrett(3, 4, teile)
      expect(pruefeBrett(b, new Set(netzOrte(teile, b.breite)))).toEqual([])
    }
    expect(TEILE).toHaveLength(12)
    expect(LEHR_TEILE).toHaveLength(6)
    expect(ZWEITE_TEILE).toHaveLength(9)
    for (const szenario of ['lehre', 'zweite', 'zufall'] as const) {
      const s = neuePartie({ szenario, spieler: ['A'], seed: `z-${szenario}` })
      expect(s.plaetze.filter((z) => z?.teil === 'netz').length).toBe(4)
      expect(s.plaetze.some((z, p) => z?.teil === 'netz' && offeneNachbarn(s.brett, p).some((q) => s.plaetze[q]?.teil === 'elektrizitaet'))).toBe(false)
      expect(s.stats.zerstoert).toBe(0)
      expect(s.plaetze.filter((z) => z?.teil === 'elektrizitaet')).toHaveLength(szenario === 'lehre' ? 0 : 1)
      for (const [p, z] of s.plaetze.entries()) {
        if (z?.teil !== 'elektrizitaet') continue
        const kunden = offeneNachbarn(s.brett, p).flatMap((q) => (s.plaetze[q]?.teil === 'netz' ? [s.plaetze[q]!.wert] : []))
        expect(z.wert).toBe(kunden.length ? Math.max(...kunden) : 1)
      }
      expect(s.phase).toBe('spiel')
      expect(s.handgriffe).toBe(s.balance.handgriffe)
      expect(s.kiste).toEqual(szenario === 'lehre' ? { uran: s.balance.uran, stab: s.balance.staebe } : { uran: 0, stab: 0 })
      expect(s.plaetze.filter((z) => z?.teil === 'uran')).toHaveLength(szenario === 'lehre' ? 0 : s.balance.uran)
      expect(s.plaetze.filter((z) => z?.teil === 'stab')).toHaveLength(szenario === 'lehre' ? 0 : s.balance.staebe)
      if (szenario === 'lehre') expect(s.plaetze.some((z) => z?.teil === 'wasser')).toBe(false)
    }
  })
})

describe('Simulation', () => {
  it('dieselbe Lage und derselbe Seed ergeben dasselbe Ergebnis', () => {
    const bau = () => {
      const s = leer({ turbinen: [[1, 2, 8]] })
      s.rng = 42
      s.plaetze[7] = st('uran', 2)
      s.plaetze[8] = st('uran', 2)
      s.plaetze[1] = st('wasser', 3)
      s.plaetze[2] = st('elektrizitaet', 3)
      s.plaetze[9] = st('netz', 3)
      s.plaetze[3] = st('elektrizitaet', 4)
      return s
    }
    expect(bild(takt(bau(), true))).toBe(bild(takt(bau(), true)))
  })

  it('die Speicherreihenfolge ändert das Ergebnis nicht', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[1] = st('wasser', 1)
    s.plaetze[2] = st('wasser', 1)
    s.plaetze[8] = st('wasser', 4)
    const a = takt(s)
    const t = leer()
    t.plaetze[8] = st('wasser', 4)
    t.plaetze[2] = st('wasser', 1)
    t.plaetze[1] = st('wasser', 1)
    t.plaetze[7] = st('uran', 5)
    const b = takt(t)
    expect(a.plaetze.map((z) => z?.wert ?? null)).toEqual(b.plaetze.map((z) => z?.wert ?? null))
  })

  it('ohne Uran bleiben Wasserwürfel stehen', () => {
    const s = leer()
    s.plaetze[0] = st('wasser', 6)
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 1)
    const n = takt(s)
    expect([n.plaetze[0]!.wert, n.plaetze[1]!.wert, n.plaetze[2]!.wert]).toEqual([6, 3, 1])
  })

  it('Wasser 4 neben Wasser 1 gibt in der Welle Wärme ab', () => {
    const s = leer()
    s.plaetze[8] = st('wasser', 4)
    s.plaetze[9] = st('wasser', 1)
    s.welleWeiter.wasser = [8]
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[9]!.wert).toBe(2)
    expect(n.plaetze[8]!.wert + n.plaetze[9]!.wert).toBe(5)
  })

  it('bei mehreren Nachbarn kühlt das gebende Wasser um die Summe der Anstiege', () => {
    const s = leer()
    s.plaetze[8] = st('wasser', 6)
    const nachbarn = wasserNachbarn(s.brett, 8)
    expect(nachbarn.length).toBeGreaterThanOrEqual(2)
    s.plaetze[nachbarn[0]] = st('wasser', 1)
    s.plaetze[nachbarn[1]] = st('wasser', 1)
    s.welleWeiter.wasser = [8]
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(4)
    expect(n.plaetze[nachbarn[0]]!.wert).toBe(2)
    expect(n.plaetze[nachbarn[1]]!.wert).toBe(2)
  })

  it('gebendes Wasser fällt in der Welle nicht unter 1', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 3)
    s.plaetze[8] = st('wasser', 1)
    const nachbarn = wasserNachbarn(s.brett, 8).filter((p) => p !== 7)
    expect(nachbarn.length).toBeGreaterThanOrEqual(2)
    s.plaetze[nachbarn[0]] = st('wasser', 1)
    s.plaetze[nachbarn[1]] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(1)
    const gestiegen = [n.plaetze[nachbarn[0]]!.wert, n.plaetze[nachbarn[1]]!.wert].filter((w) => w === 2)
    expect(gestiegen).toHaveLength(1)
    expect(n.plaetze[8]!.wert).toBeGreaterThanOrEqual(1)
  })

  it('nach dem Uran zeigt der Takt zuerst das erwärmte Wasser und danach die Weitergabe', () => {
    const s = leer()
    s.plaetze[6] = st('uran', 1)
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const titel = lauf.steps.map((schritt) => schritt.titel)
    const heizen = lauf.steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    const weiter = lauf.steps.find((schritt) => schritt.titel === 'Wasser gibt Wärme weiter')
    expect(titel.indexOf('Wasser gibt Wärme weiter')).toBe(titel.indexOf('Wasser am Uran') + 1)
    expect(heizen?.nachher.plaetze[7]?.wert).toBe(1)
    expect(heizen?.nachher.plaetze[8]?.wert).toBe(2)
    expect(heizen?.nachher.plaetze[9]?.wert).toBe(1)
    expect(weiter?.nachher.plaetze[8]?.wert).toBe(1)
    expect(weiter?.nachher.plaetze[9]?.wert).toBe(2)
  })

  it('eine Wasserwelle erreicht in einem Zug nur den direkten Nachbarn', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    s.plaetze[10] = st('wasser', 1)
    const einmal = takt(s)
    expect(einmal.plaetze[9]!.wert).toBe(2)
    expect(einmal.plaetze[10]!.wert).toBe(1)
    einmal.plaetze[7] = st('uran', 1)
    const danach = takt(einmal)
    expect(danach.plaetze[10]!.wert).toBe(2)
  })

  it('eine Frequenzwelle erreicht in einem Zug nur den direkten Nachbarn', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 5)
    s.plaetze[3] = st('elektrizitaet', 3)
    s.plaetze[4] = st('elektrizitaet', 1)
    const einmal = takt(s)
    expect(einmal.plaetze[3]!.wert).toBe(4)
    expect(einmal.plaetze[4]!.wert).toBe(1)
    einmal.plaetze[1] = st('wasser', 1)
    const danach = takt(einmal)
    expect(danach.plaetze[4]!.wert).toBe(2)
  })

  it('die Wasserwelle dreht den direkten Nachbarn, auch bei Unterschied 1', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    s.plaetze[10] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[9]!.wert).toBe(2)
    expect(n.plaetze[10]!.wert).toBe(1)
  })

  it('ohne Verbraucheränderung bleiben Frequenzwürfel stehen', () => {
    const s = leer()
    s.plaetze[0] = st('elektrizitaet', 6)
    s.plaetze[1] = st('elektrizitaet', 3)
    s.plaetze[2] = st('elektrizitaet', 1)
    const n = takt(s)
    expect([n.plaetze[0]!.wert, n.plaetze[1]!.wert, n.plaetze[2]!.wert]).toEqual([6, 3, 1])
  })

  it('nach dem Verbraucherwurf folgt sofort die Frequenzänderung', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 4)
    s.plaetze[7] = st('netz', 2)
    const titel = simulationsTakt(s, { leise: false, wurf: false }).steps.map((schritt) => schritt.titel)
    expect(titel).not.toContain('Wasserwelle')
    expect(titel).not.toContain('Frequenzwelle')
    const turbine = titel.indexOf('Turbinen')
    const wurf = titel.indexOf('Verbraucherbedarf')
    expect(wurf).toBe(turbine + 1)
    expect(titel[wurf + 1]).toBe('Verbraucher an der Frequenz')
  })

  it('die Turbine startet eine Frequenzwelle, bevor Verbraucher senken', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 3)
    s.plaetze[3] = st('elektrizitaet', 1)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const turbine = lauf.steps.find((schritt) => schritt.titel === 'Turbinen')
    expect(turbine?.nachher.plaetze[2]?.wert).toBe(3)
    expect(turbine?.nachher.plaetze[3]?.wert).toBe(2)
    expect(lauf.steps.findIndex((schritt) => schritt.titel === 'Turbinen')).toBeLessThan(lauf.steps.findIndex((schritt) => schritt.titel === 'Verbraucher an der Frequenz'))
  })

  it('nach dem Ufer bleibt der Nachbar des gekühlten Würfels stehen', () => {
    const s = leer({ ufer: true, hoehe: 4, breite: 6 })
    s.plaetze[19] = st('wasser', 3)
    s.plaetze[13] = st('wasser', 3)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const ufer = lauf.steps.find((schritt) => schritt.titel === 'Ufer')
    expect(ufer?.nachher.plaetze[19]?.wert).toBe(2)
    expect(ufer?.nachher.plaetze[13]?.wert).toBe(3)
    expect(lauf.state.welleWeiter.wasser).toEqual([])
  })

  it('ein Verbraucher senkt die Frequenz, der Nachbar bleibt unverändert', () => {
    const s = leer()
    s.plaetze[7] = st('netz', 2)
    s.plaetze[8] = st('elektrizitaet', 4)
    s.plaetze[9] = st('elektrizitaet', 2)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[9]!.wert).toBe(2)
    expect(n.welleWeiter.frequenz).toEqual([])
  })

  it('gesunkener Dampf an der Turbine zieht kein Nachbarwasser mit', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 4)
    s.plaetze[7] = st('wasser', 1)
    s.plaetze[2] = st('elektrizitaet', 2)
    const n = takt(s)
    expect(n.plaetze[1]!.wert).toBe(3)
    expect(n.plaetze[7]!.wert).toBe(1)
  })

  it('ein Verbraucher senkt die Frequenz nur, wenn er mindestens eins niedriger ist', () => {
    const hoch = leer()
    hoch.plaetze[7] = st('netz', 6)
    hoch.plaetze[8] = st('elektrizitaet', 3)
    expect(takt(hoch).plaetze[8]!.wert).toBe(3)
    const runter = leer()
    runter.plaetze[7] = st('netz', 2)
    runter.plaetze[8] = st('elektrizitaet', 5)
    expect(takt(runter).plaetze[8]!.wert).toBe(4)
    const knapp = leer()
    knapp.plaetze[7] = st('netz', 4)
    knapp.plaetze[8] = st('elektrizitaet', 5)
    expect(takt(knapp).plaetze[8]!.wert).toBe(4)
    const gleich = leer()
    gleich.plaetze[7] = st('netz', 3)
    gleich.plaetze[8] = st('elektrizitaet', 3)
    expect(takt(gleich).plaetze[8]!.wert).toBe(3)
    const boden = leer()
    boden.plaetze[7] = st('netz', 4)
    boden.plaetze[8] = st('elektrizitaet', 1)
    expect(takt(boden).plaetze[8]!.wert).toBe(1)
  })

  it('nach dem Senken hebt der gesunkene Würfel den niedrigeren Nachbarn nicht an', () => {
    const s = leer()
    s.plaetze[7] = st('netz', 2)
    s.plaetze[8] = st('elektrizitaet', 4)
    s.plaetze[9] = st('elektrizitaet', 2)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[9]!.wert).toBe(2)
  })

  it('Uran 6 neben einem Wasser 1 setzt das Wasser auf 6', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('uran', 6)
    s.plaetze[1] = st('wasser', 1)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const wasser = lauf.steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    expect(wasser?.nachher.plaetze[7]?.wert).toBe(1)
    expect(wasser?.nachher.plaetze[8]?.wert).toBe(6)
    expect(wasser?.nachher.plaetze[1]?.wert).toBe(6)
    expect(lauf.steps.map((schritt) => schritt.titel)).not.toContain('Wasserwelle')
  })

  it('die Erhöhung eines Urans verteilt sich auf zwei und drei Wasser', () => {
    const zwei = leer()
    zwei.plaetze[7] = st('uran', 6)
    zwei.plaetze[8] = st('uran', 6)
    zwei.plaetze[1] = st('wasser', 1)
    zwei.plaetze[13] = st('wasser', 1)
    const nachZwei = simulationsTakt(zwei, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    expect(nachZwei?.nachher.plaetze[1]?.wert).toBe(4)
    expect(nachZwei?.nachher.plaetze[13]?.wert).toBe(3)

    const drei = leer()
    drei.plaetze[7] = st('uran', 6)
    drei.plaetze[8] = st('uran', 6)
    drei.plaetze[1] = st('wasser', 1)
    drei.plaetze[6] = st('wasser', 1)
    drei.plaetze[13] = st('wasser', 1)
    const schritt = simulationsTakt(drei, { leise: false, wurf: false }).steps.find((s) => s.titel === 'Wasser am Uran')
    const hebung = (p: number) => (schritt?.konten?.[p]?.teile ?? []).filter((t) => t.text.includes('durch Uran')).reduce((n, t) => n + t.d, 0)
    expect([hebung(1), hebung(6), hebung(13)].sort((a, b) => a - b)).toEqual([1, 2, 2])
    expect(hebung(1) + hebung(6) + hebung(13)).toBe(5)

    const ungleich = leer()
    ungleich.plaetze[7] = st('uran', 6)
    ungleich.plaetze[8] = st('uran', 6)
    ungleich.plaetze[1] = st('wasser', 1)
    ungleich.plaetze[13] = st('wasser', 4)
    const nachUngleich = simulationsTakt(ungleich, { leise: false, wurf: false }).steps.find((s) => s.titel === 'Wasser am Uran')
    expect(nachUngleich?.nachher.plaetze[1]?.wert).toBe(5)
    expect(nachUngleich?.nachher.plaetze[13]?.wert).toBe(5)
  })

  it('ein Verbraucher senkt bei zwei Frequenzwürfeln nur einmal', () => {
    const s = leer()
    s.plaetze[7] = st('netz', 2)
    s.plaetze[8] = st('elektrizitaet', 4)
    s.plaetze[2] = st('elektrizitaet', 4)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const zug = lauf.steps.find((schritt) => schritt.titel === 'Verbraucher an der Frequenz')
    const senkung = (schritt: typeof zug, p: number) => (schritt?.konten?.[p]?.teile ?? []).filter((t) => t.text.includes('durch Verbraucher')).reduce((n, t) => n + t.d, 0)
    expect(senkung(zug, 2)).toBe(-1)
    expect(senkung(zug, 8)).toBe(0)
    const hoch = leer()
    hoch.plaetze[7] = st('netz', 2)
    hoch.plaetze[8] = st('elektrizitaet', 5)
    hoch.plaetze[2] = st('elektrizitaet', 3)
    const nachHoch = simulationsTakt(hoch, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Verbraucher an der Frequenz')
    expect(senkung(nachHoch, 8)).toBe(-1)
    expect(senkung(nachHoch, 2)).toBe(0)
  })

  it('Uran sinkt um die Wärme, die berührtes Wasser in diesem Schritt bekommt', () => {
    const zwei = leer()
    zwei.plaetze[6] = st('uran', 4)
    zwei.plaetze[7] = st('stab', 4)
    zwei.plaetze[8] = st('uran', 4)
    zwei.plaetze[1] = st('wasser', 2)
    const lauf = simulationsTakt(zwei, { leise: false, wurf: false })
    const wasser = lauf.steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    expect(wasser?.nachher.plaetze[6]?.wert).toBe(2)
    expect(wasser?.nachher.plaetze[8]?.wert).toBe(4)
    expect(wasser?.nachher.plaetze[1]?.wert).toBe(4)

    const ohne = leer()
    ohne.plaetze[6] = st('uran', 4)
    ohne.plaetze[7] = st('stab', 4)
    ohne.plaetze[8] = st('uran', 4)
    ohne.plaetze[1] = st('wasser', 4)
    const nachOhne = simulationsTakt(ohne, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    expect(nachOhne?.nachher.plaetze[6]?.wert).toBe(4)
    expect(nachOhne?.nachher.plaetze[1]?.wert).toBe(4)

    const boden = leer()
    boden.plaetze[6] = st('uran', 2)
    boden.plaetze[7] = st('stab', 2)
    boden.plaetze[8] = st('uran', 2)
    boden.plaetze[1] = st('wasser', 1)
    const nachBoden = simulationsTakt(boden, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Wasser am Uran')
    expect(nachBoden?.nachher.plaetze[6]?.wert).toBe(1)
    expect(nachBoden?.nachher.plaetze[1]?.wert).toBe(2)
  })

  it('Uran hebt berührtes Wasser nur, wenn das Uran höher ist', () => {
    const eins = leer()
    eins.plaetze[7] = st('uran', 1)
    eins.plaetze[8] = st('wasser', 1)
    expect(takt(eins).plaetze[8]!.wert).toBe(1)
    // Ohne Impuls kühlt Uran vorher um 1. Uran 3 steht beim Wasserzug deshalb auf 2.
    const zwei = leer()
    zwei.plaetze[7] = st('uran', 3)
    zwei.plaetze[8] = st('wasser', 1)
    const nachZwei = takt(zwei)
    expect(nachZwei.plaetze[7]!.wert).toBe(1)
    expect(nachZwei.plaetze[8]!.wert).toBe(2)
    const gleich = leer()
    gleich.plaetze[7] = st('uran', 3)
    gleich.plaetze[8] = st('wasser', 2)
    const nachGleich = takt(gleich)
    expect(nachGleich.plaetze[7]!.wert).toBe(2)
    expect(nachGleich.plaetze[8]!.wert).toBe(2)
    const drei = leer()
    drei.plaetze[6] = st('uran', 2)
    drei.plaetze[7] = st('uran', 2)
    drei.plaetze[8] = st('wasser', 2)
    const nachDrei = takt(drei)
    expect(nachDrei.plaetze[7]!.wert).toBe(2)
    expect(nachDrei.plaetze[8]!.wert).toBe(3)
    const waermer = leer()
    waermer.plaetze[7] = st('uran', 3)
    waermer.plaetze[8] = st('wasser', 5)
    expect(takt(waermer).plaetze[8]!.wert).toBe(5)
    const voll = leer()
    voll.plaetze[7] = st('uran', 1)
    voll.plaetze[8] = st('wasser', 6)
    expect(takt(voll).plaetze[8]!.wert).toBe(6)
  })

  it('Frequenz 4 neben Frequenz 1 wird in der Welle 3 und 2', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 3)
    s.plaetze[3] = st('elektrizitaet', 1)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const turbine = lauf.steps.find((schritt) => schritt.titel === 'Turbinen')
    expect(turbine?.nachher.plaetze[2]?.wert).toBe(3)
    expect(turbine?.nachher.plaetze[3]?.wert).toBe(2)
    expect(lauf.state.plaetze[2]!.wert + lauf.state.plaetze[3]!.wert).toBe(5)
  })

  it('bei mehreren Frequenznachbarn sinkt der gebende Würfel um die Summe der Anstiege', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 4)
    s.plaetze[3] = st('elektrizitaet', 1)
    s.plaetze[7] = st('elektrizitaet', 1)
    const n = takt(s)
    expect(n.plaetze[2]!.wert).toBe(3)
    expect(n.plaetze[3]!.wert).toBe(2)
    expect(n.plaetze[7]!.wert).toBe(2)
  })

  it('gebende Frequenz fällt in der Welle nicht unter 1', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 1)
    s.plaetze[3] = st('elektrizitaet', 1)
    s.plaetze[7] = st('elektrizitaet', 1)
    const n = takt(s)
    expect(n.plaetze[2]!.wert).toBe(1)
    expect([n.plaetze[3]!.wert, n.plaetze[7]!.wert].filter((w) => w === 2)).toHaveLength(1)
  })

  it('die Frequenzwelle zieht den direkten Nachbarn um 1, auch bei Unterschied 1', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 3)
    s.plaetze[3] = st('elektrizitaet', 2)
    s.plaetze[4] = st('elektrizitaet', 1)
    const n = takt(s)
    expect(n.plaetze[2]!.wert).toBe(3)
    expect(n.plaetze[3]!.wert).toBe(3)
    expect(n.plaetze[4]!.wert).toBe(1)
  })

  it('ein Frequenzwürfel ändert sich in der Welle höchstens einmal', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 5)
    s.plaetze[3] = st('elektrizitaet', 3)
    s.plaetze[4] = st('elektrizitaet', 1)
    const n = takt(s)
    expect(n.plaetze[2]!.wert).toBe(5)
    expect(n.plaetze[3]!.wert).toBe(4)
    expect(n.plaetze[4]!.wert).toBe(1)
  })

  it('ein Wasserwürfel ändert sich in der Welle höchstens einmal', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('wasser', 3)
    s.plaetze[9] = st('wasser', 3)
    s.plaetze[10] = st('wasser', 3)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(4)
    expect(n.plaetze[9]!.wert).toBe(4)
    expect(n.plaetze[10]!.wert).toBe(3)
  })

  it('Umsetzen erzeugt keine Energie und kühlt nicht', () => {
    const s = leer()
    s.plaetze[7] = st('wasser', 4)
    s.plaetze[8] = st('elektrizitaet', 5)
    s.plaetze[9] = st('uran', 3)
    const summe = wertSumme(s, 'wasser') + wertSumme(s, 'elektrizitaet') + wertSumme(s, 'uran')
    const a = ziehe(s, { von: 7, nach: 13 })
    if (!a.ok) throw new Error(a.grund)
    const b = ziehe(a.state, { von: 8, nach: 'vorrat' })
    if (!b.ok) throw new Error(b.grund)
    const c = ziehe(b.state, { von: 'vorrat', nach: 14 })
    if (!c.ok) throw new Error(c.grund)
    expect(c.state.plaetze[13]!.wert).toBe(4)
    expect(c.state.plaetze[14]!.wert).toBe(1)
    expect(c.state.plaetze[9]!.wert).toBe(3)
    expect(wertSumme(c.state, 'wasser') + wertSumme(c.state, 'elektrizitaet') + wertSumme(c.state, 'uran')).toBe(summe - 4)
    expect(quelleGrund(s, 9)).toBeNull()
  })

  it('ein Verbraucher hebt die Frequenz nicht zu seinem Wurf hin an', () => {
    const s = leer()
    s.plaetze[7] = st('netz', 6)
    s.plaetze[8] = st('elektrizitaet', 3)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
  })

  it('Verseuchung geht je Takt nur eine Kante', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.verseucht).toBe(true)
    expect(n.plaetze[9]!.verseucht).toBe(false)
  })

  it('Uran am Maximum bleibt stehen, und jeder weitere Heizimpuls gibt einen Schadensmarker', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('uran', 6)
    s.plaetze[14] = st('wasser', 3)
    const a = simulationsTakt(s, { leise: true, wurf: false }).state
    expect(a.schaden).toBe(2)
    expect(a.plaetze[14]!.wert).toBe(6)
    expect(a.plaetze[7]!.wert).toBeLessThan(6)
    expect(a.plaetze[8]!.wert).toBeLessThan(6)
    const knapp = leer()
    knapp.plaetze[7] = st('uran', 5)
    knapp.plaetze[8] = st('uran', 6)
    knapp.plaetze[1] = st('uran', 6)
    const b = simulationsTakt(knapp, { leise: true, wurf: false }).state
    expect(b.plaetze[7]!.wert).toBe(6)
    expect(b.plaetze[8]!.wert).toBe(6)
    expect(b.plaetze[1]!.wert).toBe(6)
    expect(b.schaden).toBe(3)
  })

  it('beim fünften Schadensmarker schmilzt der Kern', () => {
    const s = leer()
    s.schaden = 4
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('uran', 6)
    const n = rundeBeenden({ ...s, log: [], kette: [] }, true, true, false).state
    expect(n.schaden).toBeGreaterThanOrEqual(5)
    expect(n.phase).toBe('ende')
    expect(n.ende?.art).toBe('schmelze')
  })

  it('ein Wasser gibt an Turbinen höchstens einmal ab', () => {
    const s = leer({ turbinen: [[1, 2, 8], [1, 7, 8]] })
    s.plaetze[1] = st('wasser', 4)
    s.plaetze[2] = st('elektrizitaet', 2)
    s.plaetze[7] = st('elektrizitaet', 2)
    const n = takt(s)
    expect(n.plaetze[1]!.wert).toBe(3)
    expect(n.plaetze[2]!.wert + n.plaetze[7]!.wert).toBe(5)
    expect(wertSumme(n, 'elektrizitaet')).toBe(5)
  })

  it('zwei Verbraucher an einem Frequenzwürfel: der kleinere Platz zieht zuerst, der Würfel nur einmal', () => {
    const s = leer()
    s.plaetze[8] = st('elektrizitaet', 4)
    s.plaetze[7] = st('netz', 2)
    s.plaetze[9] = st('netz', 3)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[7]?.teil).toBe('netz')
    expect(n.plaetze[9]?.teil).toBe('netz')
  })

  it('Vorschau und Takt rechnen gleich, ohne unbekannte Würfe', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[7] = st('uran', 3)
    s.plaetze[13] = st('uran', 3)
    s.plaetze[8] = st('stab', 4)
    s.plaetze[1] = st('wasser', 2)
    s.plaetze[2] = st('elektrizitaet', 3)
    s.plaetze[9] = st('netz', 3)
    const a = simulationsTakt(s, { leise: true, wurf: false }).state
    const b = rundeBeenden({ ...s, log: [], kette: [] }, true, true, false).state
    expect(a.plaetze.map((z) => z && { teil: z.teil, wert: z.wert, verseucht: z.verseucht })).toEqual(
      // rundeBeenden schaltet die Runde weiter, die Würfel bleiben dieselben, solange nichts endet.
      b.phase === 'ende' ? b.plaetze.map((z) => z && { teil: z.teil, wert: z.wert, verseucht: z.verseucht }) : b.plaetze.map((z) => z && { teil: z.teil, wert: z.wert, verseucht: z.verseucht }),
    )
    expect(simulationsTakt(s, { leise: false, wurf: false }).steps.length).toBeGreaterThan(5)
    expect(s.plaetze[9]!.wert).toBe(3)
    const schritte = rundeBeenden({ ...s, log: [], kette: [] }, false, true, false).steps
    const konten: Record<number, { start: number; ende: number; teile: { text: string; d: number }[] }> = {}
    for (const st of schritte) {
      if (!st.konten) continue
      for (const [key, k] of Object.entries(st.konten)) {
        const p = Number(key)
        const alt = konten[p]
        if (!alt) konten[p] = { start: k.start, ende: k.ende, teile: [...k.teile] }
        else if (k.start === alt.start) {
          konten[p] = { start: alt.start, ende: k.ende, teile: [...k.teile] }
        } else {
          konten[p] = { start: alt.start, ende: k.ende, teile: [...alt.teile, ...k.teile] }
        }
      }
    }
    expect(konten[7].start).toBe(3)
    expect(konten[7].ende).toBe(a.plaetze[7]!.wert)
    expect(konten[7].teile.length).toBeGreaterThan(0)
    expect(b.plaetze[9]!.wert).toBe(3)
    expect(b.schichtkasse).toBe(s.schichtkasse)
  })
})

describe('Konstruktionen', () => {
  it('1 zwei benachbarte Uran heben sich', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('uran', 1)
    const n = takt(s)
    expect(n.plaetze[7]!.wert).toBe(2)
    expect(n.plaetze[8]!.wert).toBe(2)
  })

  it('2 ein Stab auf 4 lässt das Paar bis 4 steigen und nicht darüber', () => {
    const s = leer()
    s.plaetze[6] = st('uran', 3)
    s.plaetze[8] = st('uran', 3)
    s.plaetze[7] = st('stab', 4)
    expect(uranQuellen(s, 6)).toEqual([8])
    const n = takt(s)
    expect(n.plaetze[6]!.wert).toBe(4)
    expect(n.plaetze[8]!.wert).toBe(4)
    const m = takt(n)
    expect(m.plaetze[6]!.wert).toBe(4)
    expect(m.plaetze[8]!.wert).toBe(4)
  })

  it('der Stab ist die Obergrenze, der blockierte Anstieg geht auf das andere Uran', () => {
    const s = leer()
    s.plaetze[6] = st('uran', 4)
    s.plaetze[7] = st('stab', 3)
    s.plaetze[8] = st('uran', 2)
    expect(uranQuellen(s, 6)).toEqual([8])
    expect(uranQuellen(s, 8)).toEqual([6])
    const reaktion = simulationsTakt(s, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Uranreaktion')
    expect(reaktion?.nachher.plaetze[6]?.wert).toBeLessThanOrEqual(4)
    expect(reaktion?.nachher.plaetze[8]?.wert).toBe(3)
    const n = takt(s)
    expect(n.plaetze[6]!.wert).toBeLessThanOrEqual(4)
    expect(n.plaetze[8]!.wert).toBe(3)
    const mitWasser = leer()
    mitWasser.plaetze[6] = st('uran', 4)
    mitWasser.plaetze[7] = st('stab', 3)
    mitWasser.plaetze[8] = st('uran', 2)
    mitWasser.plaetze[9] = st('wasser', 2)
    const nachWasser = takt(mitWasser)
    expect(nachWasser.plaetze[6]!.wert).toBeLessThanOrEqual(4)
    expect(nachWasser.plaetze[8]!.wert).toBe(3)
    expect(nachWasser.plaetze[9]!.wert).toBe(2)
  })

  it('verbundenes Uran kühlt nur, wenn der Stab niedriger ist als eines der Uran', () => {
    const gleich = leer()
    gleich.plaetze[6] = st('uran', 4)
    gleich.plaetze[7] = st('stab', 4)
    gleich.plaetze[8] = st('uran', 4)
    expect(uranUeberStab(gleich, 6)).toBe(true)
    expect(uranUeberStab(gleich, 8)).toBe(true)
    expect(stabHaeltKuehlung(gleich, 6)).toBe(true)
    expect(uranQuellen(gleich, 6)).toEqual([8])
    const reaktion = simulationsTakt(gleich, { leise: false, wurf: false }).steps.find((schritt) => schritt.titel === 'Uranreaktion')
    expect(reaktion?.nachher.plaetze[6]?.wert).toBe(4)
    expect(reaktion?.nachher.plaetze[8]?.wert).toBe(4)
    const nachGleich = takt(gleich)
    expect(nachGleich.plaetze[6]!.wert).toBe(4)
    expect(nachGleich.plaetze[8]!.wert).toBe(4)

    const niedriger = leer()
    niedriger.plaetze[6] = st('uran', 4)
    niedriger.plaetze[7] = st('stab', 3)
    niedriger.plaetze[8] = st('uran', 4)
    expect(uranUeberStab(niedriger, 6)).toBe(true)
    expect(stabHaeltKuehlung(niedriger, 6)).toBe(false)
    expect(uranQuellen(niedriger, 6)).toEqual([8])
    const nachNiedriger = takt(niedriger)
    expect(nachNiedriger.plaetze[6]!.wert).toBe(3)
    expect(nachNiedriger.plaetze[8]!.wert).toBe(3)

    const stabEins = leer()
    stabEins.plaetze[6] = st('uran', 4)
    stabEins.plaetze[7] = st('stab', 1)
    stabEins.plaetze[8] = st('uran', 4)
    const nachEins = takt(stabEins)
    expect(nachEins.plaetze[6]!.wert).toBe(3)
    expect(nachEins.plaetze[8]!.wert).toBe(3)

    const einsHoeher = leer()
    einsHoeher.plaetze[6] = st('uran', 4)
    einsHoeher.plaetze[7] = st('stab', 3)
    einsHoeher.plaetze[8] = st('uran', 3)
    expect(uranQuellen(einsHoeher, 6)).toEqual([8])
    expect(uranQuellen(einsHoeher, 8)).toEqual([6])
    expect(stabHaeltKuehlung(einsHoeher, 6)).toBe(false)
    expect(stabHaeltKuehlung(einsHoeher, 8)).toBe(false)
    const nachEinsHoeher = takt(einsHoeher)
    expect(nachEinsHoeher.plaetze[6]!.wert).toBe(3)
    expect(nachEinsHoeher.plaetze[8]!.wert).toBe(2)

    const allein = leer()
    allein.plaetze[6] = st('uran', 4)
    allein.plaetze[7] = st('stab', 4)
    expect(uranUeberStab(allein, 6)).toBe(false)
    expect(stabHaeltKuehlung(allein, 6)).toBe(false)
    expect(takt(allein).plaetze[6]!.wert).toBe(3)

    const ohneStab = leer()
    ohneStab.plaetze[6] = st('uran', 4)
    expect(takt(ohneStab).plaetze[6]!.wert).toBe(3)
  })

  it('3 drei Uran im Dreieck heben sich je um 2', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('uran', 1)
    s.plaetze[14] = st('uran', 1)
    expect(uranWirkt(s.brett, s.plaetze, 7).sort((a, b) => a - b)).toEqual([8, 14])
    const n = takt(s)
    expect(n.plaetze[7]!.wert).toBe(3)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[14]!.wert).toBe(3)
  })

  it('4 eine Wasserleitung trägt den Zug vom Uran in einem Zug nur einen Platz weiter', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    s.plaetze[10] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[9]!.wert).toBe(2)
    expect(n.plaetze[10]!.wert).toBe(1)
  })

  it('5 ein geschlossener Wasserring bleibt in der Summe erhalten', () => {
    const s = leer()
    // 1-2-8-7-1 ist ein Ring auf dem versetzten Gitter? 1 grenzt an 2 und 7, 7 an 8, 8 an 2.
    s.plaetze[1] = st('wasser', 6)
    s.plaetze[2] = st('wasser', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[7] = st('wasser', 3)
    const n = takt(s)
    expect(wertSumme(n, 'wasser')).toBe(11)
    expect(n.plaetze.every((z) => !z || z.teil !== 'wasser' || (z.wert >= 1 && z.wert <= 6))).toBe(true)
  })

  it('6 zwei Wärmequellen speisen dieselbe Turbine', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 3)
    s.plaetze[8] = st('elektrizitaet', 2)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(4)
    expect(n.plaetze[1]!.wert).toBe(2)
    expect(n.plaetze[2]!.wert).toBe(2)
  })

  it('7 eine Turbine ohne Frequenz verbraucht keinen Dampf', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 4)
    const n = takt(s)
    expect(n.plaetze[1]!.wert).toBe(4)
  })

  it('eine Turbine hebt nur Frequenzwürfel auf ihren drei Plätzen', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('elektrizitaet', 5)
    s.plaetze[9] = st('elektrizitaet', 4)
    const lauf = simulationsTakt(s, { leise: false, wurf: false })
    const turbine = lauf.steps.find((schritt) => schritt.titel === 'Turbinen')
    expect(turbine?.wirkungen).toEqual([{ von: 1, nach: 2, art: 'turbine' }])
    expect(turbine?.nachher.plaetze[2]?.wert).toBe(6)
    expect(turbine?.nachher.plaetze[9]?.wert).toBe(4)
    expect(lauf.state.plaetze[1]!.wert).toBe(2)
  })

  it('8 ein Netz ohne Kraftwerk zahlt nur, wenn der Verbraucher die Frequenz senkt', () => {
    const s = leer()
    s.plaetze[7] = st('netz', 2)
    s.plaetze[8] = st('elektrizitaet', 6)
    const n = takt(s, true)
    expect(n.plaetze[7]!.wert).toBe(5)
    expect(n.plaetze[8]!.wert).toBe(5)
    expect(n.schichtkasse).toBe(5)
    const gleich = leer()
    gleich.plaetze[7] = st('netz', 3)
    gleich.plaetze[8] = st('elektrizitaet', 3)
    const g = takt(gleich, true)
    expect(g.schichtkasse).toBe(0)
    expect(g.plaetze[8]!.wert).toBe(3)
    const ohne = leer()
    ohne.plaetze[7] = st('netz', 3)
    const m = takt(ohne, true)
    expect(m.schichtkasse).toBe(0)
    expect(m.plaetze[7]!.wert).toBe(3)
  })

  it('9 Überproduktion hebt die Frequenz, bis Verbraucher sie wieder senken', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 5)
    s.plaetze[2] = st('wasser', 5)
    s.plaetze[8] = st('elektrizitaet', 3)
    s.plaetze[9] = st('netz', 3)
    const n = takt(s, true)
    expect(n.plaetze[8]!.wert).toBeGreaterThanOrEqual(3)
  })

  it('10 ein Verbraucher senkt die Frequenz auf 1 und wird zerstört', () => {
    const s = leer()
    s.plaetze[8] = st('elektrizitaet', 2)
    s.plaetze[7] = st('netz', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.wert).toBe(1)
    expect(n.plaetze[7]).toBeNull()
  })

  it('11 ein Wärmetauscher gibt die Wasserwelle weiter und hält Verseuchung auf', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'tauscher' } })
    s.plaetze[1] = st('uran', 5)
    s.plaetze[7] = st('wasser', 1, true)
    s.plaetze[8] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[7]!.wert).toBe(3)
    expect(n.plaetze[8]!.wert).toBe(2)
    expect(n.plaetze[8]!.verseucht).toBe(false)
  })

  it('12 eine Wand schirmt Verseuchung teilweise ab, der Kernrand nicht', () => {
    const s = leer({ kern: [7], balken: { [kante(7, 8)]: 'dicht' } })
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[6] = st('wasser', 1)
    const n = takt(s)
    expect(n.plaetze[8]!.verseucht).toBe(false)
    expect(n.plaetze[6]!.verseucht).toBe(true)
  })
})

describe('Partie', () => {
  it('Lehranlage beginnt unvollständig und ohne zerstörte Verbraucher', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'l' })
    expect(s.plaetze.some((z) => z?.teil === 'wasser' || z?.teil === 'uran' || z?.teil === 'stab' || z?.teil === 'elektrizitaet')).toBe(false)
    expect(s.plaetze[LEHR.elektrizitaet]).toBeNull()
    expect(s.vorrat.netz).toBe(7)
    for (const p of LEHR.verbraucher) expect(s.plaetze[p]?.teil).toBe('netz')
    expect(s.plaetze.filter((z) => z?.teil === 'netz')).toHaveLength(LEHR.verbraucher.length)
    expect(s.stats.zerstoert).toBe(0)
    expect(s.kiste).toEqual({ uran: 2, stab: 2 })
    expect(s.phase).toBe('spiel')
    expect(s.handgriffe).toBe(s.balance.handgriffe)
    const uran = ziehe(s, { von: 'kiste-uran', nach: 18 })
    if (!uran.ok) throw new Error(uran.grund)
    expect(uran.state.plaetze[18]).toEqual({ teil: 'uran', wert: 1, verseucht: false })
    expect(uran.state.kiste.uran).toBe(1)
    expect(uran.state.handgriffe).toBe(s.handgriffe - 1)
    const stab = ziehe(uran.state, { von: 'kiste-stab', nach: 19, wert: 1 })
    if (!stab.ok) throw new Error(stab.grund)
    expect(stab.state.plaetze[19]).toEqual({ teil: 'stab', wert: 1, verseucht: false })
    expect(stab.state.kiste.stab).toBe(1)
    const oben = stab.state.plaetze.findIndex((z, p) => z === null && !stab.state.brett.ufer[p])
    expect(zielGrund(stab.state, 'fluss', oben)).toBeNull()
    const wasser = ziehe(stab.state, { von: 'fluss', nach: oben })
    if (!wasser.ok) throw new Error(wasser.grund)
    expect(wasser.state.plaetze[oben]?.teil).toBe('wasser')
    expect(wasser.state.handgriffe).toBe(stab.state.handgriffe - 1)
    expect(zielGrund(wasser.state, oben, 'fluss')).toMatch(/untersten/)
    const uferplatz = wasser.state.plaetze.findIndex((z, p) => z === null && wasser.state.brett.ufer[p])
    const amUfer = structuredClone(wasser.state)
    amUfer.plaetze[uferplatz] = { teil: 'wasser', wert: 1, verseucht: false }
    expect(zielGrund(amUfer, uferplatz, 'fluss')).toBeNull()
    const turbine = new Set(s.brett.turbinen.flat())
    const dist = Array(s.plaetze.length).fill(99)
    const q = [...turbine]
    for (const p of turbine) dist[p] = 0
    while (q.length) {
      const p = q.shift()!
      for (const n of offeneNachbarn(s.brett, p)) if (dist[n] > dist[p] + 1) {
        dist[n] = dist[p] + 1
        q.push(n)
      }
    }
    for (const p of LEHR.verbraucher) expect(dist[p]).toBeGreaterThanOrEqual(3)
    const bruecke = s.plaetze.some((_, p) => s.plaetze[p] === null && offeneNachbarn(s.brett, p).some((q) => turbine.has(q)) && offeneNachbarn(s.brett, p).some((q) => LEHR.verbraucher.includes(q)))
    expect(bruecke).toBe(false)
    expect(s.plaetze[0]).toBeNull()
    const kette = Array(s.plaetze.length).fill(99)
    const lauf = [...s.brett.turbinen.flat()]
    for (const p of lauf) kette[p] = 0
    while (lauf.length) {
      const p = lauf.shift()!
      for (const n of offeneNachbarn(s.brett, p)) {
        if (kette[n] < 99 || LEHR.verbraucher.includes(n)) continue
        kette[n] = kette[p] + 1
        lauf.push(n)
      }
    }
    const freiOderWasser = (n: number) => s.plaetze[n] === null || s.plaetze[n]?.teil === 'wasser'
    for (const v of LEHR.verbraucher) {
      const kontakte = offeneNachbarn(s.brett, v).filter((n) => freiOderWasser(n) && kette[n] <= 3)
      expect(kontakte.length).toBeGreaterThan(0)
    }
    const erste = new Set<number>()
    for (const v of LEHR.verbraucher) {
      for (const ziel of offeneNachbarn(s.brett, v).filter((n) => kette[n] <= 3 && freiOderWasser(n))) {
        let p = ziel
        while (kette[p] > 1) {
          const vor = offeneNachbarn(s.brett, p).find((n) => kette[n] === kette[p] - 1)
          if (vor === undefined) break
          p = vor
        }
        if (kette[p] === 1) erste.add(p)
      }
    }
    expect(erste.size).toBeGreaterThan(1)
  })

  it('ein Frequenzwürfel kommt zu Beginn aus dem Vorrat und kostet einen Handgriff', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'start-frequenz' })
    expect(s.phase).toBe('spiel')
    expect(quelleGrund(s, 'vorrat')).toBeNull()
    expect(quelleGrund(s, 'fluss')).toBeNull()
    expect(s.plaetze[LEHR.elektrizitaet]).toBeNull()
    const frei = s.plaetze.findIndex((z) => z === null)
    const gelegt = ziehe(s, { von: 'vorrat', nach: frei })
    if (!gelegt.ok) throw new Error(gelegt.grund)
    expect(gelegt.state.plaetze[frei]?.teil).toBe('elektrizitaet')
    expect(gelegt.state.handgriffe).toBe(s.handgriffe - 1)
    expect(gelegt.state.vorrat.netz).toBe(s.vorrat.netz - 1)
  })

  it('Verbraucher dürfen ohne Frequenz gelegt werden und werden beim Zug nicht zerstört', () => {
    const s = leer()
    s.vorrat.verbraucher = 1
    s.plaetze[8] = st('elektrizitaet', 1)
    expect(zielGrund(s, 'vorrat-verbraucher', 7)).toBeNull()
    const r = ziehe(s, { von: 'vorrat-verbraucher', nach: 7 })
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.plaetze[7]?.teil).toBe('netz')
  })

  it('ein neuer Frequenzwürfel startet bei 1 und übernimmt nur die höchste Verbraucherzahl daneben', () => {
    const s = leer()
    s.vorrat.netz = 3
    s.plaetze[7] = st('elektrizitaet', 2)
    s.plaetze[8] = st('elektrizitaet', 5)
    const r = ziehe(s, { von: 'vorrat', nach: 14 })
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.plaetze[14]!.wert).toBe(1)
    const kunde = leer()
    kunde.vorrat.netz = 2
    kunde.plaetze[8] = st('netz', 6)
    kunde.plaetze[1] = st('netz', 4)
    const n = ziehe(kunde, { von: 'vorrat', nach: 7 })
    if (!n.ok) throw new Error(n.grund)
    expect(n.state.plaetze[7]!.wert).toBe(6)
    const eins = leer()
    eins.vorrat.netz = 1
    eins.plaetze[8] = st('netz', 1)
    const daneben = ziehe(eins, { von: 'vorrat', nach: 7 })
    if (!daneben.ok) throw new Error(daneben.grund)
    expect(daneben.state.plaetze[7]!.wert).toBe(1)
    const frei = ziehe(n.state, { von: 'vorrat', nach: 22 })
    if (!frei.ok) throw new Error(frei.grund)
    expect(frei.state.plaetze[22]!.wert).toBe(1)
  })

  it('eine Wand hält den Verbraucherwert ab, ein zurückgelegter Würfel folgt der Startregel', () => {
    const hinterWand = leer({ balken: { [kante(7, 8)]: 'dicht' } })
    hinterWand.vorrat.netz = 1
    hinterWand.plaetze[8] = st('netz', 5)
    const wand = ziehe(hinterWand, { von: 'vorrat', nach: 7 })
    if (!wand.ok) throw new Error(wand.grund)
    expect(wand.state.plaetze[7]!.wert).toBe(1)
    const s = leer()
    s.plaetze[7] = st('elektrizitaet', 4)
    s.plaetze[8] = st('elektrizitaet', 5)
    const a = ziehe(s, { von: 7, nach: 'vorrat' })
    if (!a.ok) throw new Error(a.grund)
    const b = ziehe(a.state, { von: 'vorrat', nach: 7 })
    if (!b.ok) throw new Error(b.grund)
    expect(b.state.plaetze[7]!.wert).toBe(1)
    const neben = leer()
    neben.plaetze[6] = st('elektrizitaet', 4)
    neben.plaetze[8] = st('netz', 3)
    const weg = ziehe(neben, { von: 6, nach: 'vorrat' })
    if (!weg.ok) throw new Error(weg.grund)
    const wieder = ziehe(weg.state, { von: 'vorrat', nach: 7 })
    if (!wieder.ok) throw new Error(wieder.grund)
    expect(wieder.state.plaetze[7]!.wert).toBe(3)
  })

  it('zurückgelegte Frequenz startet beim neuen Legen wieder bei 1', () => {
    const s = leer()
    s.plaetze[7] = st('elektrizitaet', 4)
    const a = ziehe(s, { von: 7, nach: 'vorrat' })
    if (!a.ok) throw new Error(a.grund)
    const b = ziehe(a.state, { von: 'vorrat', nach: 8 })
    if (!b.ok) throw new Error(b.grund)
    expect(b.state.plaetze[8]!.wert).toBe(1)
  })

  it('am Ufer kühlt Wasser um 1', () => {
    const s = leer({ ufer: true })
    s.plaetze[19] = st('wasser', 3)
    expect(simulationsTakt(s, { leise: true, wurf: false }).state.plaetze[19]!.wert).toBe(2)
  })

  it('Naturgrenze und alte Spielstände', () => {
    expect(naturRisiko(4)).toBe(0)
    expect(naturRisiko(5)).toBeCloseTo(1 / 32)
    const s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'speicher' })
    expect(alsPartie(JSON.parse(JSON.stringify(s)))).not.toBeNull()
    expect(alsPartie({ ...s, version: 5 })).toBeNull()
  })

  it('stilllegen rechnet ab', () => {
    const s = leer()
    s.schichtkasse = 5
    s.rundenInSchicht = 1
    const n = stilllegen(s)
    expect(n.ende?.art).toBe('freiwillig')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital + 5)
  })

  it('Bots spielen ganze Partien ohne Fehler', () => {
    const e = spielePartie({ seed: 't-vorsichtig', szenario: 'lehre', arten: ['vorsichtig'], maxRunden: 40 })
    expect(e.runden).toBeGreaterThan(1)
  }, 60_000)

  it('Verseuchung läuft am Rundenende', () => {
    const s = leer()
    s.plaetze[7] = st('wasser', 1, true)
    s.plaetze[6] = st('wasser', 1)
    expect(simulationsTakt(s, { leise: true, wurf: false }).state.plaetze[6]!.verseucht).toBe(true)
  })

  it('Flusswasser bringt keine Verunreinigung mit, und ein alter Spielstand hängt nicht am Kesselstein', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'fluss' })
    const gelegt = ziehe(s, { von: 'fluss', nach: 18 })
    if (!gelegt.ok) throw new Error(gelegt.grund)
    expect(gelegt.state.plaetze[18]).toEqual({ teil: 'wasser', wert: 1, verseucht: false })
    expect(gelegt.text).toBeUndefined()
    const nach = rundeBeenden(gelegt.state, true, true, false).state
    expect(nach.plaetze.some((z) => (z as { teil: string } | null)?.teil === 'schwarz')).toBe(false)
    expect(nach.phase).toBe('spiel')

    const alt = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
    alt.version = 31
    alt.phase = 'platzieren'
    alt.offen = [{ art: 'kesselstein', von: 18 }]
    alt.fluss = { schwarz: 2, gruen: 1 }
    const plaetze = (alt.plaetze as (Stueck | null)[]).slice()
    plaetze[18] = { teil: 'wasser', wert: 2, verseucht: false, schmutzig: true } as Stueck
    plaetze[19] = { teil: 'schwarz', wert: 0, verseucht: true } as unknown as Stueck
    alt.plaetze = plaetze
    const geladen = alsPartie(alt)
    expect(geladen).not.toBeNull()
    expect(geladen!.version).toBe(32)
    expect(geladen!.phase).not.toBe('platzieren')
    expect(geladen!.plaetze[19]).toBeNull()
    expect(geladen!.plaetze[18]?.teil).toBe('wasser')
    expect(geladen!.plaetze[18]).not.toHaveProperty('schmutzig')
    expect(geladen!.fluss).toEqual({ gruen: 1 })
  })
})
