import {
  abdampf, add, alle, amNetz, bedarfJetzt, cloneState, dampf, eins, feld, frisch, heil, karteZahl, kaputt, n, naechsteKritikalitaet, plaetze, uranAuf, uranInKammern, wasser,
} from './anlage.ts'
import { giesse, trenne } from './moves.ts'
import { nextInt, shuffled } from './rng.ts'
import type { Chip, Flow, GameState, LogEntry, Step, Tile } from './types.ts'
import { frischerDampf, kuehlungFertig, legeDampfChip, nimmDampfChip, nimmWasserChip, wuerfleWasser } from './wasser.ts'

type Ton = LogEntry['ton']

interface Lauf {
  s: GameState
  /** Ohne Schritte und Protokoll, für Bots. */
  leise: boolean
  /** Ohne Verschleiß, für die Vorschau. */
  vorschau: boolean
  steps: Step[]
  zeilen: Step['zeilen']
  flows: Flow[]
  treffer: Set<string>
  strom: number
  bedarf: number
  verlust: number
  stillgelegt: boolean
  /** Abbrand hebt den Balken zusätzlich. */
  abbrand: number
}

const plural = (k: number, ein: string, viele: string) => `${k} ${k === 1 ? ein : viele}`

function sag(l: Lauf, text: string, ton: Ton = 'info'): void {
  if (l.leise) return
  l.zeilen.push({ text, ton })
  l.s.log.push({ runde: l.s.runde, text, ton })
}

function merke(l: Lauf, text: string): void {
  if (l.leise || l.vorschau) return
  l.s.kette.push(`Runde ${l.s.runde}: ${text}`)
  if (l.s.kette.length > 40) l.s.kette.splice(0, l.s.kette.length - 40)
}

function fliesse(l: Lauf, from: string, to: string, chip: Flow['chip'], k: number): void {
  if (l.leise || k <= 0) return
  const alt = l.flows.find((f) => f.from === from && f.to === to && f.chip === chip)
  if (alt) alt.n += k
  else l.flows.push({ from, to, chip, n: k })
}

function schritt(l: Lauf, titel: string): void {
  if (!l.leise && (l.zeilen.length > 0 || l.flows.length > 0 || l.treffer.size > 0)) {
    l.steps.push({ titel, zeilen: l.zeilen, flows: l.flows, treffer: [...l.treffer], nachher: cloneState(l.s) })
  }
  l.zeilen = []
  l.flows = []
  l.treffer = new Set()
}

/** Legt schwarze Chips auf ein Feld. Was keinen Platz mehr hat, wird verdrängt. */
function schaden(l: Lauf, t: Tile, k: number): number {
  const s = l.s
  const passt = Math.min(k, heil(s, t))
  if (passt <= 0) return 0
  if (t.kind === 'druck' && dampf(t) > heil(s, t) - passt) {
    t.chips.schwarz = plaetze(s, t)
    t.chips.dampf = 0
    t.chips.strahldampf = 0
    t.dampfWurf = []
    l.treffer.add(t.id)
    const ziel = alle(s, 'trommel').find((t) => !kaputt(s, t)) ?? eins(s, 'turbine')
    sag(l, `${t.name} platzt. Zwei schwarze Chips fliegen ${ziel.kind === 'trommel' ? 'in die Dampftrommel' : 'auf die Turbine'}.`, 'schlimm')
    merke(l, `${t.name} platzt mit vollem Druck.`)
    s.stats.ueberdruck += 1
    schaden(l, ziel, 2)
    return passt
  }
  add(t, 'schwarz', passt)
  s.stats.schwarz += passt
  l.treffer.add(t.id)
  const platz = heil(s, t)
  if (t.kind === 'kondensator' || t.kind === 'becken') {
    const zuviel = wasser(t) - platz
    if (zuviel > 0) giesse(s, t, eins(s, 'fluss'), zuviel)
  } else if (t.kind === 'stab') {
    const zuviel = n(t, 'absorption') - platz
    if (zuviel > 0) add(t, 'absorption', -zuviel)
  } else if (t.kind === 'trommel' || t.kind === 'turbine') {
    let zuviel = dampf(t) - platz
    while (zuviel-- > 0) {
      const sorte = n(t, 'strahlabdampf') > 0 ? 'strahlabdampf' : n(t, 'abdampf') > 0 ? 'abdampf' : n(t, 'strahldampf') > 0 ? 'strahldampf' : 'dampf'
      nimmDampfChip(t, sorte)
    }
  } else if (t.kind === 'tauscher') {
    let zuviel = wasser(t) + dampf(t) + n(t, 'waerme') - platz
    while (zuviel-- > 0) {
      if (n(t, 'waerme') > 0) add(t, 'waerme', -1)
      else if (wasser(t) > 0) nimmWasserChip(t, n(t, 'wasser') > 0 ? 'wasser' : n(t, 'strahl') > 0 ? 'strahl' : 'schmutz')
      else nimmDampfChip(t, n(t, 'strahldampf') > 0 ? 'strahldampf' : 'dampf')
    }
  } else if (t.kind === 'generator' && platz <= 0 && amNetz(s)) {
    trenne(s)
    sag(l, 'Der Generator ist hin. Das Werk hängt nicht mehr am Netz.', 'schlimm')
  }
  if (platz <= 0 && t.kind !== 'endlager' && t.kind !== 'filter') merke(l, `${t.name} fällt aus.`)
  return passt
}

