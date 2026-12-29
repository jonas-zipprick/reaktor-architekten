import { describe, expect, it } from 'vitest'
import { kantenDerRichtung, kantenDerRunde, W8_PHASEN } from './ausbreitung.ts'
import { baueBrett, nachbarn } from './brett.ts'
import { neuePartie, rundeBeenden } from './partie.ts'
import { simulationsTakt } from './simulation.ts'
import { tauscheWaerme } from './waerme.ts'
import type { GameState, Stueck, Teil } from './types.ts'
import { ziehe } from './zuege.ts'

const st = (teil: Teil, wert: number): Stueck => ({ teil, wert, verseucht: false })

function brettMit(breite: number, hoehe: number, felder: (number | null)[]): GameState {
  const s = neuePartie({ szenario: 'lehre', spieler: ['Test'], seed: 'test', balance: { breite, hoehe, w8Fest: 1 } })
  s.brett = baueBrett(breite, hoehe)
  s.brett.ufer = s.brett.ufer.map(() => false)
  s.plaetze = felder.map((w) => (w === null ? null : st('wasser', w)))
  s.balance = { ...s.balance, breite, hoehe, w8Fest: 1, wasserTausch: 1, uranWasser: 0, uranUran: 0, frequenzTausch: 0, turbineWirkung: 0 }
  s.schaden = 0
  return s
}

const werte = (s: GameState) => s.plaetze.map((z) => z?.wert ?? null)
const summe = (s: GameState) => s.plaetze.reduce((n, z) => n + (z?.wert ?? 0), 0)

describe('Quadrat und W8', () => {
  it('kennt nur vier Nachbarn, keine Diagonalen', () => {
    const b = baueBrett(3, 3)
    expect(nachbarn(b, 4).sort((a, c) => a - c)).toEqual([1, 3, 5, 7])
    expect(nachbarn(b, 0).sort((a, c) => a - c)).toEqual([1, 3])
  })

  it('wertet jede Kante je Runde genau einmal', () => {
    for (let w8 = 1; w8 <= 8; w8++) {
      const kanten = kantenDerRunde(4, 3, w8)
      const keys = kanten.map((k) => (k.a < k.b ? `${k.a}-${k.b}` : `${k.b}-${k.a}`))
      expect(new Set(keys).size).toBe(keys.length)
      expect(keys.length).toBe(4 * 2 + 3 * 3)
      expect(W8_PHASEN[w8]).toHaveLength(2)
    }
    expect(kantenDerRichtung(2, 2, 'NS').map((k) => [k.a, k.b])).toEqual([[0, 2], [1, 3]])
  })
})

describe('Wärmetausch', () => {
  it('folgt der Tabelle und ist unabhängig von der Reihenfolge', () => {
    const faelle: [number, number, number, number][] = [
      [6, 1, 5, 2],
      [6, 2, 5, 3],
      [6, 4, 5, 5],
      [5, 2, 4, 3],
      [4, 2, 3, 3],
      [4, 3, 4, 3],
      [3, 3, 3, 3],
      [1, 6, 2, 5],
    ]
    for (const [a, b, ea, eb] of faelle) {
      expect(tauscheWaerme(a, b, 2, 1, 1, 6)).toEqual({ a: ea, b: eb, menge: ea === a ? 0 : 1 })
      const rueck = tauscheWaerme(b, a, 2, 1, 1, 6)
      expect([rueck.b, rueck.a]).toEqual([ea, eb])
    }
  })
})

