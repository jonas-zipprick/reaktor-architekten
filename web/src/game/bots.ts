import { offeneNachbarn, ortVon, plaetzeZahl, seiteVon, uranWirkt, warmeNachbarn, zonen } from './brett.ts'
import { antreten, aufbauFertig, beendeWennNetzlos, darfUebergeben, rundeBeenden, stilllegen, uebergeben } from './partie.ts'
import { nextInt } from './rng.ts'
import { beruehrtTurbine, freieNachbarn, frequenzOrte, naturRisiko, verbunden, verbraucherOrte } from './runde.ts'
import { istLuecke, kraftwerkAufDrei } from './zuege.ts'
import type { GameState, Ort, Stueck, Zug } from './types.ts'
import { quelleGrund, ziehe, zielGrund } from './zuege.ts'

export type BotArt = 'vorsichtig' | 'gierig' | 'wechselnd' | 'planlos'
export const STILLLEGEN_AB = 60
export const BOT_ARTEN: BotArt[] = ['vorsichtig', 'gierig', 'wechselnd', 'planlos']

interface Stil {
  /** Ab dieser Augenzahl soll Uran nicht weiter steigen. */
  grenze: number
  /** So viele Runden bleibt der Bot in seiner Schicht. */
  schicht: number
  /** Anteil zufälliger Handgriffe. */
  zufall: number
}

function stil(s: GameState, art: BotArt): Stil {
  if (art === 'vorsichtig') return { grenze: 4, schicht: 4, zufall: 0 }
  if (art === 'gierig') return { grenze: 6, schicht: 8, zufall: 0 }
  if (art === 'planlos') return { grenze: 5, schicht: 5, zufall: 0.35 }
  // Wechselnd: mal so, mal so, je nach Schicht.
  return s.schicht % 2 === 0 ? { grenze: 4, schicht: 3, zufall: 0 } : { grenze: 6, schicht: 6, zufall: 0 }
}

const leicht = (s: GameState): GameState => ({ ...s, log: [], kette: [] })

/** Was nach dem Rundenende ohne weitere Handgriffe liegt. */
function lauf(s: GameState): GameState {
  return rundeBeenden(leicht(s), true, true, false).state
}

/** Uran, das arbeitet: im Kern oder mit Wasser daneben. Anderes Uran liegt im Lager. */
function aktiv(x: GameState, p: number): boolean {
  return x.brett.kern[p] || offeneNachbarn(x.brett, p).some((q) => x.plaetze[q]?.teil === 'wasser')
}

/** Uran, das ein anderes Uran hebt oder von ihm gehoben wird. Erst zwei davon halten den Reaktor am Laufen. */
function arbeitend(x: GameState, p: number): boolean {
  return !gelagert(x, p) && uranWirkt(x.brett, x.plaetze, p).length > 0
}

/** Gelagert und sicher: Uran mit 1, außer Betrieb, und kein Uran erreicht es. */
function gelagert(x: GameState, p: number): boolean {
  const z = x.plaetze[p]
  return z?.teil === 'uran' && z.wert === 1 && !aktiv(x, p) && uranWirkt(x.brett, x.plaetze, p).length === 0
}