function dampfPhase(l: Lauf): void {
  const s = l.s
  const trommel = alle(s, 'trommel')[0]
  const turbine = eins(s, 'turbine')
  const generator = eins(s, 'generator')
  const netz = eins(s, 'netz')
  const d = frisch(turbine)
  const steht = kaputt(s, turbine)
  if (trommel && dampf(trommel) > 0) sag(l, `${dampf(trommel)} Dampf ${dampf(trommel) === 1 ? 'bleibt' : 'bleiben'} in der Trommel. Trag ihn selbst zur Turbine oder am Bypass vorbei.`)
  if (abdampf(turbine) > 0) sag(l, `${abdampf(turbine)} Abdampf ${abdampf(turbine) === 1 ? 'liegt' : 'liegen'} auf der Turbine. Trag ihn selbst zum Kondensator oder in den Fluss.`)
  if (steht) {
    if (d > 0) sag(l, 'Die Turbine ist kaputt. Der Dampf bleibt liegen.', 'schlimm')
    turbine.chips.dreh = 0
    if (amNetz(s)) {
      trenne(s)
      sag(l, 'Ohne Turbine kein Netz.', 'schlimm')
    }
  } else if (d > 0) {
    const sauber = n(turbine, 'dampf')
    const strahlend = n(turbine, 'strahldampf')
    turbine.chips.dampf = 0
    turbine.chips.strahldampf = 0
    turbine.dampfWurf = []
    add(turbine, 'abdampf', sauber)
    add(turbine, 'strahlabdampf', strahlend)
    const zuviel = dampf(turbine) - heil(s, turbine)
    if (amNetz(s)) {
      l.strom = Math.min(d, heil(s, generator))
      fliesse(l, turbine.id, netz.id, 'strom', l.strom)
      sag(l, `${d} Dampf, ${l.strom} Strom. Der Abdampf bleibt auf der Turbine.`, 'gut')
      if (l.strom < d) sag(l, `Der Generator schafft nur ${l.strom}. ${d - l.strom} Dampf umsonst.`, 'warn')
    } else {
      const neu = n(turbine, 'dreh') + d
      turbine.chips.dreh = Math.min(s.balance.maxDrehzahl, neu)
      sag(l, `Turbine dreht hoch auf ${turbine.chips.dreh}. Der Abdampf bleibt liegen.`)
      const drueber = turbine.chips.dreh - s.balance.sicherBisDrehzahl
      if (s.mechanics.ueberdrehzahl && drueber > 0) {
        const k = schaden(l, turbine, drueber)
        s.stats.ueberdrehzahl += 1
        sag(l, `Überdrehzahl: ${plural(k, 'schwarzer Chip', 'schwarze Chips')} auf der Turbine.`, 'schlimm')
        merke(l, `Die Turbine dreht auf ${turbine.chips.dreh}.`)
      }
    }
    if (zuviel > 0) {
      const k = schaden(l, turbine, zuviel)
      s.stats.ueberdruck += 1
      if (k > 0) {
        sag(l, `${dampf(turbine)} Dampf auf zu wenig Plätzen: Die Turbine nimmt ${plural(k, 'schwarzen Chip', 'schwarze Chips')}.`, 'schlimm')
        merke(l, `Zu viel Dampf für die Turbine.`)
      }
    }
  } else if (!amNetz(s) && n(turbine, 'dreh') > 0) {
    add(turbine, 'dreh', -s.balance.auslauf)
    sag(l, `Kein frischer Dampf. Die Turbine läuft aus auf ${n(turbine, 'dreh')}.`)
  } else if (amNetz(s)) {
    sag(l, 'Kein frischer Dampf, kein Strom.', 'warn')
  }
  schritt(l, 'Dampf')
}

