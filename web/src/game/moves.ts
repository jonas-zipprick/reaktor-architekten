import { abdampf, add, alle, amNetz, cloneState, dampf, eins, feld, freiDampf, freiWasser, heil, kaputt, koppelSchwelle, n, plaetze, uranAuf, wasser } from './anlage.ts'
import type { Chip, Fam, GameState, Move, Result, Tile } from './types.ts'
import { legeInsGitter, nimmAusGitter, umlagern, zelleAn } from './gitter.ts'
import { gleicheWuerfe, istDampfChip, istWasserChip, legeDampfChip, legeUranChip, legeWasserChip, nimmDampfChip, nimmUranChip, nimmWasserChip } from './wasser.ts'
import { nextInt } from './rng.ts'

export interface Griff {
  fam: Fam
  /** Wie viele dort liegen (Fluss und Lager: unerschöpflich, hier 99). */
  da: number
  /** Wie viele ein Handgriff höchstens mitnimmt. */
  max: number
}

export interface Pruefung {
  max: number
  /** Warum es nicht geht. Leer, wenn es geht. */
  grund: string
  /** Folge, die man vor dem Absetzen kennen sollte. */
  hinweis?: string
  gefahr?: boolean
}

const nein = (grund: string): Pruefung => ({ max: 0, grund })

export function werkstattKraft(s: GameState): number {
  let kraft = 1
  for (const w of alle(s, 'werkstatt')) kraft = Math.max(kraft, Math.min(s.balance.handgroesse, heil(s, w)))
  return kraft
}

/** Mit einer heilen Werkstatt kostet die erste Reparatur der Runde keinen Handgriff. */
export function gratisReparatur(s: GameState): boolean {
  return !s.werkstattBenutzt && alle(s, 'werkstatt').some((w) => !kaputt(s, w))
}

/** Kostet dieser Zug einen Handgriff? */
export function kostet(s: GameState, fam: Fam, from: Tile): boolean {
  if (!s.mechanics.handgriffLimit) return false
  return !(fam === 'schwarz' && istMaschine(from) && gratisReparatur(s))
}

const istMaschine = (t: Tile): boolean => t.kind !== 'fluss' && t.kind !== 'filter' && t.kind !== 'endlager'

export function griffe(s: GameState, t: Tile): Griff[] {
  const hand = s.balance.handgroesse
  const out: Griff[] = []
  const push = (fam: Fam, da: number, max = hand) => {
    if (da > 0) out.push({ fam, da, max: Math.min(da, max) })
  }
  switch (t.kind) {
    case 'fluss':
      push('wasser', 99)
      push('schwarz', n(t, 'schwarz'))
      break
    case 'lager':
      push('uran', n(t, 'uran'))
      break
    case 'kammer':
      push('dampf', dampf(t))
      push('waerme', n(t, 'waerme'))
      push('uran', uranAuf(t))
      push('absorption', n(t, 'absorption'))
      push('wasser', wasser(t))
      break
    case 'stab':
      push('absorption', n(t, 'absorption'))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'kondensator':
    case 'becken':
      push('wasser', wasser(t))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'tauscher':
      push('dampf', dampf(t))
      push('waerme', n(t, 'waerme'))
      push('wasser', wasser(t))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'trommel':
    case 'druck':
    case 'bypass':
    case 'entgaser':
    case 'sicherheit':
      push('dampf', dampf(t))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'turbine':
      push('wasser', wasser(t))
      push('dampf', dampf(t))
      push('dreh', n(t, 'dreh'))
      if (s.gekoppelt) push('strom', n(t, 'dreh'))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'generator':
      push('stecker', n(t, 'stecker'))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'netz':
      push('strom', n(t, 'strom'))
      break
    case 'filter':
    case 'endlager':
      push('schwarz', n(t, 'schwarz'))
      break
    case 'kuehlturm':
      push('waerme', n(t, 'waerme'))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    case 'bremse':
      push('dreh', n(t, 'dreh'))
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
      break
    default:
      push('schwarz', n(t, 'schwarz'), werkstattKraft(s))
  }
  return out
}

/** Schaden, den der Generator nimmt, wenn der Stecker jetzt ins Netz geht. */
export function syncSchaden(s: GameState): number {
  const dreh = n(eins(s, 'turbine'), 'dreh')
  if (alle(s, 'automatik').some((a) => !kaputt(s, a)) && dreh >= 2) return 0
  return Math.abs(s.balance.syncDrehzahl - dreh)
}

