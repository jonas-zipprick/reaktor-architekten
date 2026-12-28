import { nachbarn, plaetzeZahl, zonen } from './brett.ts'
import type { Ablage, GameState, Ort, Result, Stueck, Teil, Zug } from './types.ts'

export const ABLAGEN: Ablage[] = ['fluss', 'lager', 'stab', 'vorrat', 'endlager']

export const ABLAGE_NAME: Record<Ablage, string> = {
  fluss: 'Fluss',
  lager: 'Zwischenlager',
  stab: 'Kontrollstab',
  vorrat: 'Vorrat',
  endlager: 'Endlager',
}

export const TEIL_NAME: Record<Teil, string> = {
  wasser: 'Wasser',
  uran: 'Uran',
  elektrizitaet: 'Elektrizität',
  absorption: 'Absorption',
  waerme: 'Wärme',
  schwarz: 'Schwarzer Chip',
  trafo: 'Trafo',
}

export const istAblage = (o: Ort): o is Ablage => typeof o === 'string'

/** Brett und Balance ändern sich während der Partie nicht und werden geteilt. */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    plaetze: s.plaetze.map((z) => (z ? { ...z } : null)),
    fluss: { ...s.fluss },
    verbraucher: s.verbraucher.slice(),
    amNetz: s.amNetz.slice(),
    offen: s.offen.map((o) => ({ ...o })),
    players: s.players.map((p) => ({ ...p })),
    log: s.log.slice(),
    kette: s.kette.slice(),
    stats: { ...s.stats, schichtBuch: s.stats.schichtBuch.map((b) => ({ ...b })) },
    ende: s.ende ? { ...s.ende, kette: s.ende.kette.slice() } : null,
  }
}

export function handgriffeFuer(s: GameState, rundenInSchicht: number): number {
  const b = s.balance
  const muede = Math.max(0, rundenInSchicht - b.frischeRunden + 1)
  return Math.max(b.minHandgriffe, b.handgriffe - muede)
}

/** Spaltprodukt: schwarzer Chip mit grüner Scheibe. Er geht nur ins Endlager und nur, wenn kein Uran daneben mehr als 1 zeigt. */
export const istSpaltprodukt = (z: Stueck | null | undefined): boolean => Boolean(z && z.teil === 'schwarz' && z.verseucht)

/** Was eine Ablage hergibt, oder warum nicht. */
function ausAblage(s: GameState, a: Ablage): { teil: Teil } | { grund: string } {
  if (a === 'fluss') return { teil: 'wasser' }
  if (a === 'lager') return s.lager > 0 ? { teil: 'uran' } : { grund: 'Das Zwischenlager ist leer. Mehr Uran kommt nicht.' }
  if (a === 'stab') return s.stab > 0 ? { teil: 'absorption' } : { grund: 'Auf dem Kontrollstab liegt keine Absorption mehr.' }
  if (a === 'vorrat') return s.vorrat > 0 ? { teil: 'elektrizitaet' } : { grund: 'Kein Elektrizitätswürfel mehr im Vorrat.' }
  return { grund: 'Aus dem Endlager holt niemand etwas zurück.' }
}

/** Kann man hier etwas aufnehmen? Gibt den Grund zurück, wenn nicht. */
export function quelleGrund(s: GameState, von: Ort): string | null {
  if (s.phase !== 'spiel') return 'Gerade nicht.'
  if (istAblage(von)) {
    const r = ausAblage(s, von)
    return 'grund' in r ? r.grund : null
  }
  const z = s.plaetze[von]
  if (!z) return 'Hier liegt nichts.'
  if (z.teil === 'trafo') return 'Der Trafo ist fest auf das Brett gedruckt.'
  if (z.teil === 'uran' && z.wert > 1) return 'Uran lässt sich nur bewegen, solange es 1 zeigt.'
  if (istSpaltprodukt(z) && nachbarn(s.brett, von).some((q) => s.plaetze[q]?.teil === 'uran' && s.plaetze[q]!.wert > 1)) return 'Ein Spaltprodukt bleibt liegen, solange Uran daneben mehr als 1 zeigt.'
  return null
}

