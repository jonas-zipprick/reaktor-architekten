import { offeneNachbarn, plaetzeZahl, zonen } from './brett.ts'
import type { Ablage, GameState, Ort, Result, Stueck, Teil, Zug } from './types.ts'

export const ABLAGEN: Ablage[] = ['fluss', 'vorrat', 'kiste-uran', 'kiste-stab']

export const ABLAGE_NAME: Record<Ablage, string> = {
  fluss: 'Fluss',
  vorrat: 'Neue Elektrizität',
  'kiste-uran': 'Kiste mit Uran',
  'kiste-stab': 'Kiste mit Stäben',
}

export const TEIL_NAME: Record<Teil, string> = {
  wasser: 'Wasser',
  uran: 'Uran',
  elektrizitaet: 'Elektrizität',
  stab: 'Kontrollstab',
  waerme: 'Wärme',
  schwarz: 'Schwarzer Chip',
  trafo: 'Trafo',
  netz: 'Netz',
}

export const istAblage = (o: Ort): o is Ablage => typeof o === 'string'

/** Brett und Balance ändern sich während der Partie nicht und werden geteilt. */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    plaetze: s.plaetze.map((z) => (z ? { ...z } : null)),
    kiste: { ...s.kiste },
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

/** Spaltprodukt: schwarzer Chip mit grüner Scheibe. Er bleibt liegen, solange Uran daneben mehr als 1 zeigt, und darf nicht in den Fluss. */
export const istSpaltprodukt = (z: Stueck | null | undefined): boolean => Boolean(z && z.teil === 'schwarz' && z.verseucht)

/** Elektrizitätswürfel, die gerade im Spiel sind. */
export const elektrizitaetImSpiel = (s: GameState): number => s.plaetze.filter((z) => z?.teil === 'elektrizitaet').length

/** Freie Plätze direkt neben einem Trafo: Dort erscheint neue Elektrizität. */
export function amTrafo(s: GameState): Set<number> {
  const out = new Set<number>()
  s.plaetze.forEach((z, p) => {
    if (z?.teil !== 'trafo') return
    for (const q of offeneNachbarn(s.brett, p)) if (!s.plaetze[q]) out.add(q)
  })
  return out
}

/** Was eine Ablage hergibt, oder warum nicht. */
function ausAblage(s: GameState, a: Ablage): { teil: Teil } | { grund: string } {
  if (a === 'kiste-uran' || a === 'kiste-stab') {
    if (s.phase !== 'aufbau') return { grund: 'Die Kisten sind leer, das Lager ist angelegt.' }
    if (a === 'kiste-uran') return s.kiste.uran > 0 ? { teil: 'uran' } : { grund: 'Alles Uran liegt schon auf dem Brett.' }
    return s.kiste.stab > 0 ? { teil: 'stab' } : { grund: 'Alle Stäbe liegen schon auf dem Brett.' }
  }
  if (s.phase === 'aufbau') return { grund: 'Erst das Lager anlegen: Uran und Stäbe auf das Brett.' }
  if (a === 'fluss') return { teil: 'wasser' }
  if (elektrizitaetImSpiel(s) >= s.balance.elektrizitaet) return { grund: `Es sind schon ${s.balance.elektrizitaet} Elektrizitätswürfel im Spiel. Mehr gibt es nicht.` }
  return { teil: 'elektrizitaet' }
}

/** Kann man hier etwas aufnehmen? Gibt den Grund zurück, wenn nicht. */
export function quelleGrund(s: GameState, von: Ort): string | null {
  if (s.phase !== 'spiel' && s.phase !== 'aufbau') return 'Gerade nicht.'
  if (istAblage(von)) {
    const r = ausAblage(s, von)
    return 'grund' in r ? r.grund : null
  }
  const z = s.plaetze[von]
  if (!z) return 'Hier liegt nichts.'
  if (z.teil === 'trafo') return 'Der Trafo ist fest auf das Brett gedruckt.'
  if (z.teil === 'netz') return 'Das Netz ist fest auf das Brett gedruckt. Die Würfel wirft das Rundenende.'
  if (s.phase === 'aufbau') return z.teil === 'uran' || z.teil === 'stab' ? null : 'Beim Aufbau legt man nur Uran und Stäbe.'
  if (z.teil === 'uran' && z.wert > 1) return 'Uran lässt sich nur bewegen, solange es 1 zeigt.'
  if (istSpaltprodukt(z) && offeneNachbarn(s.brett, von).some((q) => s.plaetze[q]?.teil === 'uran' && s.plaetze[q]!.wert > 1)) return 'Ein Spaltprodukt bleibt liegen, solange Uran daneben mehr als 1 zeigt.'
  return null
}