function wasserNach(s: GameState, from: Tile, to: Tile): Pruefung {
  if (from.kind !== 'fluss' && from.kind !== 'kammer' && from.kind !== 'kondensator' && from.kind !== 'becken' && from.kind !== 'tauscher' && from.kind !== 'turbine') {
    return nein('Wasser liegt in Kammer, Becken, Kondensator, Wärmetauscher, auf der Turbine oder im Fluss.')
  }
  if (from.kind !== 'fluss' && wasser(from) <= 0) return nein(`${from.name} hat kein Wasser.`)
  if (to.kind === 'fluss') {
    const gruen = n(from, 'strahl') > 0
    return {
      max: 99,
      grund: '',
      hinweis: gruen && s.mechanics.strahlung ? 'Das strahlt. Je Chip ein grüner im Fluss.' : undefined,
      gefahr: gruen,
    }
  }
  if (to.kind === 'kammer' || to.kind === 'kondensator' || to.kind === 'becken' || to.kind === 'tauscher') {
    const frei = freiWasser(s, to)
    if (kaputt(s, to) && to.kind !== 'kammer') return nein(`${to.name} ist kaputt.`)
    if (frei <= 0) return nein(`${to.name} ist voll.`)
    const dreck = from.kind === 'fluss' && s.mechanics.schmutz ? flussDreck(s) : n(from, 'schmutz') > 0 ? 1 : 0
    if (dreck > 0 && (to.kind === 'kammer' || to.kind === 'tauscher')) {
      return { max: frei, grund: '', hinweis: 'Dreckiges Wasser: hinterlässt Kesselstein.', gefahr: true }
    }
    return { max: frei, grund: '' }
  }
  return nein('Wasser gehört in Kammer, Becken, Kondensator, Wärmetauscher oder Fluss.')
}

/** Wie viele schwarze Chips das nächste Flusswasser mitbringt, nachdem der Filter seinen Teil genommen hat. */
export function flussDreck(s: GameState): number {
  const filter = alle(s, 'filter').reduce((a, f) => a + heil(s, f), 0)
  return Math.max(0, n(eins(s, 'fluss'), 'schwarz') - filter)
}

function uranNach(s: GameState, from: Tile, to: Tile): Pruefung {
  if (from.kind !== 'lager' && from.kind !== 'kammer') return nein('Uran liegt im Zwischenlager oder in der Kammer.')
  if (to.kind === 'kammer') {
    if (from.kind !== 'lager') return nein('Von Kammer zu Kammer führt kein Weg.')
    const frei = freiWasser(s, to)
    if (frei <= 0) return nein(`${to.name} hat keinen freien Platz.`)
    if (n(from, 'uran') <= 0) return nein('Im Zwischenlager liegt kein Uran.')
    return { max: frei, grund: '', hinweis: 'Neues Uran wird beim Hineinlegen gewürfelt: 1, 2 oder 3.' }
  }
  if (to.kind === 'lager') {
    if (from.kind !== 'kammer') return nein('Uran kommt nur aus der Kammer zurück ins Zwischenlager.')
    const eins = uranMitEins(from)
    if (eins <= 0) return nein('Nur Uran, das 1 zeigt, darf zurück ins Zwischenlager.')
    return { max: eins, grund: '' }
  }
  if (to.kind === 'notaus') {
    if (from.kind !== 'kammer') return nein('Die Notabschaltung will Uran aus einer laufenden Kammer.')
    if (kaputt(s, to)) return nein('Die Notabschaltung ist kaputt.')
    return { max: 1, grund: '', hinweis: 'Alle Kammern werden leer. Das Feld nimmt 1 schwarzen Chip.' }
  }
  if (to.kind === 'stab') return nein('Der Kontrollstab nimmt kein Uran. Er liefert Absorptions-Chips.')
  if (to.kind === 'fluss') return nein('Nein. Nicht einmal hier.')
  return nein('Uran gehört in die Kammer oder zurück ins Zwischenlager.')
}

