import {
  abdampf, add, alle, amNetz, bedarfJetzt, cloneState, dampf, eins, frisch, heil, kaputt, koppelSchwelle, n, plaetze, uranAuf, wasser,
} from './anlage.ts'
import { heizeKammer } from './gitter.ts'
import { giesse, trenne } from './moves.ts'
import { nextInt, shuffled } from './rng.ts'
import type { Flow, GameState, LogEntry, Step, Tile } from './types.ts'
import { frischZuAbdampf, hebeMitHitze, kuehleImKondensator, nimmDampfChip, nimmWasserChip } from './wasser.ts'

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
    let zuviel = wasser(t) + dampf(t) - platz
    while (zuviel > 0 && dampf(t) > 0) {
      const strahlend = n(t, 'strahlabdampf') > 0
      nimmDampfChip(t, strahlend ? 'strahlabdampf' : 'abdampf')
      if (strahlend && s.mechanics.strahlung) add(eins(s, 'fluss'), 'gruen', 1)
      zuviel--
    }
    if (zuviel > 0) giesse(s, t, eins(s, 'fluss'), zuviel)
  } else if (t.kind === 'stab') {
    const zuviel = n(t, 'absorption') - platz
    if (zuviel > 0) add(t, 'absorption', -zuviel)
  } else if (t.kind === 'trommel' || t.kind === 'turbine') {
    let zuviel = dampf(t) + (t.kind === 'turbine' ? wasser(t) : 0) - platz
    while (zuviel-- > 0) {
      if (t.kind === 'turbine' && wasser(t) > 0) nimmWasserChip(t, n(t, 'strahl') > 0 ? 'strahl' : n(t, 'wasser') > 0 ? 'wasser' : 'schmutz')
      else {
        const sorte = n(t, 'strahlabdampf') > 0 ? 'strahlabdampf' : n(t, 'abdampf') > 0 ? 'abdampf' : n(t, 'strahldampf') > 0 ? 'strahldampf' : 'dampf'
        nimmDampfChip(t, sorte)
      }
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
  const netz = eins(s, 'netz')
  const d = frisch(turbine)
  const steht = kaputt(s, turbine)
  if (trommel && dampf(trommel) > 0) sag(l, `${dampf(trommel)} Dampf ${dampf(trommel) === 1 ? 'bleibt' : 'bleiben'} in der Trommel. Trag ihn selbst zur Turbine oder am Bypass vorbei.`)
  if (wasser(turbine) > 0) sag(l, `${wasser(turbine)} Wasser ${wasser(turbine) === 1 ? 'liegt' : 'liegen'} auf der Turbine. Der Würfel zeigt 1. Trag es selbst fort.`)
  if (abdampf(turbine) > 0) sag(l, `${abdampf(turbine)} Dampf ${abdampf(turbine) === 1 ? 'zeigt' : 'zeigen'} noch mehr als 1. Trag ihn zum Kondensator oder in den Fluss.`)
  if (steht) {
    if (d > 0) sag(l, 'Die Turbine ist kaputt. Der Dampf bleibt liegen.', 'schlimm')
    turbine.chips.dreh = 0
    if (amNetz(s)) {
      trenne(s)
      sag(l, 'Ohne Turbine keine Kopplung.', 'schlimm')
    }
  } else if (d > 0) {
    frischZuAbdampf(turbine)
    const zuviel = dampf(turbine) - heil(s, turbine)
    turbine.chips.dreh = Math.min(s.balance.maxDrehzahl, n(turbine, 'dreh') + d)
    if (n(turbine, 'dreh') >= koppelSchwelle(s)) s.achtErreicht = true
    sag(l, `Turbine dreht hoch auf ${turbine.chips.dreh}. Der Würfel zeigt 1 weniger und ist wieder Wasser.`)
    const drueber = turbine.chips.dreh - s.balance.sicherBisDrehzahl
    if (s.mechanics.ueberdrehzahl && drueber > 0) {
      const k = schaden(l, turbine, drueber)
      s.stats.ueberdrehzahl += 1
      sag(l, `Überdrehzahl: ${plural(k, 'schwarzer Chip', 'schwarze Chips')} auf der Turbine.`, 'schlimm')
      merke(l, `Die Turbine dreht auf ${turbine.chips.dreh}.`)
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
    sag(l, 'Kein frischer Dampf. Die Drehzahl bleibt, bis du Elektrizitätschips nimmst.')
  }
  l.strom = n(netz, 'strom')
  if (l.strom > 0) {
    fliesse(l, turbine.id, netz.id, 'strom', l.strom)
    sag(l, `${l.strom} Elektrizitätschip${l.strom === 1 ? '' : 's'} ${l.strom === 1 ? 'liegt' : 'liegen'} im Netz.`)
  }
  schritt(l, 'Dampf')
}

function kondensatorPhase(l: Lauf): void {
  const s = l.s
  for (const kond of alle(s, 'kondensator')) {
    if (dampf(kond) <= 0 || kaputt(s, kond)) continue
    const { wasser: nass, dampf: rest } = kuehleImKondensator(kond)
    l.treffer.add(kond.id)
    if (nass > 0) sag(l, `${kond.name}: ${nass} Dampf ${nass === 1 ? 'zeigt' : 'zeigen'} 1 weniger und ${nass === 1 ? 'ist' : 'sind'} wieder Wasser.`)
    if (rest.length > 0) sag(l, `${kond.name}: ${rest.length} Dampf ${rest.length === 1 ? 'zeigt' : 'zeigen'} 1 weniger, jetzt ${rest.join(', ')}. Nächste Runde wieder.`)
  }
  schritt(l, 'Kondensator')
}

function kern(l: Lauf): string | null {
  const s = l.s
  const trommel = alle(s, 'trommel')[0]
  const kammern = alle(s, 'kammer')
  let geschmolzen: string | null = null
  let inKammer = 0
  for (const k of kammern) {
    const uran = (k.uranWurf ?? []).slice()
    const e = heizeKammer(s, k)
    inKammer += e.dampf
    if (uran.length > 0) sag(l, `${k.name}: Uran ${uran.join(', ')} hebt jeden Wasserwürfel daneben um seine Augenzahl.`)
    if (e.uranHoch.length > 0) {
      l.treffer.add(k.id)
      sag(l, `${plural(e.uranHoch.length, 'Uran liegt', 'Uran liegen')} neben Uran und ${e.uranHoch.length === 1 ? 'steigt' : 'steigen'} auf ${e.uranHoch.join(', ')}.`, 'warn')
    }
    if (e.uranAufEins > 0) sag(l, `${plural(e.uranAufEins, 'Uran wurde', 'Uran wurden')} nicht gehoben und ${e.uranAufEins === 1 ? 'fällt' : 'fallen'} auf 1.`)
    if (e.stein > 0) {
      s.stats.schwarz += e.stein
      l.treffer.add(k.id)
      sag(l, `${k.name}: dreckiges Wasser kocht. ${plural(e.stein, 'schwarzer Chip', 'schwarze Chips')} Kesselstein.`, 'schlimm')
    }
    if (e.waerme > 0) {
      l.treffer.add(k.id)
      sag(l, `${k.name}: Über 6 geht kein Würfel. ${plural(e.waerme, 'Wärme liegt', 'Wärme liegen')} jetzt auf freien Plätzen.`, 'warn')
      merke(l, `${k.name} kocht über, ${plural(e.waerme, 'Wärme liegt', 'Wärme liegen')} herum.`)
    }
    if (e.ohnePlatz > 0) {
      geschmolzen = geschmolzen ?? k.id
      l.treffer.add(k.id)
      sag(l, `${k.name}: ${plural(e.ohnePlatz, 'Wärme findet', 'Wärme finden')} keinen freien Platz mehr.`, 'schlimm')
      merke(l, `${k.name} hat ${uranAuf(k)} Uran und keinen freien Platz für die Wärme.`)
    }
  }
  let imTauscher = 0
  for (const t of alle(s, 'tauscher')) {
    if (kaputt(s, t)) continue
    const gehoben = hebeMitHitze(s, t)
    imTauscher += gehoben.dampf
    if (gehoben.dampf > 0) {
      s.stats.nutzung.tauscher = (s.stats.nutzung.tauscher ?? 0) + 1
      l.treffer.add(t.id)
      sag(l, `${t.name}: Hitze hebt das Wasser auf ${gehoben.zahlen.join(', ')}. Daraus wird Dampf.`)
    }
    if (gehoben.stein > 0) schaden(l, t, gehoben.stein)
  }
  if (inKammer > 0) sag(l, `${inKammer} Wasser ${inKammer === 1 ? 'ist' : 'sind'} jetzt Dampf. Trag ihn selbst zur Turbine.`)
  if (imTauscher > 0) sag(l, `${imTauscher} Dampf ${imTauscher === 1 ? 'liegt' : 'liegen'} im Wärmetauscher. Trag ihn selbst zur Turbine.`)
  if (trommel && kaputt(s, trommel) && kammern.some((k) => dampf(k) > 0)) {
    sag(l, 'Die Trommel ist kaputt. Den Dampf trägst du direkt zur Turbine.')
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
      const k = schaden(l, eins(s, 'turbine'), s.balance.ueberspannungSchaden)
      trenne(s)
      l.treffer.add(eins(s, 'netz').id)
      sag(l, `Überspannung. Das Netz wirft euch raus, ${plural(k, 'schwarzer Chip', 'schwarze Chips')} auf der Turbine.`, 'schlimm')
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

export interface RundenErgebnis {
  state: GameState
  steps: Step[]
  strom: number
  bedarf: number
  geschmolzen: string | null
  stillgelegt: boolean
}

/** Rechnet die Anlage einmal durch. Legt danach den nächsten Bedarf auf, aber keine Handgriffe. */
export function anlageLaeuft(start: GameState, art: 'echt' | 'vorschau' | 'leise' = 'echt', _mitVerschleiss = art === 'echt'): RundenErgebnis {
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
  }
  const s = l.s
  dampfPhase(l)
  kondensatorPhase(l)
  const geschmolzen = kern(l)
  if (!geschmolzen) netzPhase(l)
  eins(s, 'netz').chips.strom = 0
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
