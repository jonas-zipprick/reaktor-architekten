import { describe, expect, it } from 'vitest'
import { baueBrett, kante, LEHR_TEILE, nachbarn, offeneNachbarn, TEILE, uranWirkt, warmeNachbarn, zonen, zufallsTeile } from './brett.ts'
import { DEFAULT_BALANCE } from './config.ts'
import { darfUebergeben, LEHR, neuePartie, platziere, rundeBeenden, stilllegen, uebergeben } from './partie.ts'
import { spielePartie } from './report.ts'
import { naturRisiko, rundenEndeA, rundenEndeB } from './runde.ts'
import { alsPartie } from './storage.ts'
import type { Balken, GameState, Stueck, Teil } from './types.ts'
import { quelleGrund, ziehe, zielGrund } from './zuege.ts'

/** Leeres Brett ohne Teile: breite × hoehe Plätze, auf Wunsch mit Kern, Ufer und Balken. */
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
    turbinen: opt.turbinen ?? [],
    teile: [],
  }
  s.plaetze = Array(n).fill(null)
  s.verbraucher = [3, 3, 3, 3, 3]
  s.netzlast = 3
  return s
}

const st = (teil: Teil, wert = 0, verseucht = false): Stueck => ({ teil, wert, verseucht })

function rundenEnde(s: GameState): GameState {
  return rundeBeenden(s, true, true).state
}