function absorptionNach(s: GameState, from: Tile, to: Tile): Pruefung {
  if (from.kind !== 'stab' && from.kind !== 'kammer') return nein('Absorption liegt auf dem Kontrollstab oder in der Kammer.')
  if (to.kind === 'kammer') {
    if (from.kind !== 'stab') return nein('Von Kammer zu Kammer führt kein Weg.')
    if (kaputt(s, from)) return nein('Der Kontrollstab klemmt. Erst einen schwarzen Chip entfernen.')
    const frei = freiWasser(s, to)
    if (frei <= 0) return nein(`${to.name} hat keinen freien Platz.`)
    return { max: frei, grund: '', hinweis: 'Uran neben Absorption wird am Rundenende nicht gehoben und fällt auf 1.' }
  }
  if (to.kind === 'stab') {
    if (from.kind !== 'kammer') return nein('Absorption geht nur zwischen Kontrollstab und Reaktor.')
    if (kaputt(s, to)) return nein(`${to.name} klemmt. Erst einen schwarzen Chip entfernen.`)
    const frei = heil(s, to) - n(to, 'absorption')
    if (frei <= 0) return nein(`${to.name} ist voll.`)
    return { max: frei, grund: '' }
  }
  return nein('Absorptions-Chips gehören auf den Kontrollstab oder in die Kammer.')
}

/** Uranwürfel in der Kammer, die 1 zeigen. Nur sie dürfen zurück ins Zwischenlager. */
export function uranMitEins(t: Tile): number {
  gleicheWuerfe(t)
  return (t.uranWurf ?? []).filter((w) => w <= 1).length
}

function strahlt(from: Tile): boolean {
  return n(from, 'strahldampf') + n(from, 'strahlabdampf') > 0
}

function dampfNach(s: GameState, from: Tile, to: Tile): Pruefung {
  const abdampfZuerst = from.kind === 'turbine' && abdampf(from) > 0
  if (abdampfZuerst && to.kind !== 'kondensator' && to.kind !== 'fluss' && to.kind !== 'sicherheit') {
    return nein('Abdampf geht nur in den Kondensator oder in den Fluss.')
  }
  if (to.kind === 'kondensator') {
    if (kaputt(s, to)) return nein(`${to.name} ist kaputt.`)
    const frei = freiWasser(s, to)
    if (frei <= 0) return nein(`${to.name} ist voll.`)
    return { max: frei, grund: '', hinweis: 'Der Würfel behält seine Zahl. Am Rundenende senkt ihn der Kondensator um 1, bei 1 ist er wieder Wasser.' }
  }
  if (to.kind === 'fluss' || to.kind === 'sicherheit') {
    if (to.kind === 'sicherheit' && kaputt(s, to)) return nein(`${to.name} ist kaputt.`)
    const strahlend = strahlt(from) && s.mechanics.strahlung
    return {
      max: to.kind === 'sicherheit' ? Math.max(1, heil(s, to)) : 99,
      grund: '',
      hinweis: strahlend ? 'Der Dampf ist weg. Strahlender Dampf lässt 1 grünen Chip im Fluss.' : 'Der Dampf ist weg. Nimm neues Wasser aus dem Fluss.',
      gefahr: strahlend,
    }
  }
  switch (to.kind) {
    case 'turbine':
    case 'trommel':
    case 'bypass':
    case 'druck':
    case 'entgaser': {
      if (kaputt(s, to)) return nein(`${to.name} ist kaputt.`)
      const frei = freiDampf(s, to)
      if (frei <= 0) return nein(to.kind === 'entgaser' ? 'Ein Dampf je Runde genügt dem Entgaser.' : `${to.name} ist voll.`)
      return { max: frei, grund: '' }
    }
    default:
      return nein('Dampf gehört in die Turbine, die Trommel, den Bypass, den Druckbehälter, den Kondensator oder den Fluss.')
  }
}

function schwarzNach(s: GameState, from: Tile, to: Tile): Pruefung {
  if (from.kind === 'kammer') return nein('In die Kammer geht niemand hinein. Schwarze Chips bleiben dort.')
  if (to.kind === 'endlager') {
    if (from.kind === 'endlager') return nein('Umlagern gilt nicht als Lösung.')
    const frei = heil(s, to)
    if (frei <= 0) return nein('Das Endlager ist voll. Vorläufig endgültig.')
    return { max: frei, grund: '' }
  }
  if (to.kind === 'fluss') {
    return { max: 99, grund: '', hinweis: 'Kommt mit dem nächsten Flusswasser zurück.' }
  }
  return nein(alle(s, 'endlager').length > 0 ? 'Schwarze Chips nehmen nur Endlager und Fluss.' : 'Schwarze Chips nimmt hier nur der Fluss.')
}

