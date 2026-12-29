import type { Richtung } from './ausbreitung.ts'
import { balkenZwischen } from './brett.ts'
import type { GameState } from './types.ts'

export interface NeutronTreffer {
  von: number
  nach: number | null
  stab: number | null
  text: string
  schaden: number
  gestiegen: boolean
  linie: number[]
}

const SCHRITT: Record<Richtung, [number, number]> = {
  NS: [1, 0],
  SN: [-1, 0],
  WO: [0, 1],
  OW: [0, -1],
}

const RICHTUNG_WORT: Record<Richtung, string> = {
  NS: 'Süden',
  SN: 'Norden',
  WO: 'Osten',
  OW: 'Westen',
}

/** Sendereihenfolge in der gewürfelten Richtung. Zweite Leserichtung: West nach Ost, Nord nach Süd. */
export function uranInRichtung(s: GameState, richtung: Richtung): number[] {
  const { breite, hoehe } = s.brett
  const zelle = (r: number, c: number) => r * breite + c
  const out: number[] = []
  if (richtung === 'NS' || richtung === 'SN') {
    const reihen = richtung === 'NS' ? [...Array(hoehe).keys()] : [...Array(hoehe).keys()].map((i) => hoehe - 1 - i)
    for (const r of reihen) for (let c = 0; c < breite; c++) if (s.plaetze[zelle(r, c)]?.teil === 'uran') out.push(zelle(r, c))
    return out
  }
  const spalten = richtung === 'WO' ? [...Array(breite).keys()] : [...Array(breite).keys()].map((i) => breite - 1 - i)
  for (const c of spalten) for (let r = 0; r < hoehe; r++) if (s.plaetze[zelle(r, c)]?.teil === 'uran') out.push(zelle(r, c))
  return out
}

function naechster(s: GameState, p: number, richtung: Richtung): number | null {
  const [dr, dc] = SCHRITT[richtung]
  const r = Math.floor(p / s.brett.breite) + dr
  const c = (p % s.brett.breite) + dc
  if (r < 0 || c < 0 || r >= s.brett.hoehe || c >= s.brett.breite) return null
  const q = r * s.brett.breite + c
  if (balkenZwischen(s.brett, p, q) === 'dicht') return null
  return q
}

/** Ein Uran sendet ein Neutron geradeaus. Nur das erste Uran auf dem Weg wird getroffen. */
export function sendeNeutron(s: GameState, von: number, richtung: Richtung): NeutronTreffer | null {
  const sender = s.plaetze[von]
  if (!sender || sender.teil !== 'uran' || !s.balance.uranUran) return null
  const linie = [von]
  let p = von
  let stab: number | null = null
  while (true) {
    const q = naechster(s, p, richtung)
    if (q === null) {
      if (stab === null && linie.length === 1) return null
      return {
        von,
        nach: null,
        stab,
        text: `Uran ${sender.wert} sendet nach ${RICHTUNG_WORT[richtung]}. Kein Uran getroffen.`,
        schaden: 0,
        gestiegen: false,
        linie,
      }
    }
    linie.push(q)
    const z = s.plaetze[q]
    if (z?.teil === 'stab' && s.balance.stabWirkung) {
      if (sender.wert > z.wert) {
        return {
          von,
          nach: null,
          stab: q,
          text: `Uran ${sender.wert} sendet nach ${RICHTUNG_WORT[richtung]}.\nKontrollstab ${z.wert} hält das Neutron auf.\nDahinter wird kein Uran getroffen.`,
          schaden: 0,
          gestiegen: false,
          linie,
        }
      }
      stab = q
    }
    if (z?.teil === 'uran') {
      const vorher = z.wert
      let schaden = 0
      let gestiegen = false
      if (vorher >= s.balance.maxWert) schaden = 1
      else {
        z.wert = Math.min(s.balance.maxWert, vorher + s.balance.uranSchub)
        gestiegen = z.wert > vorher
      }
      const stabText = stab === null ? '' : `\nKontrollstab ${s.plaetze[stab]!.wert} lässt das Neutron durch.`
      return {
        von,
        nach: q,
        stab,
        text: `Uran ${sender.wert} sendet nach ${RICHTUNG_WORT[richtung]}.${stabText}\nGetroffen: Uran ${vorher}.\nErgebnis: Uran ${sender.wert} bleibt, Uran ${z.wert}${schaden ? '. 1 Schadensmarker.' : '.'}`,
        schaden,
        gestiegen,
        linie,
      }
    }
    p = q
  }
}