describe('Gitter', () => {
  it('Nachbarn im versetzten Sechseckgitter', () => {
    const b = { breite: 6, hoehe: 4 }
    // Gerade Reihe 0, Platz 1: O 2, W 0, SO 7, SW 6.
    expect(nachbarn(b, 1).sort((a, c) => a - c)).toEqual([0, 2, 6, 7])
    // Ungerade Reihe 1, Platz 7: O 8, W 6, NO 2, NW 1, SO 14, SW 13.
    expect(nachbarn(b, 7).sort((a, c) => a - c)).toEqual([1, 2, 6, 8, 13, 14])
    for (let p = 0; p < 24; p++) for (const q of nachbarn(b, p)) expect(nachbarn(b, q)).toContain(p)
  })

  it('Balken: dicht trennt alles, Wärmebalken lässt nur Wärme durch', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht', [kante(7, 13)]: 'waerme' } })
    expect(offeneNachbarn(s.brett, 7)).not.toContain(8)
    expect(offeneNachbarn(s.brett, 7)).not.toContain(13)
    expect(warmeNachbarn(s.brett, 7)).not.toContain(8)
    expect(warmeNachbarn(s.brett, 7)).toContain(13)
  })

  it('Zonen: ein geschlossener Balkenring trennt, Züge bleiben in der Zone', () => {
    const ring: Record<string, Balken> = {}
    for (const q of nachbarn({ breite: 6, hoehe: 4 }, 8)) ring[kante(8, q)] = 'dicht'
    const s = leer({ balken: ring })
    const z = zonen(s.brett)
    expect(z[8]).not.toBe(z[9])
    expect(z[0]).toBe(z[23])
    s.plaetze[0] = st('wasser', 1)
    expect(zielGrund(s, 0, 8)).toMatch(/Zonen/)
    expect(zielGrund(s, 0, 23)).toBeNull()
    // Über eine Ablage geht es in jede Zone.
    expect(zielGrund(s, 'fluss', 8)).toBeNull()
  })

  it('neun Brettteile mit je zwei Seiten, vier davon mit Lehrseite', () => {
    expect(TEILE).toHaveLength(9)
    for (const t of TEILE) expect(t.seiten.length).toBe(2)
    expect(TEILE.filter((t) => t.seiten.some((x) => x.lehre))).toHaveLength(4)
    expect(LEHR_TEILE).toHaveLength(4)
  })

  it('Zufallsanlage: 3 × 3 Teile, 9 × 6 Plätze, Kern und Trafos vorhanden, jede Zone erreichbar über Ablagen', () => {
    for (let i = 0; i < 20; i++) {
      const teile = zufallsTeile({ rng: 1000 + i })
      const b = baueBrett(3, 3, teile)
      expect(b.breite).toBe(9)
      expect(b.hoehe).toBe(6)
      expect(b.kern.filter(Boolean).length).toBeGreaterThanOrEqual(6)
      expect(b.ufer.filter(Boolean).length).toBe(9)
      const s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: `z${i}` })
      expect(s.plaetze.filter((z) => z?.teil === 'trafo').length).toBeGreaterThanOrEqual(2)
      expect(s.brett.turbinen.length).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('Uran', () => {
  it('hebt Uran direkt daneben um 1, jedes Uran zählt einzeln', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('uran', 1)
    s.plaetze[14] = st('uran', 1)
    const n = rundenEnde(s)
    // 7 grenzt an 8 und 14, 8 an 7 und 14, 14 an 7 und 8.
    expect(n.plaetze[7]!.wert).toBe(3)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[14]!.wert).toBe(3)
  })

  it('springt im Kern über Lücken, außerhalb nicht', () => {
    const kern = leer({ kern: [6, 7, 8, 9] })
    kern.plaetze[6] = st('uran', 1)
    kern.plaetze[9] = st('uran', 1)
    expect(uranWirkt(kern.brett, kern.plaetze, 6)).toEqual([9])
    const aussen = leer()
    aussen.plaetze[6] = st('uran', 1)
    aussen.plaetze[9] = st('uran', 1)
    expect(uranWirkt(aussen.brett, aussen.plaetze, 6)).toEqual([])
  })

  it('Absorption auf der Linie unterbricht den Sprung, Absorption daneben verhindert das Heben', () => {
    const s = leer({ kern: [6, 7, 8, 9] })
    s.plaetze[6] = st('uran', 3)
    s.plaetze[9] = st('uran', 3)
    s.plaetze[8] = st('absorption')
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([])
    const n = rundenEnde(s)
    // Beide nicht gehoben: fallen auf 1 und werfen je ein Spaltprodukt ab.
    expect(n.plaetze[6]!.wert).toBe(1)
    expect(n.plaetze[9]!.wert).toBe(1)
    expect(n.stats.spaltprodukte).toBe(2)
  })

  it('ein Balken unterbricht die Kernlinie', () => {
    const s = leer({ kern: [6, 7, 8, 9], balken: { [kante(7, 8)]: 'dicht' } })
    s.plaetze[6] = st('uran', 1)
    s.plaetze[9] = st('uran', 1)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([])
  })

  it('bei 6 fällt ein Spaltprodukt, über 6 fällt der Rest als Wärme', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[8] = st('uran', 1)
    s.plaetze[14] = st('uran', 1)
    const a = rundenEndeA(s, true).state
    expect(a.plaetze[7]!.wert).toBe(6)
    expect(a.offen.map((o) => o.art).sort()).toEqual(['spaltprodukt', 'waerme'])
  })

  it('allein fällt Uran auf 1, ab 2 mit Spaltprodukt', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 3)
    const n = rundenEnde(s)
    expect(n.plaetze[7]!.wert).toBe(1)
    expect(n.stats.spaltprodukte).toBe(1)
    expect(n.plaetze.filter((z) => z?.teil === 'schwarz' && z.verseucht)).toHaveLength(1)
  })

  it('Kernschmelze, wenn ein Spaltprodukt keinen freien Platz findet', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    for (const q of nachbarn(s.brett, 7)) s.plaetze[q] = st('schwarz')
    s.plaetze[6] = st('uran', 1)
    const n = rundenEnde(s)
    expect(n.phase).toBe('ende')
    expect(n.ende?.art).toBe('schmelze')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital - Math.ceil(DEFAULT_BALANCE.startkapital / 2))
  })

  it('Uran lässt sich nur bei 1 bewegen, Spaltprodukte nicht neben heißem Uran', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 2)
    s.plaetze[8] = st('schwarz', 0, true)
    expect(quelleGrund(s, 7)).toMatch(/1 zeigt/)
    expect(quelleGrund(s, 8)).toMatch(/Spaltprodukt/)
    s.plaetze[7]!.wert = 1
    expect(quelleGrund(s, 7)).toBeNull()
    expect(quelleGrund(s, 8)).toBeNull()
  })
})