export function pruefe(s: GameState, fam: Fam, fromId: string, toId: string): Pruefung {
  const from = feld(s, fromId)
  const to = feld(s, toId)
  if (!from || !to) return nein('')
  if (from.id === to.id) return nein('')
  switch (fam) {
    case 'wasser':
      return wasserNach(s, from, to)
    case 'uran':
      return uranNach(s, from, to)
    case 'absorption':
      return absorptionNach(s, from, to)
    case 'dampf':
      return dampfNach(s, from, to)
    case 'schwarz':
      return schwarzNach(s, from, to)
    case 'waerme': {
      if (from.kind !== 'kammer' && from.kind !== 'tauscher' && from.kind !== 'kuehlturm') return nein('Wärme liegt in der Kammer, im Kühlturm oder im Wärmetauscher.')
      if (from.kind === 'kuehlturm' && to.kind === 'fluss') {
        return { max: 99, grund: '', hinweis: 'Die Wärme ist weg. Der Turm ist wieder frei.' }
      }
      if (to.kind === 'kuehlturm') {
        if (from.kind === 'kuehlturm') return nein('Von Turm zu Turm führt kein Weg.')
        const frei = heil(s, to) - n(to, 'waerme')
        return frei > 0 ? { max: frei, grund: '' } : nein(kaputt(s, to) ? 'Der Kühlturm ist kaputt.' : 'Der Kühlturm ist voll.')
      }
      if (to.kind === 'tauscher') {
        if (kaputt(s, to)) return nein(`${to.name} ist kaputt.`)
        const frei = freiWasser(s, to)
        return frei > 0 ? { max: frei, grund: '', hinweis: 'Am Rundenende wird daraus Dampf, wenn Wasser im Tauscher liegt.' } : nein(`${to.name} ist voll.`)
      }
      if (from.kind === 'kuehlturm') return nein(alle(s, 'tauscher').length > 0 ? 'Wärme vom Kühlturm nimmt der Wärmetauscher oder der Fluss.' : 'Wärme vom Kühlturm gibst du in den Fluss ab.')
      const ziele = [alle(s, 'kuehlturm').length > 0 ? 'den Kühlturm' : '', alle(s, 'tauscher').length > 0 ? 'den Wärmetauscher' : ''].filter(Boolean)
      return nein(ziele.length > 0 ? `Wärme nimmt ${ziele.join(' oder ')}. Oder Wasser in die Kammer.` : 'Hier hilft nur Wasser in die Kammer.')
    }
    case 'dreh': {
      if (from.kind === 'bremse' && to.kind === 'fluss') {
        return { max: 99, grund: '', hinweis: 'Die Drehzahl ist weg. Die Bremse ist wieder frei.' }
      }
      if (from.kind === 'bremse' && to.kind === 'turbine') {
        if (amNetz(s)) return nein('Am Netz gibt das Netz die Drehzahl vor. Lass die Drehzahl von der Bremse ab.')
        const frei = s.balance.maxDrehzahl - n(to, 'dreh')
        return frei > 0 ? { max: frei, grund: '', hinweis: 'Die Turbine dreht wieder hoch.' } : nein('Die Turbine ist schon am Anschlag.')
      }
      if (from.kind !== 'turbine') return nein('Drehzahl liegt auf der Turbine oder auf der Bremse.')
      if (to.kind === 'bremse') {
        if (amNetz(s)) return nein('Am Netz gibt das Netz die Drehzahl vor.')
        const frei = heil(s, to) - n(to, 'dreh')
        return frei > 0 ? { max: frei, grund: '' } : nein(kaputt(s, to) ? 'Die Bremse ist kaputt.' : 'Mehr bremst sie diese Runde nicht.')
      }
      return nein(alle(s, 'bremse').length > 0 ? 'Drehzahl nimmt nur die Turbinenbremse.' : 'Ohne Bremse läuft die Turbine nur ohne Dampf aus.')
    }
    case 'stecker': {
      if (to.kind === 'netz') {
        const schaden = syncSchaden(s)
        if (schaden === 0) return { max: 1, grund: '', hinweis: 'Passt genau.' }
        const dreh = n(eins(s, 'turbine'), 'dreh')
        return {
          max: 1,
          grund: '',
          gefahr: true,
          hinweis: `Drehzahl ${dreh} statt ${s.balance.syncDrehzahl}: ${schaden} schwarze${schaden === 1 ? 'r Chip' : ' Chips'} auf den Generator.`,
        }
      }
      if (to.kind === 'generator') return { max: 1, grund: '', hinweis: 'Vom Netz. Dampf dreht dann wieder die Turbine hoch.' }
      return nein('Der Stecker passt nur ins Netz oder in den Generator.')
    }
    case 'strom': {
      if (from.kind === 'turbine' && to.kind === 'netz') {
        if (!s.gekoppelt) return nein('Erst koppeln, wenn die Drehzahl einmal 8 erreicht hat.')
        if (kaputt(s, from)) return nein('Die Turbine ist kaputt.')
        const dreh = n(from, 'dreh')
        return dreh > 0 ? { max: dreh, grund: '', hinweis: 'Jeder Elektrizitätschip senkt die Drehzahl um 1.' } : nein('Die Turbine steht. Ohne Drehzahl gibt es keinen Strom.')
      }
      if (from.kind === 'netz' && to.kind === 'turbine') {
        const frei = s.balance.maxDrehzahl - n(to, 'dreh')
        return frei > 0 ? { max: frei, grund: '', hinweis: 'Der Chip geht zurück, die Drehzahl steigt wieder um 1.' } : nein('Die Turbine ist schon am Anschlag.')
      }
      return nein('Elektrizitätschips gehören von der Turbine zum Netz.')
    }
  }
}

