import type { GameState, Stueck } from './types.ts'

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

  return leer
}
