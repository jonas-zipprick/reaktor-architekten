import {
  add, alle, amNetz, bedarfJetzt, cloneState, dampf, eins, feld, freiWasser, heil, karteZahl, kaputt, n, plaetze, wasser,
} from './anlage.ts'
import { giesse, trenne } from './moves.ts'
import { nextInt, shuffled } from './rng.ts'
import type { Chip, Flow, GameState, LogEntry, Step, Tile } from './types.ts'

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
  pumpenStehen: boolean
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
    l.treffer.add(t.id)
    sag(l, `${t.name} platzt. Zwei schwarze Chips fliegen in die Dampftrommel.`, 'schlimm')
    merke(l, `${t.name} platzt mit vollem Druck.`)
    s.stats.ueberdruck += 1
    schaden(l, eins(s, 'trommel'), 2)
    return passt
  }
  add(t, 'schwarz', passt)
  s.stats.schwarz += passt
  l.treffer.add(t.id)
  const platz = heil(s, t)
  if (t.kind === 'kondensator' || t.kind === 'becken' || t.kind === 'tauscher') {
    const zuviel = wasser(t) - platz
    if (zuviel > 0) giesse(s, t, eins(s, 'fluss'), zuviel)
  } else if (t.kind === 'stab') {
    const zuviel = n(t, 'uran') - platz
    if (zuviel > 0) add(t, 'uran', -zuviel)
  } else if (t.kind === 'trommel') {
    let zuviel = dampf(t) - platz
    while (zuviel-- > 0) add(t, n(t, 'strahldampf') > 0 ? 'strahldampf' : 'dampf', -1)
  } else if (t.kind === 'generator' && platz <= 0 && amNetz(s)) {
    trenne(s)
    sag(l, 'Der Generator ist hin. Das Werk hängt nicht mehr am Netz.', 'schlimm')
  }
  if (platz <= 0 && t.kind !== 'endlager' && t.kind !== 'filter') merke(l, `${t.name} fällt aus.`)
  return passt
}

/** Dampf wird Wasser, solange ein Kondensator Platz hat. Der Rest ist verloren. */
function kondensiere(l: Lauf, von: string, sorte: 'dampf' | 'strahldampf', k: number): void {
  const s = l.s
  let rest = k
  for (const kond of alle(s, 'kondensator')) {
    const passt = Math.min(rest, freiWasser(s, kond))
    if (passt <= 0) continue
    add(kond, sorte === 'strahldampf' ? 'strahl' : 'wasser', passt)
    fliesse(l, von, kond.id, sorte, passt)
    rest -= passt
  }
  if (rest > 0) {
    l.verlust += rest
    ablassen(l, von, sorte, rest)
  }
}

function ablassen(l: Lauf, von: string, sorte: 'dampf' | 'strahldampf', k: number): void {
  if (k <= 0) return
  const fluss = eins(l.s, 'fluss')
  if (sorte === 'strahldampf' && l.s.mechanics.strahlung) add(fluss, 'gruen', k)
  fliesse(l, von, fluss.id, sorte, k)
}

function pumpen(l: Lauf): void {
  const s = l.s
  if (l.pumpenStehen) return
  for (const pumpe of alle(s, 'pumpe')) {
    const kraft = heil(s, pumpe)
    let bewegt = 0
    let stein = 0
    for (let i = 0; i < kraft; i++) {
      const heiss = alle(s, 'kammer').filter((k) => n(k, 'uran') > 0 || n(k, 'waerme') > 0)
      if (heiss.length === 0) break
      const ziele = [...alle(s, 'tauscher').filter((t) => !kaputt(s, t)), ...heiss].filter((t) => freiWasser(s, t) > 0)
      if (ziele.length === 0) break
      const ziel = ziele.reduce((a, b) => (wasser(b) < wasser(a) ? b : a))
      const quellen = [...alle(s, 'kondensator'), ...alle(s, 'becken')].filter((q) => wasser(q) > 0)
      const quelle = quellen.find((q) => wasser(q) > n(q, 'schmutz')) ?? quellen[0]
      if (!quelle) break
      stein += giesse(s, quelle, ziel, 1).stein
      fliesse(l, quelle.id, ziel.id, 'wasser', 1)
      bewegt++
    }
    if (bewegt > 0) {
      sag(l, `${pumpe.name}: ${bewegt} Wasser.`)
      s.stats.nutzung.pumpe = (s.stats.nutzung.pumpe ?? 0) + 1
    } else if (kraft > 0 && alle(s, 'kammer').some((k) => n(k, 'uran') > 0 && wasser(k) === 0)) {
      sag(l, `${pumpe.name} pumpt Luft. Kein Wasser im Kreislauf.`, 'warn')
    }
    if (stein > 0) sag(l, `Kesselstein: ${plural(stein, 'schwarzer Chip', 'schwarze Chips')}.`, 'warn')
  }
  schritt(l, 'Wasser')
}

