import type { Richtung } from './ausbreitung.ts'
import { balkenZwischen } from './brett.ts'
import { tauscheWaerme } from './waerme.ts'
import type { GameState } from './types.ts'

export interface WaermeFlug {
  von: number
  nach: number
  text: string
  menge: number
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

/** Uran und Wasser in der gewählten Richtung. Zweite Leserichtung: West nach Ost, Nord nach Süd. */
export function waermeQuellen(s: GameState, richtung: Richtung): number[] {
  const { breite, hoehe } = s.brett
  const zelle = (r: number, c: number) => r * breite + c
  const passt = (p: number) => {
    const teil = s.plaetze[p]?.teil
    return teil === 'uran' || teil === 'wasser'
  }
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

function nachbarInRichtung(s: GameState, p: number, richtung: Richtung): number | null {
  const [dr, dc] = SCHRITT[richtung]
  const r = Math.floor(p / s.brett.breite) + dr
  const c = (p % s.brett.breite) + dc
  if (r < 0 || c < 0 || r >= s.brett.hoehe || c >= s.brett.breite) return null
  const q = r * s.brett.breite + c
  if (balkenZwischen(s.brett, p, q) === 'dicht') return null
  return q
}

function setze(s: GameState, p: number, wert: number): void {
  const z = s.plaetze[p]
  if (!z) return
  z.wert = Math.max(s.balance.minWert, Math.min(s.balance.maxWert, wert))
}

/** Ein Wärmeteilchen fliegt ein Feld in Würfelrichtung. Nur Wasser auf diesem Feld wird getroffen. */
export function sendeWaerme(s: GameState, von: number, richtung: Richtung): WaermeFlug | null {
  const quelle = s.plaetze[von]
  if (!quelle || (quelle.teil !== 'wasser' && quelle.teil !== 'uran')) return null
  const nach = nachbarInRichtung(s, von, richtung)
  if (nach === null) return null
  const ziel = s.plaetze[nach]
  if (!ziel || ziel.teil !== 'wasser') return null

  if (quelle.teil === 'wasser') {
    if (!s.balance.wasserTausch) return null
    const vorherVon = quelle.wert
    const vorherNach = ziel.wert
    const diff = vorherVon - vorherNach
    if (diff < s.balance.waermeDiff) {
      return {
        von,
        nach,
        menge: 0,
        text: `Wasser ${vorherVon} sendet nach ${WORT[richtung]} auf Wasser ${vorherNach}.\nTemperaturdifferenz: ${diff}\nÜbertragung: 0 Wärme\nErgebnis: Wasser ${vorherVon} und Wasser ${vorherNach}`,
      }
    }
    const t = tauscheWaerme(vorherVon, vorherNach, s.balance.waermeDiff, s.balance.waermeMenge, s.balance.minWert, s.balance.maxWert)
    setze(s, von, t.a)
    setze(s, nach, t.b)
    return {
      von,
      nach,
      menge: t.menge,
      text: `Wasser ${vorherVon} sendet nach ${WORT[richtung]} auf Wasser ${vorherNach}.\nTemperaturdifferenz: ${diff}\nÜbertragung: ${t.menge} Wärme\nErgebnis: Wasser ${s.plaetze[von]!.wert} und Wasser ${s.plaetze[nach]!.wert}`,
    }
  }

  if (!s.balance.uranWasser) return null
  const vorherUran = quelle.wert
  const vorherWasser = ziel.wert
  if (vorherUran <= vorherWasser || vorherWasser >= s.balance.maxWert) {
    return {
      von,
      nach,
      menge: 0,
      text: `Uran ${vorherUran} sendet nach ${WORT[richtung]} auf Wasser ${vorherWasser}.\nÜbertragung: 0 Wärme\nErgebnis: Uran ${vorherUran} und Wasser ${vorherWasser}`,
    }
  }
  const menge = Math.min(s.balance.quellenWaerme, vorherUran - vorherWasser, s.balance.maxWert - vorherWasser, vorherUran - s.balance.minWert)
  if (menge <= 0) return null
  setze(s, nach, vorherWasser + menge)
  setze(s, von, vorherUran - menge)
  return {
    von,
    nach,
    menge,
    text: `Uran ${vorherUran} sendet nach ${WORT[richtung]} auf Wasser ${vorherWasser}.\nÜbertragung: ${menge} Wärme\nErgebnis: Uran ${s.plaetze[von]!.wert} und Wasser ${s.plaetze[nach]!.wert}`,
  }
}