function legeHitze(s: GameState, hitze: number): void {
  const kammern = alle(s, 'kammer')
  if (kammern.length === 0) return
  const basis = Math.floor(hitze / kammern.length)
  let rest = hitze - basis * kammern.length
  for (const k of kammern) {
    k.chips.waerme = basis + (rest > 0 ? 1 : 0)
    if (rest > 0) rest--
  }
}

function kern(l: Lauf, extra = 0): string | null {
  const s = l.s
  const trommel = alle(s, 'trommel')[0]
  const kammern = alle(s, 'kammer')
  const vorher = s.kritikalitaet
  s.kritikalitaet = naechsteKritikalitaet(s, extra)
  legeHitze(s, s.kritikalitaet)
  if (uranInKammern(s) <= 0) {
    if (vorher > 0) sag(l, 'Kein Uran in der Kammer. Der Balken fällt auf 0.')
    else sag(l, 'Ohne Uran bleibt der Balken auf 0.')
  } else {
    const uran = uranInKammern(s)
    const abs = kammern.reduce((a, k) => a + n(k, 'absorption'), 0)
    sag(l, `Balken ${vorher} → ${s.kritikalitaet}: ${uran} Uran, ${abs} Absorption. Hitze ${s.kritikalitaet}.`, s.kritikalitaet > vorher ? 'warn' : 'info')
    for (const k of kammern) l.treffer.add(k.id)
  }
  let imTauscher = 0
  for (const t of alle(s, 'tauscher')) {
    if (kaputt(s, t)) continue
    const gewuerfelt = wuerfleWasser(s, t)
    if (gewuerfelt.dampf > 0) {
      imTauscher += gewuerfelt.dampf
      l.treffer.add(t.id)
      sag(l, `${t.name}: Wasser ${gewuerfelt.wuerfe.join(', ')}. ${gewuerfelt.dampf} wird sofort Dampf.`)
    } else if (gewuerfelt.fluessig > 0) sag(l, `${t.name}: Wasser ${gewuerfelt.wuerfe.join(', ')} bleibt flüssig.`)
    let kraft = Math.min(n(t, 'waerme'), wasser(t), Math.max(0, heil(s, t) - dampf(t)))
    let sauber = 0
    let strahlend = 0
    let stein = 0
    while (kraft-- > 0) {
      add(t, 'waerme', -1)
      const sorte: Chip = n(t, 'wasser') > 0 ? 'wasser' : n(t, 'strahl') > 0 ? 'strahl' : 'schmutz'
      nimmWasserChip(t, sorte)
      if (sorte === 'strahl') strahlend++
      else sauber++
      if (sorte === 'schmutz') stein++
    }
    if (sauber > 0) for (let i = 0; i < sauber; i++) legeDampfChip(t, 'dampf')
    if (strahlend > 0) for (let i = 0; i < strahlend; i++) legeDampfChip(t, 'strahldampf')
    imTauscher += sauber + strahlend
    if (sauber + strahlend > 0) {
      s.stats.nutzung.tauscher = (s.stats.nutzung.tauscher ?? 0) + 1
      l.treffer.add(t.id)
    }
    if (stein > 0) schaden(l, t, stein)
  }
  let inKammer = 0
  for (const k of kammern) {
    const gewuerfelt = wuerfleWasser(s, k)
    if (gewuerfelt.dampf > 0) {
      inKammer += gewuerfelt.dampf
      l.treffer.add(k.id)
      sag(l, `${k.name}: Wasser ${gewuerfelt.wuerfe.join(', ')}. ${gewuerfelt.dampf} wird sofort Dampf.`)
    } else if (gewuerfelt.fluessig > 0) sag(l, `${k.name}: Wasser ${gewuerfelt.wuerfe.join(', ')} bleibt flüssig.`)
    const kuehl = wasser(k) + frischerDampf(k)
    const m = Math.min(n(k, 'waerme'), kuehl)
    if (m > 0) {
      add(k, 'waerme', -m)
      const ausWasser = Math.min(wasser(k), m)
      let rest = ausWasser
      for (const sorte of ['strahl', 'wasser', 'schmutz'] as const) {
        const nimm = Math.min(rest, n(k, sorte))
        for (let i = 0; i < nimm; i++) nimmWasserChip(k, sorte)
        rest -= nimm
      }
      const dampfSorte = s.mechanics.strahlung ? 'strahldampf' : 'dampf'
      for (let i = 0; i < ausWasser; i++) legeDampfChip(k, dampfSorte)
      inKammer += ausWasser
      l.treffer.add(k.id)
    }
    kuehlungFertig(k)
  }
  if (inKammer > 0) sag(l, `${inKammer} Dampf ${inKammer === 1 ? 'liegt' : 'liegen'} in ${kammern.length === 1 ? 'der Kammer' : 'den Kammern'}. Trag ihn selbst zur Turbine.`)
  if (imTauscher > 0) sag(l, `${imTauscher} Dampf ${imTauscher === 1 ? 'liegt' : 'liegen'} im Wärmetauscher. Trag ihn selbst zur Turbine.`)
  if (trommel && kaputt(s, trommel) && kammern.some((k) => dampf(k) > 0)) {
    sag(l, 'Die Trommel ist kaputt. Den Dampf trägst du direkt zur Turbine.')
  }
  let geschmolzen: string | null = null
  for (const k of kammern) {
    const heiss = n(k, 'waerme')
    const platz = heil(s, k)
    if (platz <= 0) {
      geschmolzen = geschmolzen ?? k.id
      l.treffer.add(k.id)
      sag(l, `${k.name}: kein Wärmeplatz mehr frei.`, 'schlimm')
      merke(l, `${k.name} hat keinen freien Wärmeplatz mehr.`)
      continue
    }
    if (heiss === 0) continue
    if (heiss > platz) {
      geschmolzen = geschmolzen ?? k.id
      l.treffer.add(k.id)
      sag(l, `${k.name}: ${heiss} Wärme auf ${platz} Plätzen.`, 'schlimm')
      merke(l, `${k.name} hat ${uranAuf(k)} Uran, ${heiss} Wärme und ${platz === 0 ? 'keinen Platz mehr' : plural(platz, 'freien Platz', 'freie Plätze')}.`)
    } else {
      sag(l, `${k.name}: ${heiss} Wärme bleibt liegen, ${platz} passen.`, 'warn')
      if (heiss >= 2) merke(l, `Das Wasser reicht nicht. ${heiss} Wärme bleiben in ${k.name === 'Kammer' ? 'der Kammer' : k.name} liegen.`)
    }
  }
  schritt(l, geschmolzen ? 'Kernschmelze' : 'Kern')
  return geschmolzen
}

