import { describe, expect, it } from 'vitest'
import { baueBrett, DURCHGAENGE, kante, LEHR_TEILE, nachbarn, netzOrte, offeneNachbarn, pruefeBrett, pruefeSeite, SONDERTEILE, TEILE, uranWirkt, warmeNachbarn, ZWEITE_TEILE, zonen, zufallsTeile } from './brett.ts'
import { botAufbau } from './bots.ts'
import { DEFAULT_BALANCE } from './config.ts'
import { aufbauFertig, darfUebergeben, LEHR, neuePartie, platziere, rundeBeenden, stilllegen, uebergeben } from './partie.ts'
import { spielePartie } from './report.ts'
import { naturRisiko, rundenEndeA, rundenEndeB } from './runde.ts'
import { alsPartie } from './storage.ts'
import type { Balken, GameState, Stueck, Teil } from './types.ts'
import { nextInt } from './rng.ts'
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
    loecher: [],
    turbinen: opt.turbinen ?? [],
    teile: [],
    endlager: Array(n).fill(false),
    lagerhof: Array(n).fill(false),
  }
  s.phase = 'spiel'
  s.kiste = { uran: 0, stab: 0 }
  s.plaetze = Array(n).fill(null)
  s.stats.zerstoert = 0
  s.log = []
  s.ende = null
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

  it('Wände: dicht trennt alles, ein Wärmetauscher lässt nur Wärme von Wasser zu Wasser durch', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht', [kante(7, 13)]: 'tauscher' } })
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
  })

  it('zwölf Brettteile mit je zwei Seiten, drei Sonderteile, die Lehranlage hat sechs', () => {
    expect(TEILE).toHaveLength(12)
    for (const t of TEILE) expect(t.seiten.length).toBe(2)
    expect(SONDERTEILE).toEqual(['N', 'E', 'L'])
    expect(LEHR_TEILE).toHaveLength(6)
    expect(ZWEITE_TEILE).toHaveLength(9)
  })

  it('jede Seite eines normalen Teils lässt die vier Durchgänge frei und hängt innen zusammen', () => {
    for (const t of TEILE.filter((x) => !SONDERTEILE.includes(x.id))) for (const seite of t.seiten) expect(pruefeSeite(seite), `${t.id} ${seite.name}`).toEqual([])
    expect(pruefeSeite({ name: 'X', text: '', dicht: [DURCHGAENGE.O] })).toContain(`Wand auf dem Durchgang ${DURCHGAENGE.O}`)
    expect(pruefeSeite({ name: 'X', text: '', dicht: ['0-1', '0-3'] })).toContain('Plätze hängen innen nicht zusammen')
  })

  it('pruefeBrett findet einen eingemauerten Platz', () => {
    const ring: Record<string, Balken> = {}
    for (const q of nachbarn({ breite: 6, hoehe: 4 }, 8)) ring[kante(8, q)] = 'dicht'
    const s = leer({ balken: ring, ufer: true })
    expect(pruefeBrett(s.brett, new Set())).toEqual(['Plätze abseits: 8'])
    expect(pruefeBrett(s.brett, new Set([8]))).toEqual(['Das Netz ist eingemauert'])
    expect(pruefeBrett(leer({ ufer: true }).brett, new Set([8]))).toEqual([])
    expect(pruefeBrett(leer().brett, new Set())).toContain('Kein freier Uferplatz')
  })

  it('alle drei Anlagen sind spielbar: Kern, Netz, Endlager und Lagerhof an ihrem Ort', () => {
    for (let i = 0; i < 30; i++) {
      const teile = zufallsTeile({ rng: 1000 + i })
      const b = baueBrett(3, 4, teile)
      expect(b.breite).toBe(9)
      expect(b.hoehe).toBe(8)
      expect(b.ufer.filter(Boolean).length).toBe(9)
      expect(pruefeBrett(b, new Set(netzOrte(teile, b.breite)))).toEqual([])
    }
    for (const szenario of ['lehre', 'zweite', 'zufall'] as const) {
      const s = neuePartie({ szenario, spieler: ['A'], seed: `z-${szenario}` })
      expect(s.plaetze.filter((z) => z?.teil === 'netz').length).toBeGreaterThan(0)
      expect(s.plaetze.filter((z) => z?.teil === 'netz').length + s.stats.zerstoert).toBe(4)
      expect(s.plaetze.filter((z) => z?.teil === 'elektrizitaet')).toHaveLength(3)
      expect(s.brett.turbinen.length).toBeGreaterThanOrEqual(1)
      expect(s.brett.kern.filter(Boolean).length).toBeGreaterThanOrEqual(6)
      expect(s.brett.endlager.filter(Boolean)).toHaveLength(6)
      expect(s.brett.lagerhof.filter(Boolean)).toHaveLength(szenario === 'lehre' ? 0 : 4)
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

  it('wirkt nicht über eine Lücke, auch im Kern nicht', () => {
    const s = leer({ kern: [6, 7, 8, 9] })
    s.plaetze[6] = st('uran', 1)
    s.plaetze[8] = st('uran', 1)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([])
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[6]!.wert).toBe(1)
    expect(n.plaetze[8]!.wert).toBe(1)
  })

  it('ein Stab dazwischen verbindet Uran, das weniger zeigt als er, sonst ist er eine Wand', () => {
    const s = leer()
    s.plaetze[6] = st('uran', 3)
    s.plaetze[8] = st('uran', 3)
    s.plaetze[7] = st('stab', 3)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([])
    const n = rundenEnde(s)
    // Beide nicht gehoben: fallen auf 1 und verbrauchen je einmal Brennstoff.
    expect(n.plaetze[6]!.wert).toBe(1)
    expect(n.plaetze[8]!.wert).toBe(1)
    expect(n.stats.abbrand).toBe(2)
    // Auf 4 lässt der Stab Uran mit 3 durch: Beide steigen auf 4.
    s.plaetze[7] = st('stab', 4)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([8])
    const m = rundenEndeA(s, true).state
    expect(m.plaetze[6]!.wert).toBe(4)
    expect(m.plaetze[8]!.wert).toBe(4)
  })

  it('der Stab hält Uran direkt nebeneinander nicht auf, auch auf 1 nicht', () => {
    const s = leer()
    s.plaetze[7] = st('stab', 1)
    s.plaetze[6] = st('uran', 4)
    s.plaetze[13] = st('uran', 4)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([13])
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[6]!.wert).toBe(5)
    expect(n.plaetze[13]!.wert).toBe(5)
  })

  it('der Stab verbindet alles Uran, das ihn berührt, auch um die Ecke, aber keinen zweiten Platz weiter', () => {
    const s = leer()
    s.plaetze[7] = st('stab', 4)
    s.plaetze[6] = st('uran', 1)
    s.plaetze[2] = st('uran', 1)
    s.plaetze[9] = st('uran', 1)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([2])
    expect(uranWirkt(s.brett, s.plaetze, 9)).toEqual([])
  })

  it('ein Balken zwischen Stab und Uran unterbricht die Verbindung', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht' } })
    s.plaetze[6] = st('uran', 1)
    s.plaetze[7] = st('stab', 4)
    s.plaetze[8] = st('uran', 1)
    expect(uranWirkt(s.brett, s.plaetze, 6)).toEqual([])
  })

  it('Uran heizt nicht durch einen Wärmetauscher und wird durch ihn nicht gehoben', () => {
    const s = leer({ balken: { [kante(7, 13)]: 'tauscher', [kante(7, 8)]: 'tauscher' } })
    s.plaetze[7] = st('uran', 4)
    s.plaetze[8] = st('uran', 1)
    s.plaetze[13] = st('wasser', 1)
    s.plaetze[6] = st('wasser', 1)
    expect(uranWirkt(s.brett, s.plaetze, 7)).toEqual([])
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[6]!.wert).toBe(2)
    expect(n.plaetze[13]!.wert).toBe(1)
  })

  it('über 6 geht die Wärme ins kälteste Wasser daneben, auf 6 wird Brennstoff verbraucht', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 5)
    s.plaetze[8] = st('uran', 1)
    s.plaetze[14] = st('uran', 1)
    s.plaetze[6] = st('wasser', 1)
    s.plaetze[1] = st('wasser', 6)
    const a = rundenEndeA(s, true).state
    expect(a.plaetze[7]!.wert).toBe(6)
    // Erst gleicht sich das Wasser an das Uran an (1 auf 2, 6 auf 5), dann geht die Wärme ins kältere.
    expect(a.plaetze[6]!.wert).toBe(3)
    expect(a.plaetze[1]!.wert).toBe(5)
    expect(a.offen).toEqual([])
    expect(a.schaden).toBe(0)
    expect(a.stats.abbrand).toBe(1)
  })

  it('nimmt kein Wasser die Wärme auf, gibt es Schadensmarker, beim fünften schmilzt der Kern', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('uran', 6)
    s.plaetze[14] = st('uran', 6)
    const a = rundenEndeA(s, true)
    // Jedes will auf 8: je 2 Schadensmarker.
    expect(a.state.schaden).toBe(6)
    expect(a.geschmolzen).not.toBeNull()
    const n = rundenEnde(s)
    expect(n.phase).toBe('ende')
    expect(n.ende?.art).toBe('schmelze')
    expect(n.players[0].rubel).toBe(DEFAULT_BALANCE.startkapital - Math.ceil(DEFAULT_BALANCE.startkapital / 2))
  })

  it('Schadensmarker bleiben liegen, unter der Grenze geht es weiter', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 6)
    s.plaetze[8] = st('uran', 6)
    const n = rundenEnde(s)
    expect(n.phase).toBe('spiel')
    expect(n.schaden).toBe(2)
    expect(rundenEnde(n).schaden).toBe(4)
  })

  it('allein fällt Uran auf 1 und verbraucht ab 2 Brennstoff, es fällt nichts daneben', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 3)
    s.plaetze[9] = st('uran', 1)
    const n = rundenEnde(s)
    expect(n.plaetze[7]!.wert).toBe(1)
    expect(n.stats.abbrand).toBe(1)
    expect(n.plaetze.filter((z) => z?.teil === 'schwarz')).toHaveLength(0)
  })

  it('Uran lässt sich nur bei 1 bewegen', () => {
    const s = leer()
    s.plaetze[7] = st('uran', 2)
    expect(quelleGrund(s, 7)).toMatch(/1 zeigt/)
    s.plaetze[7]!.wert = 1
    expect(quelleGrund(s, 7)).toBeNull()
  })
})