function dampfPhase(l: Lauf): void {
  const s = l.s
  const trommel = eins(s, 'trommel')
  const turbine = eins(s, 'turbine')
  const generator = eins(s, 'generator')
  const netz = eins(s, 'netz')
  const d = dampf(trommel)
  const steht = kaputt(s, turbine)
  if (steht) {
    if (d > 0) sag(l, 'Die Turbine ist kaputt. Der Dampf staut sich in der Trommel.', 'schlimm')
    turbine.chips.dreh = 0
    if (amNetz(s)) {
      trenne(s)
      sag(l, 'Ohne Turbine kein Netz.', 'schlimm')
    }
  } else if (d > 0) {
    const sauber = n(trommel, 'dampf')
    const strahlend = n(trommel, 'strahldampf')
    trommel.chips.dampf = 0
    trommel.chips.strahldampf = 0
    fliesse(l, trommel.id, turbine.id, strahlend > 0 ? 'strahldampf' : 'dampf', d)
    const zuviel = d - heil(s, turbine)
    if (amNetz(s)) {
      l.strom = Math.min(d, heil(s, generator))
      fliesse(l, turbine.id, netz.id, 'strom', l.strom)
      sag(l, `${d} Dampf, ${l.strom} Strom.`, 'gut')
      if (l.strom < d) sag(l, `Der Generator schafft nur ${l.strom}. ${d - l.strom} Dampf umsonst.`, 'warn')
    } else {
      const neu = n(turbine, 'dreh') + d
      turbine.chips.dreh = Math.min(s.balance.maxDrehzahl, neu)
      sag(l, `Turbine dreht hoch auf ${turbine.chips.dreh}.`)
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
        sag(l, `${d} Dampf auf ${d - zuviel} Plätzen: Die Turbine nimmt ${plural(k, 'schwarzen Chip', 'schwarze Chips')}.`, 'schlimm')
        merke(l, `Zu viel Dampf für die Turbine.`)
      }
    }
    kondensiere(l, turbine.id, 'strahldampf', strahlend)
    kondensiere(l, turbine.id, 'dampf', sauber)
  } else if (!amNetz(s) && n(turbine, 'dreh') > 0) {
    add(turbine, 'dreh', -s.balance.auslauf)
    sag(l, `Kein Dampf. Die Turbine läuft aus auf ${n(turbine, 'dreh')}.`)
  } else if (amNetz(s)) {
    sag(l, 'Kein Dampf, kein Strom.', 'warn')
  }
  for (const b of [...alle(s, 'bypass'), ...alle(s, 'entgaser')]) {
    for (const sorte of ['strahldampf', 'dampf'] as const) {
      const k = n(b, sorte)
      if (k > 0) {
        b.chips[sorte] = 0
        kondensiere(l, b.id, sorte, k)
      }
    }
  }
  for (const v of alle(s, 'sicherheit')) blaseAb(l, v)
  for (const k of alle(s, 'kuehlturm')) k.chips.waerme = 0
  for (const b of alle(s, 'bremse')) b.chips.dreh = 0
  if (l.verlust > 0) sag(l, alle(s, 'kondensator').length > 0 ? `Kein Platz im Kondensator: ${l.verlust} Dampf verloren.` : `Kein Kondensator geliefert: ${l.verlust} Dampf verloren.`, 'warn')
  schritt(l, 'Dampf')
}

function blaseAb(l: Lauf, v: Tile): void {
  for (const sorte of ['strahldampf', 'dampf'] as const) {
    const k = n(v, sorte)
    if (k > 0) {
      v.chips[sorte] = 0
      ablassen(l, v.id, sorte, k)
    }
  }
}