describe('Wasser', () => {
  it('Wasser am Uran geht um 1 auf das höchste Uran zu, auch durch einen Wärmebalken', () => {
    const s = leer({ balken: { [kante(7, 13)]: 'waerme', [kante(7, 14)]: 'dicht' } })
    s.plaetze[7] = st('uran', 4)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[13] = st('wasser', 2)
    s.plaetze[14] = st('wasser', 1)
    s.plaetze[6] = st('wasser', 6)
    s.plaetze[12] = st('absorption')
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(2)
    expect(n.plaetze[13]!.wert).toBe(3)
    expect(n.plaetze[14]!.wert).toBe(1)
    // Heißer als das Uran: kühlt um 1.
    expect(n.plaetze[6]!.wert).toBe(5)
  })

  it('Wasser ohne Uran gleicht sich um 1 an Wasser an, das 2 oder mehr abweicht', () => {
    const s = leer()
    s.plaetze[0] = st('wasser', 5)
    s.plaetze[1] = st('wasser', 2)
    s.plaetze[2] = st('wasser', 1)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[0]!.wert).toBe(4)
    expect(n.plaetze[1]!.wert).toBe(3)
    expect(n.plaetze[2]!.wert).toBe(1)
  })

  it('Wärme hebt das kälteste Wasser daneben und ist dann weg', () => {
    const s = leer()
    s.plaetze[7] = st('waerme')
    s.plaetze[8] = st('wasser', 3)
    s.plaetze[6] = st('wasser', 2)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[7]).toBeNull()
    expect(n.plaetze[6]!.wert).toBe(3)
  })

  it('am Ufer kühlt Wasser um 1', () => {
    const s = leer({ ufer: true })
    s.plaetze[19] = st('wasser', 3)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[19]!.wert).toBe(2)
  })

  it('Wasser aus dem Fluss bringt erst schwarze Chips mit, schmutziges Wasser gibt beim Kochen Kesselstein', () => {
    const s = leer()
    s.fluss = { schwarz: 1, gruen: 1 }
    const r1 = ziehe(s, { von: 'fluss', nach: 8 })
    if (!r1.ok) throw new Error(r1.grund)
    expect(r1.state.plaetze[8]?.schmutzig).toBe(true)
    const r2 = ziehe(r1.state, { von: 'fluss', nach: 9 })
    if (!r2.ok) throw new Error(r2.grund)
    expect(r2.state.plaetze[9]?.verseucht).toBe(true)
    const t = r2.state
    t.plaetze[7] = st('uran', 4)
    const a = rundenEndeA(t, true).state
    expect(a.offen.some((o) => o.art === 'kesselstein' && o.von === 8)).toBe(true)
  })
})

describe('Turbine und Netz', () => {
  it('jeder Dampf hebt die Elektrizität um 1 und sinkt selbst um 1', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 2)
    s.plaetze[8] = st('elektrizitaet', 1)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[1]!.wert).toBe(2)
    expect(n.plaetze[2]!.wert).toBe(1)
  })

  it('über 6 gibt Kabelbrand', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 2)
    s.plaetze[8] = st('elektrizitaet', 6)
    const n = rundenEndeA(s, true).state
    expect(n.offen.filter((o) => o.art === 'kabelbrand')).toHaveLength(2)
  })

  it('Trafo liefert ab max(4, Netzlast), zahlt die Netzlast, die erste Lieferung bringt die Anfahrprämie', () => {
    const s = leer()
    s.plaetze[7] = st('trafo')
    s.plaetze[8] = st('elektrizitaet', 4)
    s.netzlast = 3
    const n = rundenEndeA(s, true).state
    expect(n.schichtkasse).toBe(3 + DEFAULT_BALANCE.anfahrPraemie)
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.amNetz).toEqual([7])
    // Nächste Runde zeigt der Würfel 3: Blackout.
    const m = rundenEndeA(n, true).state
    expect(m.schichtkasse).toBe(n.schichtkasse - 3)
    expect(m.stats.blackout).toBe(1)
  })

  it('kein Blackout, solange der Trafo nie geliefert hat', () => {
    const s = leer()
    s.plaetze[7] = st('trafo')
    s.plaetze[8] = st('elektrizitaet', 2)
    const n = rundenEndeA(s, true).state
    expect(n.schichtkasse).toBe(0)
    expect(n.stats.blackout).toBe(0)
  })

  it('Überspannung ab Netzlast + 3: Würfel fällt auf 1, ein Netzfehler fällt daneben', () => {
    const s = leer()
    s.plaetze[7] = st('trafo')
    s.plaetze[8] = st('elektrizitaet', 6)
    s.netzlast = 3
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(1)
    expect(n.offen.some((o) => o.art === 'netzfehler')).toBe(true)
    expect(n.stats.ueberspannung).toBe(1)
  })

  it('Netzlast geht um 1 auf den Durchschnitt der Verbraucher zu', () => {
    const s = leer()
    s.netzlast = 1
    for (let i = 0; i < 10; i++) {
      const vor = s.netzlast
      const n = rundenEndeB(s, true).state
      const ziel = Math.round(n.verbraucher.reduce((a, x) => a + x, 0) / n.verbraucher.length)
      expect(n.netzlast).toBe(vor + Math.sign(ziel - vor))
      s.rng = n.rng
      s.netzlast = n.netzlast
    }
  })
})