function naechsterDampf(from: Tile, sauberZuerst: boolean): Chip | null {
  const ordnung: Chip[] = abdampf(from) > 0
    ? sauberZuerst
      ? ['abdampf', 'strahlabdampf']
      : ['strahlabdampf', 'abdampf']
    : sauberZuerst
      ? ['dampf', 'strahldampf']
      : ['strahldampf', 'dampf']
  return ordnung.find((c) => n(from, c) > 0) ?? null
}

const REIHENFOLGE: Record<'kammer' | 'fluss' | 'sauber', Chip[]> = {
  kammer: ['strahl', 'wasser', 'schmutz'],
  fluss: ['wasser', 'schmutz', 'strahl'],
  sauber: ['wasser', 'strahl', 'schmutz'],
}

/** Nimmt k Wasser von einem Feld und legt sie auf ein anderes. Gibt zurück, was dabei Schlechtes passiert ist. */
export function giesse(s: GameState, from: Tile, to: Tile, k: number, von?: number, nach?: number): { stein: number; gruen: number } {
  let stein = 0
  let gruen = 0
  const ordnung = to.kind === 'kammer' ? REIHENFOLGE.kammer : to.kind === 'fluss' ? REIHENFOLGE.fluss : REIHENFOLGE.sauber
  for (let i = 0; i < k; i++) {
    let sorte: Chip = 'wasser'
    if (from.kind === 'fluss') {
      if (s.mechanics.schmutz && n(from, 'schwarz') > 0) {
        add(from, 'schwarz', -1)
        const filter = alle(s, 'filter').find((f) => heil(s, f) > 0)
        if (filter) add(filter, 'schwarz', 1)
        else sorte = 'schmutz'
      } else if (s.mechanics.strahlung && n(from, 'gruen') > 0) {
        add(from, 'gruen', -1)
        sorte = 'strahl'
      }
    } else {
      const getippt = zelleAn(from, von)
      const da = getippt && istWasserChip(getippt.chip) ? getippt.chip : ordnung.find((c) => n(from, c) > 0)
      if (!da) break
      sorte = da
    }
    const zahl = from.kind === 'fluss' ? 1 : nimmWasserChip(from, sorte, von)
    if (to.kind === 'fluss') {
      if (sorte === 'strahl' && s.mechanics.strahlung) {
        add(to, 'gruen', 1)
        gruen++
      }
      if (sorte === 'schmutz') add(to, 'schwarz', 1)
    } else if (sorte === 'schmutz' && to.kind === 'tauscher') {
      stein++
      legeWasserChip(to, 'wasser', zahl)
    } else legeWasserChip(to, sorte, zahl, nach)
  }
  if (stein > 0) {
    add(to, 'schwarz', Math.min(stein, heil(s, to)))
    if (to.kind === 'tauscher') {
      let zuviel = wasser(to) + dampf(to) + n(to, 'waerme') - heil(s, to)
      while (zuviel-- > 0) {
        if (n(to, 'waerme') > 0) add(to, 'waerme', -1)
        else if (wasser(to) > 0) nimmWasserChip(to, n(to, 'wasser') > 0 ? 'wasser' : n(to, 'strahl') > 0 ? 'strahl' : 'schmutz')
        else nimmDampfChip(to, n(to, 'strahldampf') > 0 ? 'strahldampf' : 'dampf')
      }
    }
  }
  return { stein, gruen }
}

