import { describe, expect, it } from 'vitest'
import { kantenDerRichtung, kantenDerRunde, RICHTUNGEN, type Richtung } from './ausbreitung.ts'
import { baueBrett, nachbarn } from './brett.ts'
import { neuePartie, rundeBeenden, uebergeben } from './partie.ts'
import { simulationsTakt } from './simulation.ts'
import { tauscheWaerme } from './waerme.ts'
import type { GameState, Stueck, Teil } from './types.ts'
import { ziehe } from './zuege.ts'

const st = (teil: Teil, wert: number): Stueck => ({ teil, wert, verseucht: false })

function brettMit(breite: number, hoehe: number, felder: (number | null)[]): GameState {
  const s = neuePartie({ szenario: 'lehre', spieler: ['Test'], seed: 'test', balance: { breite, hoehe, richtungFest: 1 } })
  s.brett = baueBrett(breite, hoehe)
  s.brett.ufer = s.brett.ufer.map(() => false)
  s.plaetze = felder.map((w) => (w === null ? null : st('wasser', w)))
  s.balance = { ...s.balance, breite, hoehe, richtungFest: 1, wasserTausch: 1, uranWasser: 0, uranUran: 0, frequenzTausch: 0, turbineWirkung: 0 }
  s.schaden = 0
  return s
}

const werte = (s: GameState) => s.plaetze.map((z) => z?.wert ?? null)
const summe = (s: GameState) => s.plaetze.reduce((n, z) => n + (z?.wert ?? 0), 0)