describe('Verseuchung', () => {
  it('breitet sich je Runde um einen Platz aus, nicht auf Uran und Absorber, nicht durch Balken', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht' } })
    s.plaetze[7] = st('schwarz', 0, true)
    s.plaetze[6] = st('wasser', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[1] = st('absorption')
    s.plaetze[0] = st('wasser', 1)
    const n = rundenEndeB(s, true).state
    expect(n.plaetze[6]!.verseucht).toBe(true)
    expect(n.plaetze[8]!.verseucht).toBe(false)
    expect(n.plaetze[1]!.verseucht).toBe(false)
    expect(n.plaetze[0]!.verseucht).toBe(false)
    const m = rundenEndeB(n, true).state
    expect(m.plaetze[0]!.verseucht).toBe(true)
  })

  it('Uran verseucht seine Nachbarn, der Kernrand lässt nichts hinaus', () => {
    const s = leer({ kern: [7, 8] })
    s.plaetze[7] = st('uran', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[9] = st('wasser', 1)
    s.plaetze[6] = st('wasser', 1)
    const n = rundenEndeB(rundenEndeB(s, true).state, true).state
    expect(n.plaetze[8]!.verseucht).toBe(true)
    expect(n.plaetze[9]!.verseucht).toBe(false)
    expect(n.plaetze[6]!.verseucht).toBe(false)
  })

  it('ein verseuchter Trafo verseucht, was um ihn herum liegt', () => {
    const s = leer()
    s.plaetze[7] = st('trafo', 0, true)
    s.plaetze[8] = st('elektrizitaet', 2)
    const n = rundenEndeB(s, true).state
    expect(n.plaetze[8]!.verseucht).toBe(true)
  })

  it('verseuchte Elektrizität kommt nicht zurück in den Vorrat, Spaltprodukte nur ins Endlager', () => {
    const s = leer()
    s.plaetze[7] = st('elektrizitaet', 1, true)
    s.plaetze[8] = st('schwarz', 0, true)
    expect(zielGrund(s, 7, 'vorrat')).toMatch(/verseucht/)
    expect(zielGrund(s, 8, 'fluss')).toMatch(/Endlager/)
    expect(zielGrund(s, 8, 'endlager')).toBeNull()
  })
})

describe('Natur', () => {
  it('Risiko: bis 4 Scheiben keins, bei 5 eins zu 32, bei 10 fast zwei Drittel', () => {
    expect(naturRisiko(0)).toBe(0)
    expect(naturRisiko(4)).toBe(0)
    expect(naturRisiko(5)).toBeCloseTo(1 / 32)
    expect(naturRisiko(6)).toBeCloseTo(7 / 64)
    expect(naturRisiko(10)).toBeCloseTo(638 / 1024)
  })

  it('mit 4 grünen Scheiben wird nicht geworfen', () => {
    const s = leer()
    s.fluss = { schwarz: 0, gruen: 4 }
    const n = rundenEndeB(s, false)
    expect(n.verseucht).toBe(false)
    expect(n.steps.some((x) => x.titel === 'Natur')).toBe(false)
  })

  it('viele Scheiben: der Wurf steht in der Animation, mehr als 4 Kopf verliert wie eine Kernschmelze', () => {
    const s = leer()
    s.fluss = { schwarz: 0, gruen: 30 }
    s.schichtkasse = 6
    const b = rundenEndeB(s, false)
    const wurf = b.steps.find((x) => x.titel === 'Natur')
    expect(wurf?.zeilen[0].text).toMatch(/30 grüne Scheiben/)
    expect(b.verseucht).toBe(true)
    const n = rundenEnde(s)
    expect(n.phase).toBe('ende')
    expect(n.ende?.art).toBe('verseucht')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital - Math.ceil(DEFAULT_BALANCE.startkapital / 2))
  })

  it('ohne Wurf (Vorschau, Bots) endet nichts durch die Natur', () => {
    const s = leer()
    s.fluss = { schwarz: 0, gruen: 30 }
    expect(rundeBeenden(s, true, true, false).state.phase).toBe('spiel')
  })
})