describe('Wasser', () => {
  it('Wasser am Uran geht um 1 auf das höchste Uran zu, nicht durch eine dichte Wand', () => {
    const s = leer({ balken: { [kante(7, 14)]: 'dicht' } })
    s.plaetze[7] = st('uran', 4)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[14] = st('wasser', 1)
    s.plaetze[6] = st('wasser', 6)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(2)
    expect(n.plaetze[14]!.wert).toBe(1)
    // Heißer als das Uran: kühlt um 1.
    expect(n.plaetze[6]!.wert).toBe(5)
  })

  it('Wasser gleicht sich durch einen Wärmetauscher an, nicht durch eine dichte Wand', () => {
    const s = leer({ balken: { [kante(0, 1)]: 'tauscher', [kante(3, 4)]: 'dicht' } })
    s.plaetze[0] = st('wasser', 5)
    s.plaetze[1] = st('wasser', 2)
    s.plaetze[3] = st('wasser', 5)
    s.plaetze[4] = st('wasser', 2)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[0]!.wert).toBe(4)
    expect(n.plaetze[1]!.wert).toBe(3)
    expect(n.plaetze[3]!.wert).toBe(5)
    expect(n.plaetze[4]!.wert).toBe(2)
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

  it('am Ufer kühlt Wasser um 1', () => {
    const s = leer({ ufer: true })
    s.plaetze[19] = st('wasser', 3)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[19]!.wert).toBe(2)
  })

  it('Wasser aus dem Fluss bringt erst schwarze Chips mit, schmutziges Wasser gibt beim Kochen Kesselstein', () => {
    const s = leer({ ufer: true })
    s.fluss = { schwarz: 1, gruen: 1 }
    const r1 = ziehe(s, { von: 'fluss', nach: 20 })
    if (!r1.ok) throw new Error(r1.grund)
    expect(r1.state.plaetze[20]?.schmutzig).toBe(true)
    const r2 = ziehe(r1.state, { von: 'fluss', nach: 22 })
    if (!r2.ok) throw new Error(r2.grund)
    expect(r2.state.plaetze[22]?.verseucht).toBe(true)
    const t = r2.state
    t.plaetze[14] = st('uran', 4)
    const a = rundenEndeA(t, true).state
    expect(a.offen.some((o) => o.art === 'kesselstein' && o.von === 20)).toBe(true)
  })

  it('aus dem Fluss nur ans Ufer, in den Fluss nur vom Ufer, verseuchte Chips nie', () => {
    const s = leer({ ufer: true })
    expect(zielGrund(s, 'fluss', 8)).toMatch(/Ufer/)
    expect(zielGrund(s, 'fluss', 19)).toBeNull()
    s.plaetze[8] = st('wasser', 3)
    s.plaetze[19] = st('wasser', 3)
    s.plaetze[20] = st('schwarz', 0, true)
    s.plaetze[21] = st('schwarz')
    expect(zielGrund(s, 8, 'fluss')).toMatch(/Ufer/)
    expect(zielGrund(s, 19, 'fluss')).toBeNull()
    expect(zielGrund(s, 20, 'fluss')).toMatch(/verseucht/)
    expect(zielGrund(s, 21, 'fluss')).toBeNull()
  })
})