/** Warum der Chip von „von“ nicht nach „nach“ darf, oder null. */
export function zielGrund(s: GameState, von: Ort, nach: Ort, zone = zonen(s.brett)): string | null {
  if (von === nach) return 'Da liegt er schon.'
  const teil = istAblage(von) ? (ausAblage(s, von) as { teil?: Teil }).teil : s.plaetze[von]?.teil
  if (!teil) return 'Hier liegt nichts.'
  if (istAblage(von) && istAblage(nach)) return 'Von Ablage zu Ablage trägt niemand etwas.'
  if (!istAblage(nach)) {
    if (nach < 0 || nach >= plaetzeZahl(s.brett)) return 'Kein Platz.'
    if (s.plaetze[nach]) return 'Der Platz ist belegt.'
    if (!istAblage(von) && zone[von] !== zone[nach]) return 'Ein dichter Balken trennt die Zonen. Trag es über eine Ablage.'
    return null
  }
  const z = s.plaetze[von as number] as Stueck
  switch (nach) {
    case 'fluss':
      if (teil === 'wasser' || teil === 'waerme') return null
      if (teil === 'schwarz') return z.verseucht ? 'Ein Spaltprodukt gehört ins Endlager.' : null
      return `${TEIL_NAME[teil]} gehört nicht in den Fluss.`
    case 'lager':
      return teil === 'uran' ? null : 'Ins Zwischenlager kommt nur Uran.'
    case 'stab':
      return teil === 'absorption' ? null : 'Auf den Kontrollstab kommt nur Absorption.'
    case 'vorrat':
      if (teil !== 'elektrizitaet') return 'In den Vorrat kommen nur Elektrizitätswürfel.'
      return z.verseucht ? 'Ein verseuchter Würfel kommt nicht zurück in den Vorrat.' : null
    case 'endlager':
      if (teil !== 'schwarz') return 'Ins Endlager kommen nur schwarze Chips.'
      return s.endlager >= s.balance.endlager ? 'Das Endlager ist voll.' : null
  }
}

/** Alle Ziele, auf die der Chip von „von“ darf. */
export function ziele(s: GameState, von: Ort): Ort[] {
  if (quelleGrund(s, von)) return []
  const zone = zonen(s.brett)
  const out: Ort[] = []
  for (let q = 0; q < plaetzeZahl(s.brett); q++) if (zielGrund(s, von, q, zone) === null) out.push(q)
  for (const a of ABLAGEN) if (zielGrund(s, von, a, zone) === null) out.push(a)
  return out
}

/** Ein Handgriff: einen Chip von einem Ort an einen anderen tragen. */
export function ziehe(s: GameState, zug: Zug): Result {
  if (s.handgriffe <= 0) return { ok: false, grund: 'Keine Handgriffe mehr. Beende die Runde.' }
  const q = quelleGrund(s, zug.von)
  if (q) return { ok: false, grund: q }
  const z = zielGrund(s, zug.von, zug.nach)
  if (z) return { ok: false, grund: z }
  const next = cloneState(s)
  let stueck: Stueck
  let text: string | undefined
  if (istAblage(zug.von)) {
    if (zug.von === 'fluss') {
      stueck = { teil: 'wasser', wert: 1, verseucht: false }
      if (next.fluss.schwarz > 0) {
        next.fluss.schwarz -= 1
        stueck.schmutzig = true
        text = 'Schmutziges Wasser: Es bringt einen schwarzen Chip mit.'
      } else if (next.fluss.gruen > 0) {
        next.fluss.gruen -= 1
        stueck.verseucht = true
        text = 'Das Wasser bringt eine grüne Scheibe aus dem Fluss mit.'
      }
    } else if (zug.von === 'lager') {
      next.lager -= 1
      stueck = { teil: 'uran', wert: 1, verseucht: false }
    } else if (zug.von === 'stab') {
      next.stab -= 1
      stueck = { teil: 'absorption', wert: 0, verseucht: false }
    } else {
      next.vorrat -= 1
      stueck = { teil: 'elektrizitaet', wert: 1, verseucht: false }
    }
  } else {
    stueck = next.plaetze[zug.von] as Stueck
    next.plaetze[zug.von] = null
  }
  if (istAblage(zug.nach)) {
    if (zug.nach === 'fluss') {
      if (stueck.verseucht) next.fluss.gruen += 1
      if (stueck.schmutzig || stueck.teil === 'schwarz') next.fluss.schwarz += 1
    } else if (zug.nach === 'lager') next.lager += 1
    else if (zug.nach === 'stab') next.stab += 1
    else if (zug.nach === 'vorrat') next.vorrat += 1
    else next.endlager += 1
  } else next.plaetze[zug.nach] = stueck
  next.handgriffe -= 1
  next.angefasst = true
  return { ok: true, state: next, text }
}