/** Führt den Zug direkt auf s aus. Vorher prüfen. */
export function fuehreAus(s: GameState, m: Move): string {
  const from = feld(s, m.from) as Tile
  const to = feld(s, m.to) as Tile
  const spieler = s.players[s.aktiv]
  s.angefasst = true
  if (kostet(s, m.fam, from)) s.handgriffe -= 1
  else if (m.fam === 'schwarz' && istMaschine(from)) s.werkstattBenutzt = true
  s.stats.nutzung[to.kind] = (s.stats.nutzung[to.kind] ?? 0) + 1
  if (from.kind !== to.kind) s.stats.nutzung[from.kind] = (s.stats.nutzung[from.kind] ?? 0) + 1
  switch (m.fam) {
    case 'wasser': {
      const { stein, gruen } = giesse(s, from, to, m.n, m.von, m.nach)
      if (stein > 0) return `${stein} Kesselstein auf ${to.name}: Das Flusswasser war dreckig.`
      if (gruen > 0) return `${gruen} strahlendes Wasser im Fluss. Kommt wieder.`
      return `${m.n} Wasser: ${from.name} → ${to.name}.`
    }
    case 'uran': {
      if (to.kind === 'notaus') {
        for (const k of alle(s, 'kammer')) {
          k.chips.uran = 0
          k.chips.xenon = 0
          k.uranWurf = []
        }
        add(to, 'schwarz', 1)
        return 'Notabschaltung. Alle Kammern sind leer.'
      }
      const augen: number[] = []
      for (let i = 0; i < m.n; i++) {
        let bisher = 0
        if (from.kind === 'kammer') {
          const z = nimmAusGitter(from, ['uran', 'xenon'], m.von, to.kind === 'lager' ? (x) => x.wurf <= 1 : undefined)
          if (!z) break
          bisher = z.wurf
        } else bisher = n(from, 'uran') > 0 ? nimmUranChip(from, 'uran') : nimmUranChip(from, 'xenon')
        if (to.kind === 'kammer') {
          const wurf = bisher > 0 ? bisher : nextInt(s, 3) + 1
          legeUranChip(to, 'uran', wurf, m.nach)
          augen.push(wurf)
        } else legeUranChip(to, 'uran', 0)
      }
      if (augen.length > 0) return `${m.n} Uran: ${from.name} → ${to.name}. Gewürfelt: ${augen.join(', ')}.`
      return `${m.n} Uran: ${from.name} → ${to.name}.`
    }
    case 'absorption':
      for (let i = 0; i < m.n; i++) {
        if (from.kind === 'kammer') nimmAusGitter(from, ['absorption'], m.von)
        else add(from, 'absorption', -1)
        if (to.kind === 'kammer') legeInsGitter(to, { chip: 'absorption', wurf: 0 }, m.nach)
        else add(to, 'absorption', 1)
      }
      return `${m.n} Absorption: ${from.name} → ${to.name}.`
    case 'dampf': {
      let gruen = 0
      for (let i = 0; i < m.n; i++) {
        const getippt = zelleAn(from, m.von)
        const sorte = getippt && istDampfChip(getippt.chip) ? getippt.chip : naechsterDampf(from, to.kind === 'fluss' || to.kind === 'sicherheit')
        if (!sorte) break
        const zahl = nimmDampfChip(from, sorte, m.von)
        const strahlend = sorte === 'strahldampf' || sorte === 'strahlabdampf'
        if (to.kind === 'kondensator') legeDampfChip(to, strahlend && s.mechanics.strahlung ? 'strahlabdampf' : 'abdampf', zahl)
        else if (to.kind === 'fluss' || to.kind === 'sicherheit') {
          if (strahlend && s.mechanics.strahlung) {
            add(eins(s, 'fluss'), 'gruen', 1)
            gruen++
          }
        } else legeDampfChip(to, sorte, zahl)
      }
      if (gruen > 0) return `${m.n} Dampf in den Fluss. ${gruen} grüne${gruen === 1 ? 'r Chip bleibt' : ' Chips bleiben'} zurück.`
      if (to.kind === 'fluss' || to.kind === 'sicherheit') return `${m.n} Dampf in den Fluss. Das Wasser ist verloren.`
      if (to.kind === 'kondensator') return `${m.n} Dampf: ${from.name} → ${to.name}. Am Rundenende zeigt er 1 weniger.`
      return `${m.n} Dampf: ${from.name} → ${to.name}.`
    }
    case 'waerme':
      if (from.kind === 'kammer') for (let i = 0; i < m.n; i++) nimmAusGitter(from, ['waerme'], m.von)
      else add(from, 'waerme', -m.n)
      if (to.kind === 'fluss') return `${m.n} Wärme vom Kühlturm abgegeben. Der Turm ist frei.`
      add(to, 'waerme', m.n)
      return `${m.n} Wärme: ${from.name} → ${to.name}.`
    case 'schwarz':
      add(from, 'schwarz', -m.n)
      add(to, 'schwarz', m.n)
      if (from.kind !== 'fluss' && from.kind !== 'filter' && from.kind !== 'endlager') {
        spieler.reparaturen += m.n
        s.stats.reparaturen += m.n
      }
      return `${m.n} schwarze${m.n === 1 ? 'r Chip' : ' Chips'}: ${from.name} → ${to.name}.`
    case 'dreh':
      add(from, 'dreh', -m.n)
      if (to.kind === 'fluss') return `Drehzahl von der Bremse abgelassen. Die Bremse ist frei.`
      add(to, 'dreh', m.n)
      if (from.kind === 'bremse') return `Drehzahl zurück auf ${n(to, 'dreh')}.`
      return `Drehzahl gebremst auf ${n(from, 'dreh')}.`
    case 'stecker':
      if (to.kind === 'netz') return synchronisiere(s, syncSchaden(s))
      trenne(s)
      return 'Vom Netz getrennt.'
    case 'strom':
      if (from.kind === 'turbine') {
        add(from, 'dreh', -m.n)
        add(to, 'strom', m.n)
        return `${m.n} Elektrizität: ${from.name} → ${to.name}. Drehzahl ${n(from, 'dreh')}.`
      }
      add(from, 'strom', -m.n)
      add(to, 'dreh', m.n)
      return `${m.n} Elektrizität zurück auf die Turbine. Drehzahl ${n(to, 'dreh')}.`
  }
}