function kern(l: Lauf): string | null {
  const s = l.s
  const trommel = eins(s, 'trommel')
  const kammern = alle(s, 'kammer')
  const erzeugt = new Map<string, number>()
  for (const k of kammern) {
    const uran = n(k, 'uran')
    if (uran === 0) continue
    const xenon = s.mechanics.xenon ? n(k, 'xenon') : 0
    let w = Math.max(0, uran - xenon)
    if (s.mechanics.trockenlauf && wasser(k) === 0 && w > 0) {
      w += s.balance.trockenWaerme
      sag(l, `${k.name} läuft trocken und wird schneller.`, 'schlimm')
      merke(l, `${k.name} läuft trocken.`)
      l.treffer.add(k.id)
    }
    add(k, 'waerme', w)
    erzeugt.set(k.id, w)
    if (xenon > 0) k.chips.xenon = uran >= 3 ? 0 : xenon - 1
  }
  const zuTrommel: { von: string; sorte: 'dampf' | 'strahldampf'; k: number }[] = []
  const trommelKaputt = kaputt(s, trommel)
  if (!trommelKaputt) {
    for (const t of alle(s, 'tauscher')) {
      let kraft = Math.min(heil(s, t), wasser(t))
      let sauber = 0
      let strahlend = 0
      let stein = 0
      while (kraft-- > 0) {
        const heiss = kammern.reduce((a, b) => (n(b, 'waerme') > n(a, 'waerme') ? b : a))
        if (n(heiss, 'waerme') <= 0) break
        add(heiss, 'waerme', -1)
        fliesse(l, heiss.id, t.id, 'waerme', 1)
        const sorte: Chip = n(t, 'wasser') > 0 ? 'wasser' : n(t, 'strahl') > 0 ? 'strahl' : 'schmutz'
        add(t, sorte, -1)
        if (sorte === 'strahl') strahlend++
        else sauber++
        if (sorte === 'schmutz') stein++
      }
      if (sauber > 0) zuTrommel.push({ von: t.id, sorte: 'dampf', k: sauber })
      if (strahlend > 0) zuTrommel.push({ von: t.id, sorte: 'strahldampf', k: strahlend })
      if (sauber + strahlend > 0) s.stats.nutzung.tauscher = (s.stats.nutzung.tauscher ?? 0) + 1
      if (stein > 0) schaden(l, t, stein)
    }
    for (const k of kammern) {
      const m = Math.min(n(k, 'waerme'), wasser(k))
      if (m <= 0) continue
      add(k, 'waerme', -m)
      let rest = m
      for (const sorte of ['strahl', 'wasser', 'schmutz'] as const) {
        const nimm = Math.min(rest, n(k, sorte))
        add(k, sorte, -nimm)
        rest -= nimm
      }
      zuTrommel.push({ von: k.id, sorte: s.mechanics.strahlung ? 'strahldampf' : 'dampf', k: m })
    }
  } else if (kammern.some((k) => n(k, 'waerme') > 0)) {
    sag(l, 'Die Trommel ist kaputt. Die Wärme bleibt in der Kammer.', 'schlimm')
  }
  const menge = zuTrommel.reduce((a, z) => a + z.k, 0)
  if (menge > 0) sag(l, `${menge} Dampf steigt in die Trommel.`)
  let rissig = 0
  for (const z of zuTrommel) {
    const passt = Math.min(z.k, Math.max(0, heil(s, trommel) - dampf(trommel)))
    add(trommel, z.sorte, passt)
    fliesse(l, z.von, trommel.id, z.sorte, passt)
    let rest = z.k - passt
    for (const v of alle(s, 'sicherheit')) {
      const ab = Math.min(rest, Math.max(0, heil(s, v) - dampf(v)))
      if (ab <= 0) continue
      add(v, z.sorte, ab)
      fliesse(l, z.von, v.id, z.sorte, ab)
      rest -= ab
      s.stats.nutzung.sicherheit = (s.stats.nutzung.sicherheit ?? 0) + 1
      sag(l, `${v.name} bläst ${ab} Dampf ab.`, 'warn')
    }
    rissig += rest
  }
  if (rissig > 0) {
    ablassen(l, trommel.id, 'strahldampf', rissig)
    schaden(l, trommel, 1)
    s.stats.ueberdruck += 1
    sag(l, `Die Trommel ist zu klein: ${rissig} Dampf weg, 1 schwarzer Chip.`, 'schlimm')
    merke(l, 'Die Dampftrommel läuft über.')
  }
  for (const v of alle(s, 'sicherheit')) blaseAb(l, v)
  if (s.mechanics.strahlung) {
    for (const k of kammern) {
      if (n(k, 'uran') > 0) {
        const rein = n(k, 'wasser')
        k.chips.wasser = 0
        add(k, 'strahl', rein)
      }
    }
  }
  let geschmolzen: string | null = null
  for (const k of kammern) {
    const heiss = n(k, 'waerme')
    if (heiss === 0) continue
    const platz = heil(s, k)
    if (heiss > platz) {
      geschmolzen = geschmolzen ?? k.id
      l.treffer.add(k.id)
      sag(l, `${k.name}: ${heiss} Wärme auf ${platz} Plätzen.`, 'schlimm')
      merke(l, `${k.name} hat ${n(k, 'uran')} Uran, ${heiss} Wärme und ${platz === 0 ? 'keinen Platz mehr' : plural(platz, 'freien Platz', 'freie Plätze')}.`)
    } else if (erzeugt.has(k.id) || heiss > 0) {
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
      else if (s.mechanics.befehl) {
        const k = alle(s, 'kammer').reduce((a, b) => (n(b, 'uran') < n(a, 'uran') ? b : a))
        const fehlt = s.balance.volleLadung - n(k, 'uran')
        if (fehlt > 0) {
          add(k, 'uran', fehlt)
          fliesse(l, eins(s, 'lager').id, k.id, 'uran', fehlt)
          l.treffer.add(k.id)
          sag(l, `Das Ministerium ruft an: ${k.name} wird voll geladen. Sofort.`, 'schlimm')
        }
      }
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
  for (let i = 0; i < s.balance.flussAbtrieb; i++) {
    if (n(fluss, 'gruen') >= n(fluss, 'schwarz') && n(fluss, 'gruen') > 0) add(fluss, 'gruen', -1)
    else if (n(fluss, 'schwarz') > 0) add(fluss, 'schwarz', -1)
  }
  schritt(l, 'Netz')
}

export function mischeVerschleiss(s: GameState): void {
  const karten = s.tiles.filter((t) => t.kind !== 'fluss' && t.kind !== 'lager' && t.kind !== 'netz').map((t) => t.id)
  for (let i = 0; i < s.balance.abbrandKarten; i++) karten.push('abbrand')
  for (let i = 0; i < s.balance.ruheKarten; i++) karten.push('ruhe')
  for (let i = 0; i < s.balance.stillstandKarten; i++) karten.push('stillstand')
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
  pumpe: 'Das Lager singt.',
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
      if (zahl > 0) {
        zahl -= 1
        sag(l, `${e.name}: eine Verschleißkarte gespart.`, 'gut')
      }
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
    if (karte === 'stillstand') {
      l.pumpenStehen = true
      for (const p of alle(s, 'pumpe')) l.treffer.add(p.id)
      sag(l, alle(s, 'pumpe').length > 0 ? 'Sicherung durchgebrannt: Alle Pumpen stehen diese Runde.' : 'Sicherung durchgebrannt. Es hing nichts dran.', alle(s, 'pumpe').length > 0 ? 'schlimm' : 'info')
      merke(l, 'Die Pumpen stehen eine Runde still.')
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
        for (const k of alle(s, 'kammer')) {
          if (n(k, 'uran') > 0) {
            add(k, 'uran', -1)
            weg++
            l.treffer.add(k.id)
          }
        }
      }
      sag(l, weg > 0 ? 'Abbrand: Jede laufende Kammer verliert 1 Uran.' : 'Abbrand, aber es brennt nichts.')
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
    pumpenStehen: false,
  }
  const s = l.s
  if (mitVerschleiss) verschleiss(l)
  pumpen(l)
  dampfPhase(l)
  const geschmolzen = kern(l)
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