function netzPhase(l: Lauf): void {
  const s = l.s
  l.bedarf = bedarfJetzt(s)
  if (l.strom > 0) {
    const rubel = l.strom * s.balance.rubelProStrom * (s.doppelt ? 2 : 1)
    s.schichtkasse += rubel
    s.stats.strom += l.strom
    s.players[s.aktiv].strom += l.strom
    sag(l, `${l.strom} Strom: ${rubel} Rubel${s.doppelt ? ', Heldenzuschlag inklusive' : ''}.`, 'gut')
  }
  if (s.warAmNetz && s.mechanics.bedarf) {
    s.stats.bedarf += l.bedarf
    let diff = l.strom - l.bedarf
    if (s.exportRunde && diff > 0) {
      sag(l, `${diff} Überschuss geht in die DDR.`, 'gut')
      diff = 0
    }
    s.spannung += diff
    const g = s.balance.spannungsgrenze
    if (s.spannung > g) {
      s.spannung = 0
      s.stats.ueberspannung += 1
      const k = schaden(l, eins(s, 'generator'), s.balance.ueberspannungSchaden)
      trenne(s)
      l.treffer.add(eins(s, 'netz').id)
      sag(l, `Überspannung. Das Netz wirft euch raus, ${plural(k, 'schwarzer Chip', 'schwarze Chips')} auf dem Generator.`, 'schlimm')
      merke(l, `Überspannung, das Werk fliegt aus dem Netz.`)
    } else if (s.spannung < -g) {
      s.spannung = 0
      s.stats.blackout += 1
      s.schichtkasse -= s.balance.blackoutStrafe
      trenne(s)
      l.treffer.add(eins(s, 'netz').id)
      const max = s.balance.maxBlackouts
      sag(l, `Blackout Nummer ${s.stats.blackout}${max > 0 ? ` von ${max}` : ''}. ${s.balance.blackoutStrafe} Rubel Strafe, das Werk ist vom Netz.`, 'schlimm')
      merke(l, `Blackout Nummer ${s.stats.blackout}.`)
      if (max > 0 && s.stats.blackout >= max) l.stillgelegt = true
      else sag(l, 'Die Kammer lädt niemand für dich.', 'warn')
    } else {
      sag(l, `Bedarf ${l.bedarf}, geliefert ${l.strom}. Spannung ${s.spannung > 0 ? '+' : ''}${s.spannung}.`, Math.abs(s.spannung) >= g - 1 ? 'warn' : 'info')
      if (s.spannung === 0 && l.strom > 0) {
        s.schichtkasse += s.balance.punktlandung
        sag(l, `Punktlandung: ${s.balance.punktlandung} Rubel Prämie.`, 'gut')
      }
    }
  }
  const fluss = eins(s, 'fluss')
  const marken = n(fluss, 'gruen') + n(fluss, 'schwarz')
  const strafe = Math.floor(marken / Math.max(1, s.balance.flussStrafeJe))
  if (strafe > 0) {
    s.schichtkasse -= strafe
    s.stats.flussStrafen += strafe
    l.treffer.add(fluss.id)
    sag(l, `Der Fluss leuchtet auf: ${strafe} Rubel Umweltstrafe.`, 'warn')
  }
  schritt(l, 'Netz')
}

