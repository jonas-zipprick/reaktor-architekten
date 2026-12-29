import { offeneNachbarn, plaetzeZahl, zonen } from './brett.ts'
import type { Ablage, GameState, Ort, Result, Stueck, Teil, Zug } from './types.ts'

export const ABLAGEN: Ablage[] = ['fluss', 'vorrat', 'vorrat-verbraucher', 'kiste-uran', 'kiste-stab']

export const ABLAGE_NAME: Record<Ablage, string> = {
  fluss: 'Fluss',
  vorrat: 'Frequenz',
  'vorrat-verbraucher': 'Weitere Verbraucher',
  'kiste-uran': 'Kiste mit Uran',
  'kiste-stab': 'Kiste mit Stäben',
}

export const TEIL_NAME: Record<Teil, string> = {
  wasser: 'Wasser',
  uran: 'Uran',
  elektrizitaet: 'Frequenz',
  stab: 'Kontrollstab',
  schwarz: 'Schwarzer Chip',
  netz: 'Verbraucher',
}

export const istAblage = (o: Ort): o is Ablage => typeof o === 'string'

/** Brett und Balance ändern sich während der Partie nicht und werden geteilt. */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    plaetze: s.plaetze.map((z) => (z ? { ...z } : null)),
    kiste: { ...s.kiste },
    fluss: { ...s.fluss },
    offen: s.offen.map((o) => ({ ...o })),
    players: s.players.map((p) => ({ ...p })),
    log: s.log.slice(),
    kette: s.kette.slice(),
    vorrat: { ...s.vorrat },
    lager: { frequenz: s.lager.frequenz.map((z) => ({ ...z })), verbraucher: s.lager.verbraucher.map((z) => ({ ...z })) },
    stats: { ...s.stats, schichtBuch: s.stats.schichtBuch.map((b) => ({ ...b })) },
    ende: s.ende ? { ...s.ende, kette: s.ende.kette.slice() } : null,
  }
}

export function handgriffeFuer(s: GameState, rundenInSchicht: number): number {
  const b = s.balance
  const muede = Math.max(0, rundenInSchicht - b.frischeRunden + 1)
  return Math.max(b.minHandgriffe, b.handgriffe - muede)
}

/** Frequenzwürfel, die gerade auf dem Brett liegen. */
export const frequenzImSpiel = (s: GameState): number => s.plaetze.filter((z) => z?.teil === 'elektrizitaet').length

/** Verbraucher, die gerade auf dem Brett liegen. */
export const verbraucherImSpiel = (s: GameState): number => s.plaetze.filter((z) => z?.teil === 'netz').length

