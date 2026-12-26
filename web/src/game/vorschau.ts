import { alle, amNetz, bedarfJetzt, dampf, eins, heil, n } from './anlage.ts'
import { anlageLaeuft } from './round.ts'
import type { Flow, GameState } from './types.ts'

export type Stufe = 'warn' | 'schlimm'

export interface Vorschau {
  nachher: GameState
  strom: number
  bedarf: number
  spannung: number
  drehzahl: number
  geschmolzen: string | null
  /** Feld-Id zu kurzer Warnung. */
  warnungen: Record<string, { text: string; stufe: Stufe }>
  /** Alle Chipflüsse der Runde, zusammengefasst je Strecke. */
  fluesse: Flow[]
}

/** Rechnet die Runde ohne Zufall voraus. Schaut zusätzlich eine Runde weiter, um Kernschmelzen anzukündigen. */
export function vorschau(s: GameState): Vorschau {
  const a = anlageLaeuft(s, 'vorschau')
  const warnungen: Vorschau['warnungen'] = {}
  const nach = a.state
  const warne = (id: string, text: string, stufe: Stufe) => {
    if (!warnungen[id] || stufe === 'schlimm') warnungen[id] = { text, stufe }
  }
  for (const t of s.tiles) {
    const spaeter = nach.tiles.find((x) => x.id === t.id)
    if (!spaeter) continue
    const neu = n(spaeter, 'schwarz') - n(t, 'schwarz')
    if (neu > 0 && t.kind !== 'fluss' && t.kind !== 'filter') warne(t.id, `Gleich ${neu} schwarze${neu === 1 ? 'r Chip' : ' Chips'}`, 'schlimm')
  }
  for (const k of alle(s, 'kammer')) {
    const spaeter = nach.tiles.find((x) => x.id === k.id)
    if (!spaeter) continue
    if (a.geschmolzen === k.id || n(spaeter, 'waerme') > heil(nach, spaeter)) warne(k.id, 'Gleich Kernschmelze', 'schlimm')
    else if (n(spaeter, 'waerme') > 0) warne(k.id, `${n(spaeter, 'waerme')} Wärme bleibt liegen`, 'warn')
  }
  if (!a.geschmolzen) {
    const b = anlageLaeuft(nach, 'leise')
    if (b.geschmolzen) warne(b.geschmolzen, 'In 2 Runden Kernschmelze', 'schlimm')
  }
  const d = dampf(eins(s, 'trommel'))
  const generator = eins(s, 'generator')
  if (amNetz(s) && d > heil(s, generator)) warne(generator.id, `Schafft nur ${heil(s, generator)} Strom`, 'warn')
  const netz = eins(s, 'netz')
  if (s.warAmNetz && !a.geschmolzen) {
    if (nach.stats.ueberspannung > s.stats.ueberspannung) warne(netz.id, 'Gleich Überspannung', 'schlimm')
    else if (nach.stats.blackout > s.stats.blackout) warne(netz.id, 'Gleich Blackout', 'schlimm')
    else if (Math.abs(nach.spannung) >= s.balance.spannungsgrenze - 1) warne(netz.id, `Spannung ${nach.spannung > 0 ? '+' : ''}${nach.spannung}`, 'warn')
  }
  return {
    nachher: nach,
    strom: a.strom,
    bedarf: bedarfJetzt(s),
    spannung: nach.spannung,
    drehzahl: n(eins(nach, 'turbine'), 'dreh'),
    geschmolzen: a.geschmolzen,
    warnungen,
    fluesse: fasse(a.steps.flatMap((x) => x.flows)),
  }
}

function fasse(flows: Flow[]): Flow[] {
  const out: Flow[] = []
  for (const f of flows) {
    const alt = out.find((o) => o.from === f.from && o.to === f.to)
    if (alt) alt.n += f.n
    else out.push({ ...f })
  }
  return out
}