describe('Turbine und Netz', () => {
  it('jeder Dampf hebt die Frequenz um 1 und sinkt selbst um 1', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 2)
    s.plaetze[8] = { teil: 'elektrizitaet', wert: 1, verseucht: false, werk: true }
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(3)
    expect(n.plaetze[1]!.wert).toBe(2)
    expect(n.plaetze[2]!.wert).toBe(1)
    expect(n.offen).toEqual([])
  })

  it('über 6 steigt die Frequenz nicht, und es gibt keinen Kabelbrand', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[2] = st('wasser', 2)
    s.plaetze[8] = st('elektrizitaet', 6)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[8]!.wert).toBe(6)
    expect(n.offen).toEqual([])
  })

  it('Dampf hebt einen Frequenzwürfel, der die Turbine nur berührt, und nicht einen weiter weg', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[7] = st('elektrizitaet', 2)
    s.plaetze[20] = st('elektrizitaet', 1)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[7]!.wert).toBe(3)
    expect(n.plaetze[20]!.wert).toBe(1)
  })

  it('Verbraucher würfeln, zahlen die Summe und ziehen berührte Frequenz um 1', () => {
    const s = leer()
    s.rng = 7
    s.plaetze[7] = st('netz', 3)
    s.plaetze[8] = st('elektrizitaet', 3)
    const wurf = 1 + nextInt({ rng: s.rng }, 6)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[7]!.wert).toBe(wurf)
    expect(n.schichtkasse).toBe(wurf)
    expect(n.stats.strom).toBe(wurf)
    expect(n.plaetze[8]!.wert).toBe(wurf > 3 ? 4 : wurf < 3 ? 2 : 3)
    expect(n.plaetze[7]).not.toBeNull()
  })

  it('Frequenz 1 neben einem Verbraucher mit 3 zerstört ihn sofort', () => {
    const s = leer()
    s.plaetze[8] = st('elektrizitaet', 1)
    s.vorrat.verbraucher = 1
    const r = ziehe(s, { von: 'vorrat-verbraucher', nach: 7 })
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.plaetze[7]).toBeNull()
    expect(r.state.stats.zerstoert).toBe(1)
    expect(r.state.schichtkasse).toBe(0)
  })

  it('Rundenende zeigt Würfeln und Ziehen getrennt, die Turbine vor der Zerstörung', () => {
    const s = leer()
    s.rng = 7
    s.plaetze[7] = st('netz', 3)
    s.plaetze[8] = st('elektrizitaet', 4)
    const wurf = 1 + nextInt({ rng: s.rng }, 6)
    const a = rundeBeenden(s, false, true)
    const wuerfeln = a.steps.find((x) => x.titel === 'Würfeln')
    const ziehen = a.steps.find((x) => x.titel === 'Ziehen')
    expect(wuerfeln?.nachher.plaetze[7]?.wert).toBe(wurf)
    expect(wuerfeln?.nachher.plaetze[8]?.wert).toBe(4)
    if (wurf !== 4) {
      expect(ziehen?.nachher.plaetze[8]?.wert).toBe(wurf > 4 ? 5 : 3)
      expect(a.steps.findIndex((x) => x.titel === 'Würfeln')).toBeLessThan(a.steps.findIndex((x) => x.titel === 'Ziehen'))
    }

    const t = leer({ turbinen: [[1, 2, 8]] })
    t.plaetze[1] = st('wasser', 3)
    t.plaetze[7] = st('elektrizitaet', 5)
    t.plaetze[8] = st('netz', 3)
    const b = rundeBeenden(t, false, true)
    const turbine = b.steps.find((x) => x.titel === 'Turbinen')
    const tot = b.steps.find((x) => x.titel === 'Zerstörung')
    expect(turbine?.nachher.plaetze[7]?.wert).toBe(6)
    expect(turbine?.nachher.plaetze[8]?.teil).toBe('netz')
    expect(tot?.nachher.plaetze[8]).toBeNull()
    expect(b.steps.findIndex((x) => x.titel === 'Turbinen')).toBeLessThan(b.steps.findIndex((x) => x.titel === 'Zerstörung'))
    expect(b.steps.some((x) => x.titel === 'Würfeln')).toBe(false)
  })

  it('steigt die Frequenz auf 6, ist der Verbraucher weg, bevor er würfelt', () => {
    const s = leer({ turbinen: [[1, 2, 8]] })
    s.plaetze[1] = st('wasser', 3)
    s.plaetze[7] = st('elektrizitaet', 5)
    s.plaetze[8] = st('netz', 3)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[7]!.wert).toBe(6)
    expect(n.plaetze[8]).toBeNull()
    expect(n.stats.zerstoert).toBe(1)
    expect(n.schichtkasse).toBe(0)
    expect(n.stats.lieferungen).toBe(0)
  })

  it('benachbarte Frequenz gleicht sich um 1 an, wenn sie um 2 abweicht', () => {
    const s = leer()
    s.plaetze[7] = st('elektrizitaet', 1)
    s.plaetze[8] = st('elektrizitaet', 4)
    const n = rundenEndeA(s, true).state
    expect(n.plaetze[7]!.wert).toBe(2)
    expect(n.plaetze[8]!.wert).toBe(3)
  })
})

