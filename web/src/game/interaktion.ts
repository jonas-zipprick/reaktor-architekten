import type { GameState, Stueck } from './types.ts'
import { tauscheWaerme } from './waerme.ts'

export interface WirkungKante {
  text: string
  geaendert: number[]
  schaden: number
  gestiegen: number[]
}

/** Früher für Stabpaare. Die Neutronenregel braucht keine Kantenmerkung mehr. */
export interface KantenKontext {
  verbunden: Set<string>
}

export const neuerKontext = (): KantenKontext => ({ verbunden: new Set() })

const leer: WirkungKante = { text: '', geaendert: [], schaden: 0, gestiegen: [] }

const name = (z: Stueck): string => {
  if (z.teil === 'wasser') return `Wasser ${z.wert}`
  if (z.teil === 'uran') return `Uran ${z.wert}`
  if (z.teil === 'elektrizitaet') return `Frequenz ${z.wert}`
  if (z.teil === 'stab') return `Kontrollstab ${z.wert}`
  return `Verbraucher ${z.wert}`
}

function setze(s: GameState, p: number, wert: number): void {
  const z = s.plaetze[p]
  if (!z) return
  z.wert = Math.max(s.balance.minWert, Math.min(s.balance.maxWert, wert))
}

/** Eine Kante, eine Regel. Leere Felder und abgeschaltete Stoffe tun nichts. Uran steigt nicht mehr über die Kante. */
export function werteKante(s: GameState, a: number, b: number, _kontext: KantenKontext = neuerKontext()): WirkungKante {
  if (s.brett.balken[a < b ? `${a}-${b}` : `${b}-${a}`] === 'dicht') return leer
  const za = s.plaetze[a]
  const zb = s.plaetze[b]
  if (!za || !zb) return leer
  const paar = `${name(za)} ↔ ${name(zb)}`

  if (za.teil === 'wasser' && zb.teil === 'wasser' && s.balance.wasserTausch) {
    const vorherA = za.wert
    const vorherB = zb.wert
    const t = tauscheWaerme(vorherA, vorherB, s.balance.waermeDiff, s.balance.waermeMenge, s.balance.minWert, s.balance.maxWert)
    if (!t.menge) return { ...leer, text: `Wasser ${vorherA} ↔ Wasser ${vorherB}\nTemperaturdifferenz: ${Math.abs(vorherA - vorherB)}\nÜbertragung: 0 Wärme\nErgebnis: Wasser ${vorherA} ↔ Wasser ${vorherB}` }
    setze(s, a, t.a)
    setze(s, b, t.b)
    return {
      text: `Wasser ${vorherA} ↔ Wasser ${vorherB}\nTemperaturdifferenz: ${Math.abs(vorherA - vorherB)}\nÜbertragung: ${t.menge} Wärme\nErgebnis: Wasser ${s.plaetze[a]!.wert} ↔ Wasser ${s.plaetze[b]!.wert}`,
      geaendert: [a, b],
      schaden: 0,
      gestiegen: [],
    }
  }

  if (za.teil === 'elektrizitaet' && zb.teil === 'elektrizitaet' && s.balance.frequenzTausch) {
    const vorherA = za.wert
    const vorherB = zb.wert
    const diff = Math.abs(vorherA - vorherB)
    if (diff < 1 || vorherA === vorherB) return { ...leer, text: `${paar}. Keine Übertragung.` }
    const menge = Math.min(s.balance.waermeMenge, 1)
    if (menge <= 0) return leer
    const hoch = vorherA > vorherB ? a : b
    const tief = vorherA > vorherB ? b : a
    if (s.plaetze[hoch]!.wert - menge < s.balance.minWert || s.plaetze[tief]!.wert + menge > s.balance.maxWert) return leer
    setze(s, hoch, s.plaetze[hoch]!.wert - menge)
    setze(s, tief, s.plaetze[tief]!.wert + menge)
    return {
      text: `${paar}. Unterschied: ${diff}. Übertragung: ${menge}. Ergebnis: Frequenz ${s.plaetze[a]!.wert} ↔ Frequenz ${s.plaetze[b]!.wert}`,
      geaendert: [a, b],
      schaden: 0,
      gestiegen: [],
    }
  }

  const uranWasser = (u: number, w: number, uran: Stueck, wasser: Stueck): WirkungKante | null => {
    if (!s.balance.uranWasser) return null
    if (uran.wert <= wasser.wert || wasser.wert >= s.balance.maxWert) return { ...leer, text: `${name(uran)} ↔ ${name(wasser)}. Keine Wärme.` }
    const menge = Math.min(s.balance.quellenWaerme, uran.wert - wasser.wert, s.balance.maxWert - wasser.wert, uran.wert - s.balance.minWert)
    if (menge <= 0) return leer
    setze(s, w, wasser.wert + menge)
    setze(s, u, uran.wert - menge)
    return {
      text: `${name(uran)} ↔ Wasser ${wasser.wert}. Übertragung: ${menge} Wärme. Ergebnis: Uran ${s.plaetze[u]!.wert} ↔ Wasser ${s.plaetze[w]!.wert}`,
      geaendert: [u, w],
      schaden: 0,
      gestiegen: [],
    }
  }
  if (za.teil === 'uran' && zb.teil === 'wasser') return uranWasser(a, b, za, zb) ?? leer
  if (zb.teil === 'uran' && za.teil === 'wasser') return uranWasser(b, a, zb, za) ?? leer

  return leer
}