function merkmale(x: GameState, st: Stil): number {
  const b = x.brett
  const P = x.plaetze
  let f = 0
  const verbraucher = verbraucherOrte(x)
  const frequenz = frequenzOrte(x)
  f += verbraucher.length * 4
  if (verbraucher.length === 0) f -= 40
  for (const p of frequenz) {
    const v = P[p]!.wert
    const kunden = offeneNachbarn(b, p).filter((q) => P[q]?.teil === 'netz').length
    f -= Math.abs(v - 3) * (1.5 + kunden)
    if ((v === 1 || v === 6) && kunden) f -= 18
    else if (v <= 2 || v >= 5) f -= kunden * 3
  }
  if (verbunden(x)) f += 3
  else if (kraftwerkAufDrei(x)) f += 2
  const ecken = new Set<number>()
  for (const ecke of b.turbinen) {
    let w = 0
    let dampf = 0
    let freq = false
    for (const p of ecke) {
      ecken.add(p)
      const z = P[p]
      if (z?.teil === 'wasser') {
        w++
        dampf += z.wert - 1
      }
    }
    freq = frequenz.some((p) => beruehrtTurbine(x, ecke, p))
    f += Math.min(w, 2) + dampf * 0.5 + (freq ? 2 : 0)
  }
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const arbeitet = uran.filter((p) => arbeitend(x, p)).length
  // Ohne zwei Uran, die sich heben, steht die Anlage still.
  if (arbeitet < 2) f -= 4
  // Uran direkt nebeneinander läuft bis 6 durch und verbrennt Brennstoff. Über einen Stab läuft es nur bis zu dessen Wert.
  for (const u of uran) {
    const direkt = offeneNachbarn(b, u).filter((q) => q > u && P[q]?.teil === 'uran').length
    f -= direkt * (st.grenze < 6 ? 8 : 3)
    const ueberStab = uranWirkt(b, P, u).filter((q) => !offeneNachbarn(b, u).includes(q)).length
    if (ueberStab) f += 2
  }
  P.forEach((z, p) => {
    if (!z) return
    if (z.verseucht && z.teil !== 'schwarz') f -= 0.2
    if (z.teil === 'uran') {
      if (gelagert(x, p)) {
        if (arbeitet >= 2) f += 1.5
        return
      }
      const heber = uranWirkt(b, P, p).length > 0
      const ww = offeneNachbarn(b, p).filter((q) => P[q]?.teil === 'wasser')
      if (heber) f += ww.length ? 3 : 0.5
      f += Math.min(2, ww.length)
      if (ww.some((q) => ecken.has(q))) f += 3
      // Wärme, die über einen Wärmetauscher weiter an die Turbine geht.
      if (ww.some((q) => warmeNachbarn(b, q).some((r) => ecken.has(r) && P[r]?.teil === 'wasser'))) f += 1.5
      if (heber && z.wert >= st.grenze) f -= (z.wert - st.grenze + 1) * 4
      if (heber && z.wert < st.grenze) f += 1
      // Heißes Uran braucht Wasser, das seine Wärme aufnimmt, sonst gibt es Schadensmarker.
      const kuehl = ww.filter((q) => P[q]!.wert < 6).length
      if (heber && z.wert >= 5 && kuehl === 0) f -= 12
      if (freieNachbarn(x, p).length === 0 && ww.length === 0) f -= 6
      if (!b.kern[p]) f -= 2.5
    } else if (z.teil === 'schwarz') {
      if (b.endlager[p]) f -= 0.3
      else f -= (z.verseucht ? 1.5 : 1) + (offeneNachbarn(b, p).some((q) => P[q]?.teil === 'uran') ? 1.5 : 0)
    }
  })
  f -= x.schaden * 10
  f -= (x.fluss.schwarz + x.fluss.gruen) * 0.3
  f -= naturRisiko(x.fluss.gruen) * 300
  return f
}

export function bewerte(s: GameState, st: Stil): number {
  const x1 = lauf(s)
  if (x1.phase === 'ende') return -1000
  const x2 = lauf(x1)
  if (x2.phase === 'ende') return -400 + x1.schichtkasse + merkmale(x1, st)
  const x3 = lauf(x2)
  const spaet = x3.phase === 'ende' ? -150 : 0
  return spaet + x2.schichtkasse + 0.5 * merkmale(x1, st) + 0.5 * merkmale(x2, st)
}

/** Ein Plan sind ein oder zwei Handgriffe, etwa Wasser erst ans Ufer und dann an die Turbine. */
type Plan = Zug[]