/** Schaltet den Kopplungsregler. Kostet keinen Handgriff. */
export function koppeln(s: GameState): Result & { text?: string } {
  if (s.phase !== 'spiel') return { ok: false, grund: 'Hier wird gerade nicht gearbeitet.' }
  const turbine = eins(s, 'turbine')
  if (kaputt(s, turbine)) return { ok: false, grund: 'Die Turbine ist kaputt.' }
  const schwelle = koppelSchwelle(s)
  if (!s.gekoppelt && !s.achtErreicht && n(turbine, 'dreh') < schwelle) {
    return { ok: false, grund: `Die Kopplung geht erst, wenn die Drehzahl einmal ${schwelle} erreicht hat.` }
  }
  const next = cloneState(s)
  if (n(eins(next, 'turbine'), 'dreh') >= schwelle) next.achtErreicht = true
  next.gekoppelt = !next.gekoppelt
  next.angefasst = true
  let text = next.gekoppelt ? 'Gekoppelt. Jetzt kannst du Elektrizitätschips zum Netz tragen.' : 'Entkoppelt. Die Turbine dreht wieder frei.'
  if (next.gekoppelt && !next.warAmNetz) {
    next.warAmNetz = true
    next.schichtkasse += next.balance.anfahrPraemie
    next.stats.anfahrRunde = next.runde
    next.stats.synchronisationen += 1
    text += ` ${next.balance.anfahrPraemie} Rubel Anfahrprämie.`
  }
  next.log.push({ runde: next.runde, text, ton: 'info' })
  return { ok: true, state: next, text }
}

export function trenne(s: GameState): void {
  s.gekoppelt = false
}