describe('Beispiele', () => {
  it('A Nord nach Süd ergibt 5, 3, 3', () => {
    const s = brettMit(1, 3, [6, 3, 2])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, w8: 1, nurAusbreitung: true })
    const erste = lauf.steps.find((x) => x.titel === 'Kante')
    expect(erste?.nachher.plaetze.map((z) => z?.wert)).toEqual([5, 4, 2])
    expect(werte(lauf.state)).toEqual([5, 3, 3])
    expect(summe(lauf.state)).toBe(11)
  })

  it('B Süd nach Nord ergibt 5, 4, 2', () => {
    const s = brettMit(1, 3, [6, 3, 2])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, w8: 3, nurAusbreitung: true })
    const erste = lauf.steps.find((x) => x.titel === 'Kante')
    expect(erste?.nachher.plaetze.map((z) => z?.wert)).toEqual([6, 3, 2])
    expect(werte(lauf.state)).toEqual([5, 4, 2])
    expect(summe(lauf.state)).toBe(11)
  })

  it('C W8 1 ergibt 4 3 / 3 3 und erhält 13', () => {
    const s = brettMit(2, 2, [6, 1, 2, 4])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, w8: 1, nurAusbreitung: true })
    const nachNS = lauf.steps.filter((x) => x.phase === 'Nord → Süd' && x.titel === 'Kante').at(-1)
    expect(nachNS?.nachher.plaetze.map((z) => z?.wert)).toEqual([5, 2, 3, 3])
    expect(werte(lauf.state)).toEqual([4, 3, 3, 3])
    expect(summe(s)).toBe(13)
    expect(summe(lauf.state)).toBe(13)
  })

  it('D bleibt für jedes W8 erhalten, begrenzt und wiederholbar', () => {
    const felder = [
      null, null, 6, null, null, null,
      null, null, 1, null, null, 4,
      2, 5, 4, 1, 1, null,
      null, null, 1, null, null, 6,
      null, null, 2, null, null, null,
    ]
    const start = brettMit(6, 5, felder)
    const vorher = summe(start)
    expect(vorher).toBe(33)
    for (let w8 = 1; w8 <= 8; w8++) {
      const a = simulationsTakt(start, { leise: true, wurf: false, w8, nurAusbreitung: true })
      const b = simulationsTakt(start, { leise: true, wurf: false, w8, nurAusbreitung: true })
      expect(summe(a.state)).toBe(vorher)
      expect(werte(a.state)).toEqual(werte(b.state))
      expect(a.kanten).toBe(6 * 4 + 5 * 5)
      for (const z of a.state.plaetze) if (z) expect(z.wert).toBeGreaterThanOrEqual(1)
      for (const z of a.state.plaetze) if (z) expect(z.wert).toBeLessThanOrEqual(6)
    }
  })

  it('ein leeres Feld unterbricht den Austausch', () => {
    const s = brettMit(1, 3, [6, null, 1])
    const lauf = simulationsTakt(s, { leise: true, wurf: false, w8: 1, nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([6, null, 1])
  })

  it('hält größere Übertragung davon ab, den kälteren Würfel wärmer zu machen', () => {
    expect(tauscheWaerme(6, 1, 2, 5, 1, 6)).toEqual({ a: 4, b: 3, menge: 2 })
  })
})

describe('Stoffe', () => {
  it('Uran gibt Wärme an kälteres Wasser ab und sinkt selbst', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('uran', 6), st('wasser', 1)]
    s.balance = { ...s.balance, uranWasser: 1, quellenWaerme: 1, uranKuehlung: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, w8: 5 })
    expect(lauf.state.plaetze[0]?.wert).toBe(5)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
  })

  it('zwei Uran direkt nebeneinander steigen, auch wenn ein Stab daneben liegt', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('uran', 2), st('uran', 2), st('stab', 1)]
    s.balance = { ...s.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, w8: 5 })
    expect(lauf.state.plaetze[0]?.wert).toBe(3)
    expect(lauf.state.plaetze[1]?.wert).toBe(3)
  })

  it('ein blockierter Stabanstieg geht auf das andere Uran', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('uran', 4), st('stab', 3), st('uran', 2)]
    s.balance = { ...s.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 1, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, w8: 5 })
    expect(lauf.state.plaetze[0]?.wert).toBe(3)
    expect(lauf.state.plaetze[2]?.wert).toBe(3)
  })

  it('eine Turbine hebt die Frequenz nur einmal je Dampf', () => {
    const s = brettMit(2, 1, [null, null])
    s.brett.turbinen = [0, 1]
    s.plaetze = [st('wasser', 3), st('elektrizitaet', 1)]
    s.balance = { ...s.balance, turbineWirkung: 1, turbinenLeistung: 1, wasserTausch: 0, frequenzTausch: 0, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, w8: 5 })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
  })
})

describe('Partie', () => {
  it('startet auf dem Quadrat, würfelt den Bedarf und zeigt den W8 erst nach dem Rundenende', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Jonas'], seed: 'runde' })
    expect(s.brett.breite).toBe(6)
    expect(s.letzterW8).toBeNull()
    expect(s.plaetze.filter((z) => z?.teil === 'netz')).toHaveLength(4)
    const wasser = ziehe(s, { von: 'fluss', nach: 8 })
    expect(wasser.ok).toBe(true)
    if (!wasser.ok) return
    const lauf = rundeBeenden(wasser.state, false, false, false, 1)
    expect(lauf.steps.some((x) => x.titel === 'W8' && x.w8 === 1)).toBe(true)
    expect(lauf.state.letzterW8).toBeNull()
    expect(lauf.state.brett.breite * lauf.state.brett.hoehe).toBe(36)
  })
})