/** Sinnvolle Handgriffe, damit die Suche klein bleibt. */
export function kandidaten(s: GameState): Plan[] {
  const b = s.brett
  const P = s.plaetze
  const n = plaetzeZahl(b)
  const zone = zonen(b)
  const ecken = new Set(b.turbinen.flat())
  const frequenz = frequenzOrte(s)
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const nebenUran = new Set(uran.flatMap((p) => offeneNachbarn(b, p)))
  const wasserNah = new Set(P.flatMap((z, p) => (z?.teil === 'wasser' ? offeneNachbarn(b, p) : [])))
  const eckNah = new Set([...ecken].flatMap((p) => warmeNachbarn(b, p)))
  const frei = Array.from({ length: n }, (_, p) => p).filter((p) => P[p] === null)
  const ufer = frei.filter((p) => b.ufer[p])
  const laut = new Set(['uran', 'wasser', 'elektrizitaet'])
  const ruhig = (p: number) => !b.kern[p] && !ecken.has(p) && offeneNachbarn(b, p).every((q) => !P[q] || !laut.has(P[q]!.teil))
  const abstell = frei.filter((p) => b.endlager[p] && offeneNachbarn(b, p).every((q) => P[q]?.teil !== 'uran'))
  const weg = abstell.length ? abstell.slice(0, 3) : frei.filter(ruhig).slice(0, 3)
  const arbeitet = uran.filter((p) => arbeitend(s, p)).length
  const out: Plan[] = []
  const dazu = (von: Ort, nach: Ort) => {
    if (zielGrund(s, von, nach, zone) === null) out.push([{ von, nach }])
  }
  const fuerTeil = (teil: string): number[] => {
    if (teil === 'wasser') return frei.filter((p) => ecken.has(p) || nebenUran.has(p) || (eckNah.has(p) && wasserNah.has(p)))
    if (teil === 'uran')
      return frei.filter(
        (p) =>
          offeneNachbarn(b, p).filter((q) => P[q] === null).length >= 2 &&
          wasserNah.has(p) &&
          (b.kern[p] || (offeneNachbarn(b, p).some((q) => ecken.has(q) || (P[q]?.teil === 'wasser' && warmeNachbarn(b, q).some((r) => ecken.has(r)))))),
      )
    if (teil === 'elektrizitaet') {
      const drei = kraftwerkAufDrei(s)
      return frei.filter((p) => (istLuecke(s, p) ? drei : ecken.has(p) || frequenz.some((f) => offeneNachbarn(b, p).includes(f)) || offeneNachbarn(b, p).some((q) => P[q]?.teil === 'netz') || b.turbinen.some((e) => beruehrtTurbine(s, e, p))))
    }
    if (teil === 'netz') return frei.filter((p) => offeneNachbarn(b, p).some((q) => P[q]?.teil === 'elektrizitaet' && P[q]!.wert >= 2 && P[q]!.wert <= 4))
    if (teil === 'stab') return frei.filter((p) => nebenUran.has(p))
    if (teil === 'schwarz') return weg
    return []
  }
  // Wasser aus dem Fluss: erst an ein freies Ufer, dann gleich weiter.
  const anUfer = ufer[0]
  if (anUfer !== undefined && !quelleGrund(s, 'fluss')) {
    for (const p of fuerTeil('wasser')) {
      if (b.ufer[p]) dazu('fluss', p)
      else if (zone[p] === zone[anUfer]) out.push([{ von: 'fluss', nach: anUfer }, { von: anUfer, nach: p }])
    }
  }
  if (!quelleGrund(s, 'vorrat')) for (const p of fuerTeil('elektrizitaet')) dazu('vorrat', p)
  if (!quelleGrund(s, 'vorrat-werk')) for (const p of fuerTeil('elektrizitaet')) dazu('vorrat-werk', p)
  if (!quelleGrund(s, 'vorrat-verbraucher')) for (const p of fuerTeil('netz')) dazu('vorrat-verbraucher', p)
  // Neustart: Steht die Anlage, zwei kalte Uran zusammen in den Kern oder an eine Turbine.
  if (arbeitet < 2) {
    const kalt = uran.filter((p) => !quelleGrund(s, p))
    const genug = (p: number) => offeneNachbarn(b, p).filter((q) => P[q] === null).length >= 3
    // Nur an Turbinen, deren Strom ohne Umweg ins Netz kommt.
    const amNetzEcke = new Set(b.turbinen.filter((e) => frequenz.some((p) => beruehrtTurbine(s, e, p))).flat())
    const orte = frei.filter((p) => genug(p) && (b.kern[p] || offeneNachbarn(b, p).some((q) => amNetzEcke.has(q)))).slice(0, 12)
    for (const u1 of kalt.slice(0, 3))
      for (const a of orte) {
        if (zone[u1] !== zone[a]) continue
        for (const u2 of kalt) {
          if (u2 === u1 || zone[u2] !== zone[a]) continue
          // Direkt daneben schaukeln sie sich bis 6 hoch, mit einer Lücke dazwischen regelt sie ein Stab.
          const daneben = offeneNachbarn(b, a).filter((q) => q !== u1 && P[q] === null && genug(q))
          const weiter = [...new Set(daneben.flatMap((m) => offeneNachbarn(b, m)))].filter((q) => q !== a && q !== u1 && P[q] === null && !daneben.includes(q) && genug(q))
          for (const c of [...daneben.slice(0, 2), ...weiter.slice(0, 2)]) out.push([{ von: u1, nach: a }, { von: u2, nach: c }])
          // Mit einer Lücke gleich einen Stab auf 4 hinein, dann regelt sich das Paar selbst.
          for (const c of weiter.slice(0, 2)) {
            const mitte = offeneNachbarn(b, a).find((m) => P[m] === null && offeneNachbarn(b, m).includes(c))
            const stab = P.findIndex((z, r) => z?.teil === 'stab' && !quelleGrund(s, r) && zone[r] === zone[a])
            if (mitte !== undefined && stab >= 0) out.push([{ von: u1, nach: a }, { von: u2, nach: c }, { von: stab, nach: mitte }, { von: mitte, nach: mitte, wert: 4 }])
          }
        }
      }
  }
  P.forEach((z, p) => {
    if (!z || quelleGrund(s, p)) return
    if (b.ufer[p]) dazu(p, 'fluss')
    else if (anUfer !== undefined && z.teil === 'schwarz' && !z.verseucht && zone[p] === zone[anUfer]) out.push([{ von: p, nach: anUfer }, { von: anUfer, nach: 'fluss' }])
    // Zwei arbeitende Uran genügen, sie schaukeln sich gegenseitig hoch.
    if (z.teil === 'uran' && arbeitet >= 2 && gelagert(s, p)) return
    if (z.teil === 'schwarz' && b.endlager[p]) return
    for (const q of fuerTeil(z.teil)) dazu(p, q)
    if (z.teil === 'stab' && (b.kern[p] || nebenUran.has(p))) for (const k of [1, 3, 4, 5]) if (k !== z.wert) out.push([{ von: p, nach: p, wert: k }])
    // Frequenz an 1 oder 6 mit Verbrauchern daneben: wegnehmen, bevor sie zerstört.
    if (z.teil === 'elektrizitaet' && z.wert === 6 && offeneNachbarn(b, p).some((q) => P[q]?.teil === 'netz')) {
      dazu(p, z.werk ? 'vorrat-werk' : 'vorrat')
    }
    if (z.teil === 'netz' && offeneNachbarn(b, p).some((q) => P[q]?.teil === 'elektrizitaet' && (P[q]!.wert <= 2 || P[q]!.wert >= 5))) {
      for (const q of fuerTeil('netz')) dazu(p, q)
    }
  })
  return out
}