describe('Ablauf', () => {
  it('Legen: mehrere freie Plätze führen in die Phase „platzieren“, der Spieler wählt', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 3)
    const a = rundeBeenden(s, true)
    expect(a.state.phase).toBe('platzieren')
    const r = platziere(a.state, 13, true)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.plaetze[13]?.teil).toBe('schwarz')
    expect(r.state.phase).toBe('spiel')
    expect(r.state.runde).toBe(2)
    expect(platziere(a.state, 0, true).ok).toBe(false)
  })

  it('Übergabe nur vor dem ersten Handgriff und nach einer Runde; allein fährt Wassili eine Runde', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'x' })
    expect(darfUebergeben(s).ok).toBe(false)
    const n = rundenEnde(s)
    expect(darfUebergeben(n).ok).toBe(true)
    const r = uebergeben(n, true)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.schicht).toBe(2)
    expect(r.state.runde).toBe(3)
    expect(r.state.wassili).toBe(false)
  })

  it('Handgriffe werden ab der vierten Runde einer Schicht weniger, nie unter 5', () => {
    let s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'h' })
    const griffe: number[] = []
    for (let i = 0; i < 6 && s.phase === 'spiel'; i++) {
      griffe.push(s.handgriffe)
      s = rundenEnde(s)
    }
    expect(griffe.slice(0, 3)).toEqual([6, 6, 6])
    expect(Math.min(...griffe)).toBe(5)
  })

  it('der Brennstoff beendet die Partie mit Abrechnung', () => {
    const s = leer()
    s.balance = { ...s.balance, brennstoff: 1 }
    s.plaetze[7] = st('uran', 3)
    s.schichtkasse = 7
    s.rundenInSchicht = 2
    const n = rundenEnde(s)
    expect(n.phase).toBe('ende')
    expect(n.ende?.art).toBe('abgebrannt')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital + 7)
  })

  it('stilllegen rechnet ab', () => {
    const s = leer()
    s.schichtkasse = 5
    s.rundenInSchicht = 1
    const n = stilllegen(s)
    expect(n.ende?.art).toBe('freiwillig')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital + 5)
  })

  it('Lehranlage: Startaufstellung passt zu Wassilis Plätzen', () => {
    const s = neuePartie({ szenario: 'lehre', spieler: ['A'], seed: 'l' })
    for (const p of LEHR.wasser) expect(s.plaetze[p]?.teil).toBe('wasser')
    expect(s.plaetze[LEHR.elektrizitaet]?.teil).toBe('elektrizitaet')
    for (const p of [...LEHR.uran, LEHR.luecke]) {
      expect(s.plaetze[p]).toBeNull()
      expect(s.brett.kern[p]).toBe(true)
    }
    expect(zielGrund(s, 'lager', LEHR.uran[0])).toBeNull()
  })

  it('Spielstände: gültige Partie wird geladen, alte Fassungen nicht', () => {
    const s = neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'speicher' })
    expect(alsPartie(JSON.parse(JSON.stringify(s)))).not.toBeNull()
    expect(alsPartie({ ...s, version: 5 })).toBeNull()
    expect(alsPartie({ version: s.version })).toBeNull()
  })

  it('Bots spielen ganze Partien ohne Fehler und mit Ende', () => {
    for (const art of ['vorsichtig', 'gierig'] as const) {
      const e = spielePartie({ seed: `t-${art}`, szenario: 'zufall', arten: [art] })
      expect(e.abgebrochen).toBe(false)
      expect(e.runden).toBeGreaterThan(3)
    }
    const l = spielePartie({ seed: 'lehr', szenario: 'lehre', arten: ['vorsichtig'] })
    expect(l.abgebrochen).toBe(false)
  }, 60_000)
})