/** Warum der Chip von „von“ nicht nach „nach“ darf, oder null. */
export function zielGrund(s: GameState, von: Ort, nach: Ort, zone = zonen(s.brett)): string | null {
  if (von === nach) return 'Da liegt er schon.'
  const teil = istAblage(von) ? (ausAblage(s, von) as { teil?: Teil }).teil : s.plaetze[von]?.teil
  if (!teil) return 'Hier liegt nichts.'
  if (istAblage(von) && istAblage(nach)) return 'Von Ablage zu Ablage trägt niemand etwas.'
  if (s.phase === 'aufbau') {
    if (istAblage(nach)) return nach === `kiste-${teil}` ? null : 'Beim Aufbau kommt alles auf das Brett.'
    if (nach < 0 || nach >= plaetzeZahl(s.brett)) return 'Kein Platz.'
    return s.plaetze[nach] ? 'Der Platz ist belegt.' : null
  }
  if (!istAblage(nach)) {
    if (nach < 0 || nach >= plaetzeZahl(s.brett)) return 'Kein Platz.'
    if (s.plaetze[nach]) return 'Der Platz ist belegt.'
    if (von === 'fluss') return s.brett.ufer[nach] ? null : 'Wasser aus dem Fluss kommt nur am Ufer an, in der untersten Reihe.'
    if (von === 'vorrat') return amTrafo(s).has(nach) ? null : 'Neue Elektrizität kommt nur direkt neben einen Trafo.'
    if (zone[von as number] !== zone[nach]) return 'Eine Wand trennt die Zonen. Durch ein Loch ginge es.'
    return null
  }
  const z = s.plaetze[von as number] as Stueck
  if (nach !== 'fluss') return 'Dorthin kommt nichts zurück.'
  if (!s.brett.ufer[von as number]) return 'In den Fluss kippt man nur vom Ufer aus, aus der untersten Reihe.'
  if (teil === 'wasser' || teil === 'waerme') return null
  if (teil === 'schwarz') return z.verseucht ? 'Ein Spaltprodukt kommt nicht in den Fluss. Trag es ins Endlager.' : null
  return `${TEIL_NAME[teil]} gehört nicht in den Fluss.`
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

const stabWert = (w: number | undefined): number => Math.min(6, Math.max(1, Math.round(w ?? 1)))

/** Den Wert eines liegenden Stabs ändern. Kostet im Spiel einen Handgriff, beim Aufbau nichts. */
export function stelleStab(s: GameState, p: number, wert: number): Result {
  const z = s.plaetze[p]
  if (z?.teil !== 'stab') return { ok: false, grund: 'Hier liegt kein Stab.' }
  if (s.phase !== 'spiel' && s.phase !== 'aufbau') return { ok: false, grund: 'Gerade nicht.' }
  const k = stabWert(wert)
  if (k === z.wert) return { ok: false, grund: `Der Stab steht schon auf ${k}.` }
  if (s.phase === 'spiel' && s.handgriffe <= 0) return { ok: false, grund: 'Keine Handgriffe mehr. Beende die Runde.' }
  const next = cloneState(s)
  next.plaetze[p] = { ...z, wert: k }
  if (s.phase === 'spiel') {
    next.handgriffe -= 1
    next.angefasst = true
  }
  return { ok: true, state: next, text: `Stab auf ${k} gestellt.` }
}

/** Ein Handgriff: einen Chip von einem Ort an einen anderen tragen. Beim Aufbau kostet das nichts. Ist von gleich nach und ein Wert dabei, wird ein Stab verstellt. */
export function ziehe(s: GameState, zug: Zug): Result {
  if (zug.von === zug.nach && typeof zug.von === 'number' && zug.wert !== undefined) return stelleStab(s, zug.von, zug.wert)
  const aufbau = s.phase === 'aufbau'
  if (!aufbau && s.handgriffe <= 0) return { ok: false, grund: 'Keine Handgriffe mehr. Beende die Runde.' }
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
    } else if (zug.von === 'kiste-uran') {
      next.kiste.uran -= 1
      stueck = { teil: 'uran', wert: 1, verseucht: false }
    } else if (zug.von === 'kiste-stab') {
      next.kiste.stab -= 1
      stueck = { teil: 'stab', wert: stabWert(zug.wert), verseucht: false }
    } else {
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
    } else if (zug.nach === 'kiste-uran') next.kiste.uran += 1
    else if (zug.nach === 'kiste-stab') next.kiste.stab += 1
  } else next.plaetze[zug.nach] = stueck
  if (!aufbau) {
    next.handgriffe -= 1
    next.angefasst = true
  }
  return { ok: true, state: next, text }
}
