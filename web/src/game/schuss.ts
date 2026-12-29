import type { Richtung } from './ausbreitung.ts'
import { balkenZwischen, offeneNachbarn } from './brett.ts'
import type { GameState } from './types.ts'

export interface Schuss {
  von: number
  nach: number
  text: string
  getroffen: boolean
  gesenkt: boolean
  gehoben: boolean
}

const SCHRITT: Record<Richtung, [number, number]> = {
  NS: [1, 0],
  SN: [-1, 0],
  WO: [0, 1],
  OW: [0, -1],
}

const WORT: Record<Richtung, string> = {
  NS: 'Süden',
  SN: 'Norden',
  WO: 'Osten',
  OW: 'Westen',
}

/** Quellen in der gewählten Richtung. Zweite Leserichtung: West nach Ost, Nord nach Süd. */
export function quellenInRichtung(s: GameState, richtung: Richtung, teil: 'netz' | 'wasser'): number[] {
  const { breite, hoehe } = s.brett
  const zelle = (r: number, c: number) => r * breite + c
  const passt = (p: number) => s.plaetze[p]?.teil === teil
  const out: number[] = []
  if (richtung === 'NS' || richtung === 'SN') {
    const reihen = richtung === 'NS' ? [...Array(hoehe).keys()] : [...Array(hoehe).keys()].map((i) => hoehe - 1 - i)
    for (const r of reihen) for (let c = 0; c < breite; c++) if (passt(zelle(r, c))) out.push(zelle(r, c))
    return out
  }
  const spalten = richtung === 'WO' ? [...Array(breite).keys()] : [...Array(breite).keys()].map((i) => breite - 1 - i)
  for (const c of spalten) for (let r = 0; r < hoehe; r++) if (passt(zelle(r, c))) out.push(zelle(r, c))
  return out
}

function feldInRichtung(s: GameState, p: number, richtung: Richtung): number | null {
  const [dr, dc] = SCHRITT[richtung]
  const r = Math.floor(p / s.brett.breite) + dr
  const c = (p % s.brett.breite) + dc
  if (r < 0 || c < 0 || r >= s.brett.hoehe || c >= s.brett.breite) return null
  const q = r * s.brett.breite + c
  if (balkenZwischen(s.brett, p, q) === 'dicht') return null
  return q
}

export function beruehrtTurbine(s: GameState, p: number): boolean {
  return s.brett.turbinen.some((t) => p === t || offeneNachbarn(s.brett, t).includes(p))
}

/** Verbraucher schießt ein Feld in Würfelrichtung. Ein Frequenzwürfel dort sinkt um 1, nicht unter das Minimum. */
export function schiesseVerbraucher(s: GameState, von: number, richtung: Richtung): Schuss | null {
  const kunde = s.plaetze[von]
  if (!kunde || kunde.teil !== 'netz') return null
  const nach = feldInRichtung(s, von, richtung)
  if (nach === null) return null
  const ziel = s.plaetze[nach]
  if (!ziel || ziel.teil !== 'elektrizitaet') {
    return {
      von,
      nach,
      getroffen: false,
      gesenkt: false,
      gehoben: false,
      text: `Verbraucher ${kunde.wert} schießt nach ${WORT[richtung]}. Kein Frequenzwürfel getroffen.`,
    }
  }
  const vorher = ziel.wert
  if (vorher <= s.balance.minWert) {
    return {
      von,
      nach,
      getroffen: true,
      gesenkt: false,
      gehoben: false,
      text: `Verbraucher ${kunde.wert} schießt nach ${WORT[richtung]} auf Frequenz ${vorher}.\nFrequenz bleibt ${vorher}.`,
    }
  }
  ziel.wert = vorher - 1
  return {
    von,
    nach,
    getroffen: true,
    gesenkt: true,
    gehoben: false,
    text: `Verbraucher ${kunde.wert} schießt nach ${WORT[richtung]} auf Frequenz ${vorher}.\nFrequenz sinkt auf ${ziel.wert}.`,
  }
}

/** Wasser an der Turbine schießt ein Feld in Würfelrichtung. Beide Würfel müssen die Turbine berühren. */
export function schiesseTurbine(s: GameState, von: number, richtung: Richtung, gegeben: Set<number>): Schuss | null {
  if (!s.balance.turbineWirkung) return null
  const wasser = s.plaetze[von]
  if (!wasser || wasser.teil !== 'wasser' || wasser.wert < 2 || gegeben.has(von) || !beruehrtTurbine(s, von)) return null
  const nach = feldInRichtung(s, von, richtung)
  if (nach === null) return null
  const ziel = s.plaetze[nach]
  if (!ziel || ziel.teil !== 'elektrizitaet' || !beruehrtTurbine(s, nach)) {
    return {
      von,
      nach,
      getroffen: false,
      gesenkt: false,
      gehoben: false,
      text: `Wasser ${wasser.wert} schießt an der Turbine nach ${WORT[richtung]}. Kein Frequenzwürfel getroffen.`,
    }
  }
  if (ziel.wert >= s.balance.maxWert) {
    return {
      von,
      nach,
      getroffen: true,
      gesenkt: false,
      gehoben: false,
      text: `Wasser ${wasser.wert} schießt an der Turbine nach ${WORT[richtung]} auf Frequenz ${ziel.wert}.\nFrequenz bleibt ${ziel.wert}.`,
    }
  }
  const vorherWasser = wasser.wert
  const vorherFreq = ziel.wert
  wasser.wert -= s.balance.turbinenLeistung
  ziel.wert += s.balance.turbinenLeistung
  if (wasser.verseucht) ziel.verseucht = true
  gegeben.add(von)
  return {
    von,
    nach,
    getroffen: true,
    gesenkt: false,
    gehoben: true,
    text: `Wasser ${vorherWasser} schießt an der Turbine nach ${WORT[richtung]} auf Frequenz ${vorherFreq}.\nWasser ${wasser.wert}, Frequenz ${ziel.wert}.`,
  }
}