export function mischeVerschleiss(s: GameState): void {
  const karten = s.tiles.filter((t) => t.kind !== 'fluss' && t.kind !== 'lager' && t.kind !== 'netz').map((t) => t.id)
  for (let i = 0; i < s.balance.abbrandKarten; i++) karten.push('abbrand')
  for (let i = 0; i < s.balance.ruheKarten; i++) karten.push('ruhe')
  for (let i = 0; i < s.balance.zwischenfallKarten; i++) karten.push('zwischenfall')
  s.verschleissStapel = shuffled(s, karten)
}

const ROST: Partial<Record<Tile['kind'], string>> = {
  kammer: 'Ein Riss, haarfein. Der Prüfer hatte die Brille nicht dabei.',
  trommel: 'Eine Schweißnaht gibt nach.',
  turbine: 'Eine Schaufel fehlt. Sie wird nicht gesucht.',
  generator: 'Riecht nach Bakelit.',
  stab: 'Ein Stab klemmt auf halber Höhe.',
  kondensator: 'Ein Rohr tropft in die falsche Richtung.',
  becken: 'Das Becken hat einen Riss und jemand hat ihn überstrichen.',
  bypass: 'Das Ventil lässt sich nur noch raten.',
  druck: 'Das Manometer zeigt seit Dienstag denselben Wert.',
  kuehlturm: 'Ein Stück Turm liegt auf dem Parkplatz.',
  sicherheit: 'Festgerostet. Zur Sicherheit.',
  entgaser: 'Entgast jetzt den Flur.',
  filter: 'Im Filter lebt etwas.',
  werkstatt: 'Jemand hat den großen Schlüssel verliehen.',
  endlager: 'Ein Fass ist umgefallen. Es war das volle.',
  bremse: 'Der Bremsbelag war aus Pappe.',
  automatik: 'Die Automatik wurde von Hand überredet.',
  notaus: 'Der Knopf ist rot, das Kabel war kürzer.',
  tauscher: 'Primär und sekundär lernen sich kennen.',
}