describe('Quadrat und Richtung', () => {
  it('kennt nur vier Nachbarn, keine Diagonalen', () => {
    const b = baueBrett(3, 3)
    expect(nachbarn(b, 4).sort((a, c) => a - c)).toEqual([1, 3, 5, 7])
    expect(nachbarn(b, 0).sort((a, c) => a - c)).toEqual([1, 3])
  })

  it('wertet jede Kante der gewählten Achse genau einmal', () => {
    for (const richtung of RICHTUNGEN) {
      const kanten = kantenDerRunde(4, 3, richtung)
      const keys = kanten.map((k) => (k.a < k.b ? `${k.a}-${k.b}` : `${k.b}-${k.a}`))
      expect(new Set(keys).size).toBe(keys.length)
      expect(keys.length).toBe(richtung === 'NS' || richtung === 'SN' ? 4 * 2 : 3 * 3)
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
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'NS', nurAusbreitung: true })
    const erste = lauf.steps.find((x) => x.titel === 'Wärme')
    expect(erste?.nachher.plaetze.map((z) => z?.wert)).toEqual([5, 4, 2])
    expect(werte(lauf.state)).toEqual([5, 3, 3])
    expect(summe(lauf.state)).toBe(11)
  })

  it('B Süd nach Nord lässt 6, 3, 2 stehen', () => {
    const s = brettMit(1, 3, [6, 3, 2])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'SN', nurAusbreitung: true })
    const erste = lauf.steps.find((x) => x.titel === 'Wärme')
    expect(erste?.nachher.plaetze.map((z) => z?.wert)).toEqual([6, 3, 2])
    expect(werte(lauf.state)).toEqual([6, 3, 2])
    expect(lauf.steps.some((x) => x.zeilen.some((z) => z.text.includes('sendet nach Süden')))).toBe(false)
    expect(summe(lauf.state)).toBe(11)
  })

  it('C Nord nach Süd ergibt 5 1 / 3 4 und erhält 13', () => {
    const s = brettMit(2, 2, [6, 1, 2, 4])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'NS', nurAusbreitung: true })
    const nachNS = lauf.steps.filter((x) => x.phase === 'Nord → Süd' && x.titel === 'Wärme').at(-1)
    expect(nachNS?.nachher.plaetze.map((z) => z?.wert)).toEqual([5, 1, 3, 4])
    expect(werte(lauf.state)).toEqual([5, 1, 3, 4])
    expect(summe(s)).toBe(13)
    expect(summe(lauf.state)).toBe(13)
  })

  it('D bleibt für jede Richtung erhalten, begrenzt und wiederholbar', () => {
    const bild = ['    6', '    1     4', '2 5 4 1 1', '    1     6', '    2']
    const felder: (number | null)[] = []
    for (const zeile of bild) {
      for (let c = 0; c < 6; c++) {
        const zeichen = zeile[c * 2]
        felder.push(zeichen && zeichen !== ' ' ? Number(zeichen) : null)
      }
    }
    const start = brettMit(6, 5, felder)
    expect(start.brett.breite).toBe(6)
    expect(start.brett.hoehe).toBe(5)
    expect(werte(start)).toEqual([null, null, 6, null, null, null, null, null, 1, null, null, 4, 2, 5, 4, 1, 1, null, null, null, 1, null, null, 6, null, null, 2, null, null, null])
    const vorher = summe(start)
    expect(vorher).toBe(33)
    const ende: Record<Richtung, (number | null)[]> = {
      NS: [null, null, 5, null, null, null, null, null, 2, null, null, 4, 2, 5, 3, 1, 1, null, null, null, 2, null, null, 6, null, null, 2, null, null, null],
      SN: [null, null, 6, null, null, null, null, null, 2, null, null, 4, 2, 5, 3, 1, 1, null, null, null, 2, null, null, 6, null, null, 1, null, null, null],
      WO: [null, null, 6, null, null, null, null, null, 1, null, null, 4, 2, 4, 4, 1, 2, null, null, null, 1, null, null, 6, null, null, 2, null, null, null],
      OW: [null, null, 6, null, null, null, null, null, 1, null, null, 4, 3, 4, 4, 1, 1, null, null, null, 1, null, null, 6, null, null, 2, null, null, null],
    }
    for (const richtung of RICHTUNGEN) {
      const a = simulationsTakt(start, { leise: true, wurf: false, richtung, nurAusbreitung: true })
      const b = simulationsTakt(start, { leise: true, wurf: false, richtung, nurAusbreitung: true })
      expect(werte(a.state)).toEqual(ende[richtung])
      expect(summe(a.state)).toBe(vorher)
      expect(werte(a.state)).toEqual(werte(b.state))
      expect(a.kanten).toBe(richtung === 'NS' || richtung === 'SN' ? 6 * 4 : 5 * 5)
      for (const z of a.state.plaetze) if (z) expect(z.wert).toBeGreaterThanOrEqual(1)
      for (const z of a.state.plaetze) if (z) expect(z.wert).toBeLessThanOrEqual(6)
    }
  })

  it('ein leeres Feld wird nicht übersprungen', () => {
    const s = brettMit(1, 3, [6, null, 1])
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([6, null, 1])
  })

  it('Wasser 3 neben Wasser 2 wird 2 und 3', () => {
    const s = brettMit(1, 2, [3, 2])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([2, 3])
    expect(lauf.steps.some((x) => x.titel === 'Wärme' && x.linie?.[0] === 0 && x.linie?.[1] === 1)).toBe(true)
  })

  it('lässt gleich warmes oder wärmeres Wasser stehen', () => {
    const gleich = simulationsTakt(brettMit(1, 2, [3, 3]), { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(gleich.state)).toEqual([3, 3])
    const waermer = simulationsTakt(brettMit(1, 2, [2, 3]), { leise: false, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(waermer.state)).toEqual([2, 3])
    expect(waermer.steps.filter((x) => x.titel === 'Wärme').every((x) => !x.linie)).toBe(true)
  })

  it('Wasser 6 nördlich von Wasser 1 wird bei Nord nach Süd 5 und 2', () => {
    const s = brettMit(1, 2, [6, 1])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([5, 2])
    expect(lauf.steps.some((x) => x.titel === 'Wärme' && x.linie?.[0] === 0 && x.linie?.[1] === 1)).toBe(true)
  })

  it('bei Süd nach Nord fliegt das nördliche Wasser nicht nach Süden', () => {
    const s = brettMit(1, 2, [6, 1])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'SN', nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([6, 1])
    expect(lauf.steps.some((x) => x.titel === 'Wärme' && x.linie?.[0] === 0)).toBe(false)
    expect(lauf.steps.some((x) => x.zeilen.some((z) => z.text.includes('Wasser 1 sendet nach Norden')))).toBe(true)
    expect(lauf.steps.filter((x) => x.titel === 'Wärme').every((x) => !x.linie)).toBe(true)
  })

  it('animiert nur wirksame Schüsse und Teilchen', () => {
    const leer = brettMit(2, 1, [null, null])
    leer.plaetze = [st('elektrizitaet', 4), null]
    leer.balance = { ...leer.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const ohneTreffer = simulationsTakt(leer, { leise: false, wurf: false, richtung: 'WO' })
    expect(ohneTreffer.steps.some((x) => x.titel === 'Verbraucher' && !x.linie)).toBe(true)

    const voll = brettMit(2, 1, [null, null])
    voll.plaetze = [st('elektrizitaet', 4), st('netz', 6)]
    voll.balance = { ...voll.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const ohneEffekt = simulationsTakt(voll, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(ohneEffekt.state.plaetze[1]?.wert).toBe(6)
    expect(ohneEffekt.steps.some((x) => x.titel === 'Verbraucher' && x.zeilen.some((z) => z.text.includes('Verbraucher bleibt 6')) && !x.linie)).toBe(true)

    const treffer = brettMit(2, 1, [null, null])
    treffer.plaetze = [st('elektrizitaet', 4), st('netz', 2)]
    treffer.balance = { ...treffer.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const wirksam = simulationsTakt(treffer, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(wirksam.state.plaetze[0]?.wert).toBe(3)
    expect(wirksam.state.plaetze[1]?.wert).toBe(3)
    expect(wirksam.steps.some((x) => x.titel === 'Verbraucher' && x.linie?.[0] === 0 && x.linie?.[1] === 1)).toBe(true)

    const neutron = brettMit(2, 1, [null, null])
    neutron.plaetze = [st('uran', 2), null]
    neutron.balance = { ...neutron.balance, uranUran: 1, uranWasser: 0, uranKuehlung: 0 }
    const daneben = simulationsTakt(neutron, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(daneben.steps.some((x) => x.titel === 'Neutron' && !x.linie)).toBe(true)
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
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO' })
    expect(lauf.state.plaetze[0]?.wert).toBe(5)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
    const voll = brettMit(2, 1, [null, null])
    voll.plaetze = [st('uran', 6), st('wasser', 1)]
    voll.balance = { ...voll.balance, uranWasser: 1, quellenWaerme: 6, uranKuehlung: 0 }
    const geheizt = simulationsTakt(voll, { leise: true, wurf: false, richtung: 'WO' })
    expect(geheizt.state.plaetze[0]?.wert).toBe(1)
    expect(geheizt.state.plaetze[1]?.wert).toBe(6)
    expect(geheizt.state.plaetze[1]?.teil).toBe('wasser')
    const gegen = brettMit(2, 1, [null, null])
    gegen.plaetze = [st('wasser', 1), st('uran', 6)]
    gegen.balance = { ...gegen.balance, uranWasser: 1, quellenWaerme: 6, uranKuehlung: 0, uranUran: 0 }
    const west = simulationsTakt(gegen, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(west.state.plaetze[0]?.wert).toBe(1)
    expect(west.state.plaetze[1]?.wert).toBe(6)
    const ost = simulationsTakt(gegen, { leise: true, wurf: false, richtung: 'OW', nurAusbreitung: true })
    expect(ost.state.plaetze[0]?.wert).toBe(6)
    expect(ost.state.plaetze[1]?.wert).toBe(1)
    expect(ost.state.plaetze[0]?.teil).toBe('wasser')
  })

  it('zwei Uran in gewählter Richtung: nur das getroffene steigt', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('uran', 2), st('uran', 2)]
    s.balance = { ...s.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const ost = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(ost.state.plaetze.map((z) => z?.wert)).toEqual([2, 3])
    expect(ost.steps.some((x) => x.titel === 'Neutron' && x.zeilen.some((z) => z.text.includes('Getroffen: Uran 2')))).toBe(true)
    const west = simulationsTakt(s, { leise: true, wurf: false, richtung: 'OW', nurAusbreitung: true })
    expect(west.state.plaetze.map((z) => z?.wert)).toEqual([3, 2])
  })

  it('ein Stab lässt das Neutron durch, wenn der Sender mindestens den Stabwert zeigt', () => {
    const gleich = brettMit(3, 1, [null, null, null])
    gleich.plaetze = [st('uran', 3), st('stab', 3), st('uran', 2)]
    gleich.balance = { ...gleich.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const lauf = simulationsTakt(gleich, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(3)
    expect(lauf.state.plaetze[2]?.wert).toBe(3)
    expect(lauf.steps.some((x) => x.zeilen.some((z) => z.text.includes('lässt das Neutron durch')))).toBe(true)

    const hoeher = brettMit(3, 1, [null, null, null])
    hoeher.plaetze = [st('uran', 4), st('stab', 3), st('uran', 2)]
    hoeher.balance = { ...hoeher.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const durch = simulationsTakt(hoeher, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(durch.state.plaetze[0]?.wert).toBe(4)
    expect(durch.state.plaetze[2]?.wert).toBe(3)
    expect(durch.steps.some((x) => x.zeilen.some((z) => z.text.includes('lässt das Neutron durch')))).toBe(true)
  })

  it('ein Stab hält das Neutron auf, wenn der Sender unter dem Stabwert liegt', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('uran', 2), st('stab', 3), st('uran', 2)]
    s.balance = { ...s.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[2]?.wert).toBe(2)
    expect(lauf.steps.some((x) => x.zeilen.some((z) => z.text.includes('hält das Neutron auf')))).toBe(true)
  })

  it('Wasser und ein leeres Feld halten das Neutron nicht auf', () => {
    const s = brettMit(4, 1, [null, null, null, null])
    s.plaetze = [st('uran', 2), st('wasser', 1), null, st('uran', 2)]
    s.balance = { ...s.balance, uranUran: 1, uranWasser: 0, wasserTausch: 0, uranKuehlung: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[3]?.wert).toBe(3)
  })

  it('eine gewählte Richtung trifft nur auf ihrer Achse', () => {
    const s = brettMit(2, 2, [null, null, null, null])
    s.plaetze = [st('uran', 2), st('uran', 2), st('uran', 2), null]
    s.balance = { ...s.balance, uranUran: 1, uranWasser: 0, uranKuehlung: 0 }
    const ost = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(ost.state.plaetze.map((z) => z?.wert ?? null)).toEqual([2, 3, 2, null])
    const sued = simulationsTakt(s, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(sued.state.plaetze.map((z) => z?.wert ?? null)).toEqual([2, 2, 3, null])
  })

  it('Uran ohne Wassertreffer kühlt nicht', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('uran', 4), null]
    s.balance = { ...s.balance, uranUran: 1, uranWasser: 1, uranKuehlung: 1, wasserTausch: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO' })
    expect(lauf.state.plaetze[0]?.wert).toBe(4)
  })

  it('Uran sinkt, wenn es kälteres Wasser trifft, und kühlt danach ohne Neutronentreffer', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('uran', 4), st('wasser', 1)]
    s.balance = { ...s.balance, uranUran: 0, uranWasser: 1, quellenWaerme: 1, uranKuehlung: 1, wasserTausch: 0, turbineWirkung: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO' })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.teil).toBe('wasser')
  })

  it('eine Turbine hebt die Frequenz nur einmal je Dampf', () => {
    const s = brettMit(2, 1, [null, null])
    s.brett.turbinen = [0, 1]
    s.plaetze = [st('wasser', 3), st('elektrizitaet', 1)]
    s.balance = { ...s.balance, turbineWirkung: 1, turbinenLeistung: 1, wasserTausch: 0, frequenzTausch: 0, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO' })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
  })

  it('die Turbine hebt nur den Frequenzwürfel in Flugrichtung', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.brett.turbinen = [1]
    s.plaetze = [st('elektrizitaet', 1), st('wasser', 3), st('elektrizitaet', 1)]
    s.balance = { ...s.balance, turbineWirkung: 1, turbinenLeistung: 1, wasserTausch: 0, frequenzTausch: 0, uranWasser: 0, uranUran: 0 }
    const ost = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO' })
    expect(ost.state.plaetze.map((z) => z?.wert)).toEqual([1, 2, 2])
    expect(ost.steps.some((x) => x.titel === 'Turbine' && x.linie?.[0] === 1 && x.linie?.[1] === 2)).toBe(true)
    const west = simulationsTakt(s, { leise: true, wurf: false, richtung: 'OW' })
    expect(west.state.plaetze.map((z) => z?.wert)).toEqual([2, 2, 1])
  })

  it('Energie in Flugrichtung hebt nur den Verbraucher davor und zahlt nicht', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('elektrizitaet', 4), st('netz', 2)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, uranWasser: 0, uranUran: 0, turbineWirkung: 0 }
    s.schichtkasse = 0
    const west = simulationsTakt(s, { leise: false, wurf: false, richtung: 'OW', nurAusbreitung: true })
    expect(west.state.plaetze[0]?.wert).toBe(4)
    expect(west.state.plaetze[1]?.wert).toBe(2)
    expect(west.state.schichtkasse).toBe(0)
    const ost = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(ost.state.plaetze[0]?.wert).toBe(3)
    expect(ost.state.plaetze[1]?.wert).toBe(3)
    expect(ost.state.plaetze[1]?.teil).toBe('netz')
    expect(ost.state.schichtkasse).toBe(0)
    expect(ost.steps.some((x) => x.titel === 'Verbraucher' && x.zeilen.some((z) => z.text.includes('Verbraucher steigt auf 3')))).toBe(true)
  })

  it('ein leeres Feld wird von der Energie zum Verbraucher nicht übersprungen', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('elektrizitaet', 4), null, st('netz', 2)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    s.schichtkasse = 0
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(4)
    expect(lauf.state.plaetze[2]?.wert).toBe(2)
    expect(lauf.state.schichtkasse).toBe(0)
  })

  it('ein Treffer hebt den Verbraucher auch dann, wenn er höher ist als die Frequenz', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('elektrizitaet', 3), st('netz', 5)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    s.schichtkasse = 0
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(6)
    expect(lauf.state.schichtkasse).toBe(0)
  })

  it('ein Verbraucher neben der Frequenz steigt nicht, wenn die Energie von ihm wegfliegt', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('netz', 2), st('elektrizitaet', 4)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(4)
  })

  it('ein Richtungsklick senkt den Verbraucher nicht', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('netz', 4), st('netz', 1)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO' })
    expect(lauf.state.plaetze[0]?.wert).toBe(4)
    expect(lauf.state.plaetze[1]?.wert).toBe(1)
    expect(lauf.steps.some((x) => x.titel === 'Verbrauch')).toBe(false)
  })

  it('ein Verbraucher sendet nichts', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('netz', 4), st('elektrizitaet', 3)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(4)
    expect(lauf.state.plaetze[1]?.wert).toBe(3)
    expect(lauf.steps.filter((x) => x.titel === 'Verbraucher').every((x) => x.paar?.[0] !== 0 && x.linie?.[0] !== 0)).toBe(true)
  })

  it('die Schichtübergabe zerstört Verbraucher auf 1 oder 6 und lässt die anderen', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Jonas', 'Wassili'], seed: 'uebergabe' })
    s.plaetze[0] = st('netz', 1)
    s.plaetze[5] = st('netz', 6)
    s.plaetze[30] = st('netz', 3)
    s.plaetze[35] = st('netz', 4)
    s.rundenInSchicht = 1
    s.angefasst = false
    const lauf = uebergeben(s)
    expect(lauf.ok).toBe(true)
    if (!lauf.ok) return
    expect(lauf.steps?.[0]?.titel).toBe('Übergabe')
    expect(lauf.steps?.[0]?.treffer).toEqual([0, 5])
    expect(lauf.steps?.[0]?.nachher.plaetze[0]?.wert).toBe(1)
    expect(lauf.steps?.[1]?.nachher.plaetze[0]).toBeNull()
    expect(lauf.steps?.[1]?.nachher.plaetze[5]).toBeNull()
    expect(lauf.state.plaetze[0]).toBeNull()
    expect(lauf.state.plaetze[5]).toBeNull()
    expect(lauf.state.plaetze[30]?.wert).toBe(3)
    expect(lauf.state.plaetze[35]?.wert).toBe(4)
  })
})