interface Wahl {
  plan: Plan
  s: GameState
  w: number
}

function fuehreAus(x: GameState, plan: Plan): GameState | null {
  if (plan.length > x.handgriffe) return null
  let y = x
  for (const zug of plan) {
    const r = ziehe(y, zug)
    if (!r.ok) return null
    y = beendeWennNetzlos(r.state)
  }
  return y
}

function besteZuege(x: GameState, st: Stil, ks: Plan[] = kandidaten(x)): Wahl[] {
  const out: Wahl[] = []
  for (const plan of ks) {
    const y = fuehreAus(x, plan)
    if (y) out.push({ plan, s: y, w: bewerte(y, st) })
  }
  return out.sort((a, b) => b.w - a.w)
}

export function plane(s: GameState, art: BotArt): GameState {
  const st = stil(s, art)
  let x = s
  let basis = bewerte(x, st)
  while (x.handgriffe > 0) {
    if (st.zufall > 0 && nextInt(x, 100) < st.zufall * 100) {
      const ks = kandidaten(x)
      const y = ks.length ? fuehreAus(x, ks[nextInt(x, ks.length)]) : null
      if (y) {
        x = y
        basis = bewerte(x, st)
        continue
      }
    }
    const eins = besteZuege(x, st)
    if (eins.length === 0) break
    if (eins[0].w > basis + 0.5) {
      x = eins[0].s
      basis = eins[0].w
      continue
    }
    // Manches hilft erst mit zwei Handgriffen, etwa Uran aus dem Lager und Wasser dazu.
    if (x.handgriffe < 2) break
    let paar: Wahl | null = null
    const uranZuege = eins.filter((e) => typeof e.plan[0].von === 'number' && x.plaetze[e.plan[0].von]?.teil === 'uran').slice(0, 4)
    // In Not, wenn der Kern in drei Runden schmilzt, auch zwei Stäbe zugleich versuchen.
    const not = basis < -100
    const stabZuege = not ? eins.filter((e) => typeof e.plan[0].von === 'number' && x.plaetze[e.plan[0].von]?.teil === 'stab') : []
    const vorne = [...new Set([...eins.slice(0, 12), ...uranZuege, ...stabZuege])]
    for (const e of not ? vorne : vorne.slice(0, 6)) {
      const zwei = besteZuege(e.s, st, vorne.filter((v) => v !== e).map((v) => v.plan))[0]
      if (zwei && (!paar || zwei.w > paar.w)) paar = { ...zwei, plan: [...e.plan, ...zwei.plan] }
    }
    if (!paar || paar.w <= basis + 1) break
    x = paar.s
    basis = paar.w
  }
  return x
}