/** Was eine Ablage hergibt, oder warum nicht. */
function ausAblage(s: GameState, a: Ablage): { teil: Teil } | { grund: string } {
  if (a === 'kiste-uran' || a === 'kiste-stab') {
    if (s.phase !== 'aufbau') return { grund: 'Die Kisten sind leer, das Lager ist angelegt.' }
    if (a === 'kiste-uran') return s.kiste.uran > 0 ? { teil: 'uran' } : { grund: 'Alles Uran liegt schon auf dem Brett.' }
    return s.kiste.stab > 0 ? { teil: 'stab' } : { grund: 'Alle Stäbe liegen schon auf dem Brett.' }
  }
  if (a === 'vorrat') return s.lager.frequenz.length > 0 || s.vorrat.netz > 0 ? { teil: 'elektrizitaet' } : { grund: 'Der Frequenzvorrat ist leer.' }
  if (s.phase === 'aufbau') return { grund: 'Erst das Lager anlegen: Uran und Stäbe auf das Brett.' }
  if (a === 'fluss') return { teil: 'wasser' }
  if (verbraucherImSpiel(s) >= s.balance.maxVerbraucher) return { grund: `Es liegen schon ${s.balance.maxVerbraucher} Verbraucher auf dem Brett.` }
  return s.lager.verbraucher.length > 0 || s.vorrat.verbraucher > 0 ? { teil: 'netz' } : { grund: 'Der Vorrat weiterer Verbraucher ist leer.' }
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
  if (s.phase === 'aufbau') return z.teil === 'uran' || z.teil === 'stab' ? null : 'Beim Aufbau legt man nur Uran und Stäbe.'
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
    if (istAblage(von)) return null
    if (zone[von as number] !== zone[nach]) return 'Eine Wand trennt die Zonen. Durch ein Loch ginge es.'
    return null
  }
  const z = s.plaetze[von as number] as Stueck
  if (z.teil === 'elektrizitaet') {
    if (z.verseucht) return 'Ein verseuchter Frequenzwürfel kommt nicht zurück in den Vorrat.'
    return nach === 'vorrat' ? null : 'Ein Frequenzwürfel kommt nur in den Frequenzvorrat zurück.'
  }
  if (z.teil === 'netz') return nach === 'vorrat-verbraucher' ? null : 'Ein Verbraucher kommt nur in den Vorrat zurück.'
  if (nach !== 'fluss') return 'Dorthin kommt nichts zurück.'
  if (!s.brett.ufer[von as number]) return 'In den Fluss kippt man nur vom Ufer aus, aus der untersten Reihe.'
  if (teil === 'wasser') return null
  if (teil === 'schwarz') return z.verseucht ? 'Ein verseuchter Chip kommt nicht in den Fluss. Trag ihn ins Endlager.' : null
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

const stabWert = (s: GameState, w: number | undefined): number => Math.min(s.balance.maxWert, Math.max(s.balance.minWert, Math.round(w ?? s.balance.minWert)))

/** Ein neuer Frequenzwürfel ohne passenden Nachbarn beginnt bei 1. */
export const neueFrequenzWert = (b: GameState['balance']): number => b.minWert

/** Den Wert eines liegenden Stabs ändern. Kostet im Spiel einen Handgriff, beim Aufbau nichts. */
export function stelleStab(s: GameState, p: number, wert: number): Result {
  const z = s.plaetze[p]
  if (z?.teil !== 'stab') return { ok: false, grund: 'Hier liegt kein Stab.' }
  if (s.phase !== 'spiel' && s.phase !== 'aufbau') return { ok: false, grund: 'Gerade nicht.' }
  const k = stabWert(s, wert)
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
      stueck = { teil: 'stab', wert: stabWert(next, zug.wert), verseucht: false }
    } else if (zug.von === 'vorrat') {
      const zurueck = next.lager.frequenz.pop()
      if (zurueck) stueck = zurueck
      else {
        next.vorrat.netz -= 1
        stueck = { teil: 'elektrizitaet', wert: neueFrequenzWert(next.balance), verseucht: false }
        if (typeof zug.nach === 'number') {
          const werte = offeneNachbarn(next.brett, zug.nach).flatMap((p) => {
            const nachbar = next.plaetze[p]
            if (nachbar?.teil === 'elektrizitaet') return [nachbar.wert]
            if (nachbar?.teil === 'netz' && nachbar.wert !== 1) return [nachbar.wert]
            return []
          })
          if (werte.length) {
            stueck.wert = Math.max(stueck.wert, ...werte)
            text = `Neuer Frequenzwürfel: Er übernimmt ${stueck.wert} vom höchsten Frequenzwürfel oder Verbraucher daneben.`
          }
        }
      }
    } else {
      const zurueck = next.lager.verbraucher.pop()
      if (zurueck) stueck = zurueck
      else {
        next.vorrat.verbraucher -= 1
        stueck = { teil: 'netz', wert: next.balance.startVerbraucher, verseucht: false }
      }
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
    else if (zug.nach === 'vorrat') next.lager.frequenz.push(stueck)
    else if (zug.nach === 'vorrat-verbraucher') next.lager.verbraucher.push(stueck)
  } else next.plaetze[zug.nach] = stueck
  if (!aufbau) {
    next.handgriffe -= 1
    next.angefasst = true
  }
  return { ok: true, state: next, text }
}