describe('Partie', () => {
  it('startet auf dem Quadrat und zeigt die Richtung erst nach dem Rundenende', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['Jonas'], seed: 'runde' })
    expect(s.brett.breite).toBe(6)
    expect(s.letzteRichtung).toBeNull()
    expect(s.plaetze.filter((z) => z?.teil === 'netz')).toHaveLength(4)
    const wasser = ziehe(s, { von: 'fluss', nach: 8 })
    expect(wasser.ok).toBe(true)
    if (!wasser.ok) return
    const lauf = rundeBeenden(wasser.state, false, false, false, 'NS')
    expect(lauf.steps.some((x) => x.titel === 'Richtung' && x.richtung === 'NS')).toBe(true)
    expect(lauf.state.letzteRichtung).toBeNull()
    expect(lauf.state.brett.breite * lauf.state.brett.hoehe).toBe(36)
  })
})

describe('Auftrag Abschnitt 16', () => {
  it('hält die Ränder und lässt Wärme nicht um die Ecke laufen', () => {
    const s = brettMit(2, 2, [6, null, null, 1])
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(werte(lauf.state)).toEqual([6, null, null, 1])
    expect(nachbarn(s.brett, 0)).toEqual([1, 2])
  })

  it('lässt verschiedene Materialien auf einer Kante getrennt', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('wasser', 6), st('uran', 1), st('elektrizitaet', 1)]
    s.balance = { ...s.balance, uranWasser: 1, quellenWaerme: 6, frequenzTausch: 1, uranUran: 0, uranKuehlung: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze.map((z) => z?.teil)).toEqual(['wasser', 'uran', 'elektrizitaet'])
    expect(lauf.state.plaetze[2]?.wert).toBe(1)
  })

  it('nutzt einen geänderten Wert noch in derselben Ausbreitung', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.plaetze = [st('uran', 6), st('wasser', 1), st('wasser', 1)]
    s.balance = { ...s.balance, uranWasser: 1, quellenWaerme: 6, wasserTausch: 1, uranKuehlung: 0, uranUran: 0 }
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.teil).toBe('uran')
    expect(lauf.state.plaetze[1]?.teil).toBe('wasser')
    expect(lauf.state.plaetze[2]?.teil).toBe('wasser')
    expect(lauf.state.plaetze[1]!.wert + lauf.state.plaetze[2]!.wert).toBe(7)
    expect(lauf.steps.some((x) => x.zeilen.some((z) => z.text.includes('Wasser 6 sendet nach Osten auf Wasser 1')))).toBe(true)
  })

  it('wiederholt denselben Wurf aus dem gespeicherten Zufall', () => {
    const a = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'zufall-1' })
    const b = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'zufall-1' })
    a.balance.richtungFest = 0
    b.balance.richtungFest = 0
    const links = simulationsTakt(a, { leise: true, wurf: false })
    const rechts = simulationsTakt(b, { leise: true, wurf: false })
    expect(links.state.letzteRichtung).toBe(rechts.state.letzteRichtung)
    expect(links.state.rng).toBe(rechts.state.rng)
    expect(links.state.plaetze).toEqual(rechts.state.plaetze)
  })

  it('lässt mehr Züge zu, als die alte Handgriffzahl erlaubte', () => {
    let s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'viele-zuege' })
    s.handgriffe = 0
    for (const nach of [8, 9, 10, 11, 12, 13, 14]) {
      const zug = ziehe(s, { von: 'fluss', nach })
      expect(zug.ok).toBe(true)
      if (!zug.ok) return
      s = zug.state
      expect(s.plaetze[nach]?.teil).toBe('wasser')
    }
    expect(s.handgriffe).toBe(0)
  })

  it('macht einen Handgriff rückgängig und wiederholt ihn vom alten Stand', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'zug' })
    const vorher = structuredClone(s)
    const zug = ziehe(s, { von: 'fluss', nach: 8 })
    expect(zug.ok).toBe(true)
    if (!zug.ok) return
    expect(s.plaetze).toEqual(vorher.plaetze)
    expect(zug.state.plaetze[8]?.teil).toBe('wasser')
    const wiederholt = ziehe(vorher, { von: 'fluss', nach: 8 })
    expect(wiederholt.ok).toBe(true)
    if (!wiederholt.ok) return
    expect(wiederholt.state.plaetze).toEqual(zug.state.plaetze)
    expect(wiederholt.state.rng).toBe(zug.state.rng)
    const lauf = simulationsTakt(zug.state, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    const nochmal = simulationsTakt(wiederholt.state, { leise: true, wurf: false, richtung: 'NS', nurAusbreitung: true })
    expect(nochmal.state.plaetze).toEqual(lauf.state.plaetze)
  })

  it('gibt Frequenz 4 neben Frequenz 1 eine Stufe weiter', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('elektrizitaet', 4), st('elektrizitaet', 1)]
    s.balance = { ...s.balance, frequenzTausch: 1, wasserTausch: 0, uranWasser: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze.map((z) => z?.wert)).toEqual([3, 2])
    expect(lauf.state.plaetze.every((z) => z?.teil === 'elektrizitaet')).toBe(true)
  })

  it('Frequenz 3 trifft Verbraucher 2 und wird 2, der Verbraucher 3', () => {
    const s = brettMit(2, 1, [null, null])
    s.plaetze = [st('elektrizitaet', 3), st('netz', 2)]
    s.balance = { ...s.balance, frequenzTausch: 0, wasserTausch: 0, turbineWirkung: 0, uranUran: 0 }
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(lauf.state.plaetze[0]?.wert).toBe(2)
    expect(lauf.state.plaetze[1]?.wert).toBe(3)
    expect(lauf.state.plaetze[0]?.teil).toBe('elektrizitaet')
    expect(lauf.state.plaetze[1]?.teil).toBe('netz')
  })

  it('überträgt Frequenz nur von der höheren zur niedrigeren in Flugrichtung', () => {
    const ost = brettMit(2, 1, [null, null])
    ost.plaetze = [st('elektrizitaet', 3), st('elektrizitaet', 2)]
    ost.balance = { ...ost.balance, frequenzTausch: 1, wasserTausch: 0, uranWasser: 0, turbineWirkung: 0 }
    const nachOst = simulationsTakt(ost, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(nachOst.state.plaetze.map((z) => z?.wert)).toEqual([2, 3])
    const west = brettMit(2, 1, [null, null])
    west.plaetze = [st('elektrizitaet', 3), st('elektrizitaet', 2)]
    west.balance = { ...west.balance, frequenzTausch: 1, wasserTausch: 0, uranWasser: 0, turbineWirkung: 0 }
    const nachWest = simulationsTakt(west, { leise: true, wurf: false, richtung: 'OW', nurAusbreitung: true })
    expect(nachWest.state.plaetze.map((z) => z?.wert)).toEqual([3, 2])
  })

  it('aktiviert Turbine und Stabpaar je Runde nur einmal und endet ohne Schleife', () => {
    const s = brettMit(3, 1, [null, null, null])
    s.brett.turbinen = [0, 1]
    s.plaetze = [st('wasser', 4), st('elektrizitaet', 1), st('stab', 3)]
    s.balance = { ...s.balance, turbineWirkung: 1, turbinenLeistung: 1, wasserTausch: 0, frequenzTausch: 0 }
    const start = Date.now()
    const lauf = simulationsTakt(s, { leise: true, wurf: false, richtung: 'WO' })
    expect(Date.now() - start).toBeLessThan(1000)
    expect(lauf.kanten).toBe(2)
    expect(lauf.state.plaetze[0]?.wert).toBe(3)
    expect(lauf.state.plaetze[1]?.wert).toBe(2)
    const stab = brettMit(3, 1, [null, null, null])
    stab.plaetze = [st('uran', 2), st('stab', 4), st('uran', 2)]
    stab.balance = { ...stab.balance, uranUran: 1, stabWirkung: 1, uranKuehlung: 0, uranWasser: 0 }
    const einmal = simulationsTakt(stab, { leise: true, wurf: false, richtung: 'WO', nurAusbreitung: true })
    expect(einmal.state.plaetze[0]?.wert).toBe(2)
    expect(einmal.state.plaetze[2]?.wert).toBe(2)
  })

  it('legt einen Frequenzwürfel neben einen höheren Frequenzwürfel und übernimmt dessen Zahl', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'frequenz-legen' })
    s.plaetze[8] = st('elektrizitaet', 4)
    const allein = ziehe(s, { von: 'vorrat', nach: 16 })
    expect(allein.ok).toBe(true)
    if (!allein.ok) return
    expect(allein.state.plaetze[16]?.wert).toBe(1)
    const daneben = ziehe(s, { von: 'vorrat', nach: 9 })
    expect(daneben.ok).toBe(true)
    if (!daneben.ok) return
    expect(daneben.state.plaetze[9]?.teil).toBe('elektrizitaet')
    expect(daneben.state.plaetze[9]?.wert).toBe(4)
    expect(daneben.state.plaetze[8]?.wert).toBe(4)
  })

  it('nennt den Ausgleich Wasser 6 und Wasser 1 als Wasser 5 und Wasser 2', () => {
    const s = brettMit(2, 1, [6, 1])
    const lauf = simulationsTakt(s, { leise: false, wurf: false, richtung: 'WO', nurAusbreitung: true })
    const text = lauf.steps.flatMap((x) => x.zeilen.map((z) => z.text)).join('\n')
    expect(text).toContain('Wasser 6 sendet nach Osten auf Wasser 1')
    expect(text).toContain('Temperaturdifferenz: 5')
    expect(text).toContain('Übertragung: 1 Wärme')
    expect(text).toContain('Ergebnis: Wasser 5 und Wasser 2')
    expect(lauf.state.plaetze.every((z) => z?.teil === 'wasser')).toBe(true)
  })
})