export function synchronisiere(s: GameState, schaden: number): string {
  const generator = eins(s, 'generator')
  const turbine = eins(s, 'turbine')
  generator.chips.stecker = 0
  eins(s, 'netz').chips.stecker = 1
  s.stats.synchronisationen += 1
  let text = 'Synchronisiert. Ab jetzt wird Dampf zu Strom.'
  if (schaden > 0) {
    const k = Math.min(schaden, heil(s, generator))
    add(generator, 'schwarz', k)
    s.stats.schwarz += k
    s.stats.fehlsyncs += 1
    text = `Unsauber synchronisiert: ${k} schwarze${k === 1 ? 'r Chip' : ' Chips'} auf dem Generator.`
    s.kette.push(`Runde ${s.runde}: ${s.players[s.aktiv].name} steckt den Generator mit Gewalt ins Netz.`)
    if (heil(s, generator) <= 0) {
      trenne(s)
      return 'Der Generator hat den Stecker wieder ausgespuckt. Er ist jetzt kaputt.'
    }
  }
  turbine.chips.dreh = s.balance.syncDrehzahl
  if (!s.warAmNetz) {
    s.warAmNetz = true
    s.schichtkasse += s.balance.anfahrPraemie
    s.stats.anfahrRunde = s.runde
    text += ` ${s.balance.anfahrPraemie} Rubel Anfahrprämie.`
  }
  return text
}

export function begrenze(s: GameState, m: Move): number {
  const from = feld(s, m.from)
  if (!from) return 0
  const griff = griffe(s, from).find((g) => g.fam === m.fam)
  if (!griff) return 0
  const p = pruefe(s, m.fam, m.from, m.to)
  if (p.max <= 0) return 0
  return Math.min(m.n, griff.max, p.max)
}

export function ziehe(s: GameState, m: Move): Result & { text?: string } {
  if (s.phase !== 'spiel') return { ok: false, grund: 'Hier wird gerade nicht gearbeitet.' }
  const quelle = feld(s, m.from)
  if (quelle && s.handgriffe <= 0 && kostet(s, m.fam, quelle)) return { ok: false, grund: 'Keine Handgriffe mehr. Beende die Runde.' }
  if (quelle?.kind === 'kammer' && m.from === m.to) return verlege(s, quelle.id, m)
  const getippt = quelle?.kind === 'kammer' ? zelleAn(quelle, m.von) : null
  if (getippt && m.fam === 'uran' && feld(s, m.to)?.kind === 'lager' && getippt.wurf > 1) {
    return { ok: false, grund: `Dieses Uran zeigt ${getippt.wurf}. Nur Uran, das 1 zeigt, darf zurück ins Zwischenlager.` }
  }
  const p = pruefe(s, m.fam, m.from, m.to)
  if (p.max <= 0) return { ok: false, grund: p.grund }
  const k = begrenze(s, m)
  if (k <= 0) return { ok: false, grund: 'Da liegt nichts, was sich bewegen ließe.' }
  const next = cloneState(s)
  const text = fuehreAus(next, { ...m, n: k })
  return { ok: true, state: next, text }
}

/** Ein Handgriff innerhalb der Kammer: der angetippte Chip wechselt auf einen freien Platz. */
function verlege(s: GameState, kammerId: string, m: Move): Result & { text?: string } {
  const kammer = feld(s, kammerId) as Tile
  const z = zelleAn(kammer, m.von)
  if (m.von === undefined || m.nach === undefined || !z) return { ok: false, grund: 'Tippe erst den Chip in der Kammer an, dann den freien Platz.' }
  if (z.chip === 'schwarz') return { ok: false, grund: 'In die Kammer geht niemand hinein. Schwarze Chips bleiben dort.' }
  if (zelleAn(kammer, m.nach)) return { ok: false, grund: 'Der Platz ist belegt.' }
  const next = cloneState(s)
  const k = feld(next, kammerId) as Tile
  if (!umlagern(k, m.von, m.nach)) return { ok: false, grund: 'Der Platz ist belegt.' }
  next.angefasst = true
  if (s.mechanics.handgriffLimit) next.handgriffe -= 1
  return { ok: true, state: next, text: 'In der Kammer umgelegt.' }
}

/** Alle sinnvoll verschiedenen Züge. Für Bots und Tests. */
export function legalMoves(s: GameState): Move[] {
  const out: Move[] = []
  const leer = s.mechanics.handgriffLimit && s.handgriffe <= 0
  for (const from of s.tiles) {
    for (const g of griffe(s, from)) {
      if (leer && kostet(s, g.fam, from)) continue
      for (const to of s.tiles) {
        if (to === from) continue
        const p = pruefe(s, g.fam, from.id, to.id)
        if (p.max <= 0) continue
        const top = Math.min(g.max, p.max)
        for (let k = 1; k <= top; k++) out.push({ fam: g.fam, from: from.id, to: to.id, n: k })
      }
    }
  }
  return out
}

export { plaetze, gleicheWuerfe }