describe('Verseuchung', () => {
  it('breitet sich je Runde um einen Platz aus, nicht auf Uran und Stäbe, nicht durch Wände', () => {
    const s = leer({ balken: { [kante(7, 8)]: 'dicht' } })
    s.plaetze[7] = st('schwarz', 0, true)
    s.plaetze[6] = st('wasser', 1)
    s.plaetze[8] = st('wasser', 1)
    s.plaetze[1] = st('stab', 2)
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

  it('Verbraucher werden nie verseucht', () => {
    const s = leer()
    s.plaetze[7] = st('schwarz', 0, true)
    s.plaetze[8] = st('netz', 2)
    const n = rundenEndeB(s, true).state
    expect(n.plaetze[8]!.verseucht).toBe(false)
  })

  it('Frequenz kommt auf jeden freien Platz, auf die Lücke erst bei 3, verseucht nicht zurück', () => {
    const s = leer()
    s.vorrat = { netz: 1, werk: 1, verbraucher: 1 }
    s.plaetze[7] = { teil: 'elektrizitaet', wert: 1, verseucht: false, werk: true }
    s.plaetze[9] = st('elektrizitaet', 3)
    expect(zielGrund(s, 'vorrat', 8)).toMatch(/Lücke/)
    expect(zielGrund(s, 'vorrat', 20)).toBeNull()
    s.plaetze[7]!.wert = 2
    expect(zielGrund(s, 'vorrat', 8)).toMatch(/Lücke/)
    s.plaetze[7]!.wert = 3
    expect(zielGrund(s, 'vorrat', 8)).toBeNull()
    s.plaetze[7]!.wert = 4
    expect(zielGrund(s, 'vorrat', 8)).toBeNull()
    s.plaetze[0] = st('elektrizitaet', 3, true)
    expect(zielGrund(s, 0, 'vorrat')).toMatch(/verseucht/)
    expect(zielGrund(s, 'vorrat-verbraucher', 20)).toMatch(/berühren/)
    expect(zielGrund(s, 'vorrat-verbraucher', 6)).toBeNull()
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
    s.plaetze[7] = { teil: 'wasser', wert: 3, verseucht: false, schmutzig: true }
    s.plaetze[8] = st('uran', 1)
    const a = rundeBeenden(s, true)
    expect(a.state.phase).toBe('platzieren')
    const r = platziere(a.state, 6, true)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.plaetze[6]?.teil).toBe('schwarz')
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

  it('Aufbau: Uran und Stäbe kostenlos aus der Kiste, Stabwert frei, dann anfahren', () => {
    let s = neuePartie({ szenario: 'zweite', spieler: ['A'], seed: 'a' })
    expect(s.phase).toBe('aufbau')
    expect(s.kiste).toEqual({ uran: 3, stab: 3 })
    expect(quelleGrund(s, 'fluss')).toMatch(/Lager/)
    expect(aufbauFertig(s).ok).toBe(false)
    const frei = s.plaetze.map((z, p) => (z ? -1 : p)).filter((p) => p >= 0)
    const griffe = s.handgriffe
    for (const [i, von] of (['kiste-uran', 'kiste-uran', 'kiste-uran', 'kiste-stab', 'kiste-stab', 'kiste-stab'] as const).entries()) {
      const r = ziehe(s, { von, nach: frei[i], wert: 2 })
      if (!r.ok) throw new Error(r.grund)
      s = r.state
    }
    expect(s.handgriffe).toBe(griffe)
    expect(s.plaetze[frei[3]]).toEqual(st('stab', 2))
    const um = ziehe(s, { von: frei[0], nach: frei[10] })
    if (!um.ok) throw new Error(um.grund)
    expect(um.state.handgriffe).toBe(griffe)
    const r = aufbauFertig(s)
    if (!r.ok) throw new Error(r.grund)
    expect(r.state.phase).toBe('spiel')
    expect(quelleGrund(r.state, 'kiste-uran')).toMatch(/leer/)
    // Im Spiel kostet Verstellen einen Handgriff.
    const v = ziehe(r.state, { von: frei[3], nach: frei[3], wert: 5 })
    if (!v.ok) throw new Error(v.grund)
    expect(v.state.plaetze[frei[3]]!.wert).toBe(5)
    expect(v.state.handgriffe).toBe(griffe - 1)
  })

  it('der Bot legt das Lager sicher an: gelagertes Uran erreicht kein anderes Uran', () => {
    for (const szenario of ['zweite', 'zufall'] as const) {
      for (let i = 0; i < 10; i++) {
        const s = botAufbau(neuePartie({ szenario, spieler: ['A'], seed: `b${i}` }))
        expect(s.phase).toBe('spiel')
        expect(s.kiste).toEqual({ uran: 0, stab: 0 })
        expect(s.plaetze.filter((z) => z?.teil === 'uran')).toHaveLength(3)
        expect(s.plaetze.filter((z) => z?.teil === 'stab')).toHaveLength(3)
        s.plaetze.forEach((z, p) => {
          if (z?.teil === 'uran' && !s.brett.kern[p]) expect(uranWirkt(s.brett, s.plaetze, p), `${szenario} b${i} ${p}`).toEqual([])
        })
      }
    }
  })

  it('Handgriffe werden ab der vierten Runde einer Schicht weniger, nie unter 5', () => {
    let s = botAufbau(neuePartie({ szenario: 'zufall', spieler: ['A'], seed: 'h' }))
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
    expect(s.plaetze[LEHR.elektrizitaet]).toMatchObject({ teil: 'elektrizitaet', wert: 1, werk: true })
    expect(s.plaetze[LEHR.netzLuecke]).toBeNull()
    for (const p of LEHR.frequenzNetz) expect(s.plaetze[p]).toMatchObject({ teil: 'elektrizitaet', wert: 3 })
    expect(s.plaetze[4]).toMatchObject({ teil: 'netz', wert: 3 })
    expect(s.plaetze[5]).toMatchObject({ teil: 'netz', wert: 3 })
    expect(s.plaetze[9]).toBeNull()
    expect(s.plaetze[10]).toBeNull()
    expect(s.stats.zerstoert).toBe(2)
    expect(s.log.at(-1)?.text).toMatch(/zerstört/)
    expect(s.vorrat).toEqual({ netz: 1, werk: 0, verbraucher: 4 })
    const z = neuePartie({ szenario: 'zweite', spieler: ['A'], seed: 'z' })
    expect(z.plaetze[4]).toMatchObject({ teil: 'netz' })
    expect(z.plaetze[5]).toMatchObject({ teil: 'netz' })
    expect(z.plaetze[12]).toBeNull()
    expect(z.plaetze[13]).toBeNull()
    expect(z.stats.zerstoert).toBe(2)
    for (const p of [...LEHR.uran, LEHR.luecke]) {
      expect(s.plaetze[p]).toBeNull()
      expect(s.brett.kern[p]).toBe(true)
    }
    expect(s.phase).toBe('spiel')
    for (const p of LEHR.lagerUran) expect(s.plaetze[p]).toEqual(st('uran', 1))
    for (const p of LEHR.lagerStaebe) expect(s.plaetze[p]).toEqual(st('stab', 1))
    for (const p of LEHR.lagerUran) expect(uranWirkt(s.brett, s.plaetze, p)).toEqual([])
    expect(zielGrund(s, LEHR.lagerUran[0], LEHR.uran[0])).toBeNull()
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
    for (const szenario of ['lehre', 'zweite'] as const) {
      const l = spielePartie({ seed: 'lehr', szenario, arten: ['vorsichtig'] })
      expect(l.abgebrochen).toBe(false)
    }
  }, 90_000)
})