function verschleiss(l: Lauf): void {
  const s = l.s
  let zahl = karteZahl(s)
  for (const e of alle(s, 'entgaser')) {
    const d = dampf(e)
    if (d > 0) {
      const sorte: 'dampf' | 'strahldampf' | 'abdampf' | 'strahlabdampf' = n(e, 'dampf') > 0 ? 'dampf' : n(e, 'strahldampf') > 0 ? 'strahldampf' : n(e, 'abdampf') > 0 ? 'abdampf' : 'strahlabdampf'
      nimmDampfChip(e, sorte)
      if (zahl > 0) {
        zahl -= 1
        sag(l, `${e.name}: eine Verschleißkarte gespart. Der Dampf ist verbraucht.`, 'gut')
      } else sag(l, `${e.name}: Der Dampf ist verbraucht.`)
    }
  }
  if (s.verschleissFrei) {
    if (zahl > 0) sag(l, 'Unbedenklich bescheinigt: kein Verschleiß.', 'gut')
    zahl = 0
  }
  for (let i = 0; i < zahl; i++) {
    if (s.verschleissStapel.length === 0) {
      mischeVerschleiss(s)
      s.verschleissStufe += 1
      sag(l, `Verschleißstapel neu gemischt. Ab jetzt ${karteZahl(s)} Karten je Runde.`, 'warn')
      merke(l, `Die Anlage altert, Stufe ${s.verschleissStufe}.`)
    }
    const karte = s.verschleissStapel.pop() as string
    if (karte === 'ruhe') {
      sag(l, 'Eine ruhige Nacht. Nichts ist abgefallen.', 'gut')
      continue
    }
    if (karte === 'zwischenfall') {
      zahl = Math.min(zahl + 2, i + 1 + 4)
      sag(l, 'Zwischenfall. Zwei weitere Karten.', 'schlimm')
      continue
    }
    if (karte === 'abbrand') {
      let weg = 0
      if (s.mechanics.abbrand) {
        if (uranInKammern(s) > 0) {
          weg = 1
          l.abbrand += 1
          for (const k of alle(s, 'kammer')) if (n(k, 'uran') > 0) l.treffer.add(k.id)
        }
      }
      sag(l, weg > 0 ? 'Abbrand: Der Balken steigt um 1 zusätzlich.' : 'Abbrand, aber es brennt nichts.')
      continue
    }
    const t = feld(s, karte)
    if (!t) continue
    const k = schaden(l, t, 1)
    if (k > 0) {
      const hin = kaputt(s, t) && t.kind !== 'endlager' && t.kind !== 'filter'
      sag(l, `${t.name}: ${hin ? (t.kind === 'kammer' ? 'kein heiler Platz mehr. ' : 'kaputt. ') : ''}${ROST[t.kind] ?? 'Rost.'}`, hin ? 'schlimm' : 'warn')
    } else sag(l, `${t.name}: noch kaputter geht nicht.`)
  }
  schritt(l, 'Verschleiß')
}

export interface RundenErgebnis {
  state: GameState
  steps: Step[]
  strom: number
  bedarf: number
  geschmolzen: string | null
  stillgelegt: boolean
}

/** Rechnet die Anlage einmal durch. Legt danach den nächsten Bedarf auf, aber keine Handgriffe. */
export function anlageLaeuft(start: GameState, art: 'echt' | 'vorschau' | 'leise' = 'echt', mitVerschleiss = art === 'echt'): RundenErgebnis {
  const l: Lauf = {
    s: cloneState(start),
    leise: art === 'leise',
    vorschau: art !== 'echt',
    steps: [],
    zeilen: [],
    flows: [],
    treffer: new Set(),
    strom: 0,
    bedarf: 0,
    verlust: 0,
    stillgelegt: false,
    abbrand: 0,
  }
  const s = l.s
  if (mitVerschleiss) verschleiss(l)
  dampfPhase(l)
  const geschmolzen = kern(l, l.abbrand)
  if (!geschmolzen) netzPhase(l)
  s.verschleissFrei = false
  s.exportRunde = false
  s.doppelt = false
  s.bedarfKorrektur = 0
  s.bedarf.shift()
  while (s.bedarf.length < 2) zieheBedarf(s)
  return { state: s, steps: l.steps, strom: l.strom, bedarf: l.bedarf, geschmolzen, stillgelegt: l.stillgelegt }
}

export function zieheBedarf(s: GameState): void {
  if (s.bedarfStapel.length === 0) {
    s.bedarfStapel = shuffled(s, s.balance.bedarfKarten)
    if (s.bedarf.length > 0) s.bedarfStufe += 1
  }
  s.bedarf.push(s.bedarfStapel.pop() as number)
}

export { nextInt }