/**
 * Aufbau: Gibt es einen Lagerhof, kommen zwei Uran auf 0 und 4, Stäbe auf 1 dazwischen. Uran darf kein anderes Uran berühren.
 * Was übrig ist, kommt auf ruhige Plätze abseits von Kern, Turbine, Netz und Ufer.
 */
export function botAufbau(s: GameState): GameState {
  let x = s
  const lege = (von: 'kiste-uran' | 'kiste-stab', nach: number) => {
    const r = ziehe(x, { von, nach, wert: 1 })
    if (r.ok) x = r.state
    return r.ok
  }
  const hof = x.brett.teile.find((l) => seiteVon(l)?.lagerhof)
  if (hof) {
    const muster: [number, Stueck['teil']][] = [[0, 'uran'], [1, 'stab'], [4, 'uran'], [3, 'stab'], [2, 'stab']]
    for (const [l, teil] of muster) {
      const p = ortVon(x.brett.breite, hof, l)
      if (x.plaetze[p]) continue
      if (teil === 'uran' && x.kiste.uran > 0) lege('kiste-uran', p)
      if (teil === 'stab' && x.kiste.stab > 0) lege('kiste-stab', p)
    }
  }
  const b = x.brett
  const ecken = new Set(b.turbinen.flat())
  const ruhig = (p: number) => !x.plaetze[p] && !b.kern[p] && !ecken.has(p) && !b.ufer[p]
  for (let p = 0; p < plaetzeZahl(b) && x.kiste.uran > 0; p++) {
    if (!ruhig(p) || offeneNachbarn(b, p).some((q) => x.plaetze[q]?.teil === 'uran')) continue
    lege('kiste-uran', p)
  }
  for (let p = 0; p < plaetzeZahl(b) && x.kiste.stab > 0; p++) if (ruhig(p)) lege('kiste-stab', p)
  for (let p = 0; p < plaetzeZahl(b) && (x.kiste.uran > 0 || x.kiste.stab > 0); p++) {
    if (x.plaetze[p]) continue
    if (x.kiste.uran > 0) lege('kiste-uran', p)
    else lege('kiste-stab', p)
  }
  const r = aufbauFertig(x)
  return r.ok ? r.state : x
}

export function willUebergeben(s: GameState, art: BotArt): boolean {
  if (!darfUebergeben(s).ok) return false
  const st = stil(s, art)
  const danach = lauf(s)
  const knallt = danach.phase === 'ende'
  // Vorsichtige übergeben nur eine Anlage, die eine Runde ohne Handgriff übersteht. Gierige geben gerade dann ab.
  if (art === 'vorsichtig' || art === 'wechselnd') return s.rundenInSchicht >= st.schicht && !knallt && danach.schaden === s.schaden
  return s.rundenInSchicht >= st.schicht || (s.rundenInSchicht >= 2 && knallt)
}

/** Eine Runde eines Bots: antreten, vielleicht übergeben, Handgriffe, Runde beenden. */
export function botZug(s: GameState, art: BotArt): GameState {
  // Eine Anlage, die nach doppelt so vielen Runden wie üblich noch läuft, hat sich festgefahren: Bots legen sie still.
  if (s.runde > STILLLEGEN_AB && (s.phase === 'spiel' || s.phase === 'uebergabe')) return stilllegen(s)
  if (s.phase === 'uebergabe') return antreten(s)
  if (s.phase === 'aufbau') return botAufbau(s)
  if (s.phase !== 'spiel') return s
  if (willUebergeben(s, art)) {
    const r = uebergeben(s, true)
    if (r.ok) return r.state
  }
  return rundeBeenden(plane(s, art), true, true).state
}
