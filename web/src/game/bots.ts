import { nachbarn, offeneNachbarn, plaetzeZahl, uranWirkt, warmeNachbarn, zonen } from './brett.ts'
import { antreten, darfUebergeben, rundeBeenden, uebergeben } from './partie.ts'
import { nextInt } from './rng.ts'
import { freieNachbarn, naturRisiko, trafos } from './runde.ts'
import type { GameState, Ort, Zug } from './types.ts'
import { ABLAGEN, istSpaltprodukt, quelleGrund, ziehe, zielGrund } from './zuege.ts'

export type BotArt = 'vorsichtig' | 'gierig' | 'wechselnd' | 'planlos'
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

function merkmale(x: GameState, st: Stil): number {
  const b = x.brett
  const P = x.plaetze
  let f = 0
  const N = x.netzlast
  const amTrafo = new Set<number>()
  for (const t of trafos(x)) {
    const es = offeneNachbarn(b, t).filter((q) => P[q]?.teil === 'elektrizitaet')
    for (const q of es) amTrafo.add(q)
    if (P[t]?.verseucht) f -= 2
    if (es.length === 0) {
      f -= 1
      continue
    }
    const v = Math.max(...es.map((q) => P[q]!.wert))
    f += Math.min(v, N + 2) * 1.2
    if (v >= N + x.balance.ueberspannungAb) f -= 6
  }
  const ecken = new Set<number>()
  for (const ecke of b.turbinen) {
    let w = 0
    let dampf = 0
    let elek = false
    for (const p of ecke) {
      ecken.add(p)
      const z = P[p]
      if (z?.teil === 'wasser') {
        w++
        dampf += z.wert - 1
      }
      if (z?.teil === 'elektrizitaet') {
        elek = true
        if (amTrafo.has(p)) f += 2
      }
    }
    f += Math.min(w, 2) + dampf * 0.5 + (elek ? 2 : 0)
  }
  let uranZahl = 0
  P.forEach((z, p) => {
    if (!z) return
    if (z.verseucht && z.teil !== 'schwarz') f -= 0.2
    if (z.teil === 'uran') {
      uranZahl++
      if (uranWirkt(b, P, p).length > 0) f += 3
      const ww = warmeNachbarn(b, p).filter((q) => P[q]?.teil === 'wasser')
      f += Math.min(2, ww.length)
      if (ww.some((q) => ecken.has(q))) f += 3
      const gebremst = offeneNachbarn(b, p).some((q) => P[q]?.teil === 'absorption')
      if (!gebremst && z.wert >= st.grenze) f -= (z.wert - st.grenze + 1) * 4
      if (!gebremst && z.wert < st.grenze && uranWirkt(b, P, p).length > 0) f += 1
      const frei = freieNachbarn(x, p).length
      if (frei === 0) f -= 12
      else if (frei === 1) f -= 5
      else if (frei === 2) f -= 2
      if (!b.kern[p]) f -= 1
    } else if (z.teil === 'schwarz') f -= z.verseucht ? 1.5 : 1
    else if (z.teil === 'waerme') f -= 0.4
  })
  f -= (x.fluss.schwarz + x.fluss.gruen) * 0.3
  f -= naturRisiko(x.fluss.gruen) * 300
  f += (uranZahl >= 2 ? x.lager * 1.5 : 0) + x.stab * 0.5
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

/** Sinnvolle Handgriffe, damit die Suche klein bleibt. */
export function kandidaten(s: GameState): Zug[] {
  const b = s.brett
  const P = s.plaetze
  const n = plaetzeZahl(b)
  const zone = zonen(b)
  const ecken = new Set(b.turbinen.flat())
  const amTrafo = new Set(trafos(s).flatMap((t) => offeneNachbarn(b, t)))
  const uran = P.flatMap((z, p) => (z?.teil === 'uran' ? [p] : []))
  const nebenUran = new Set(uran.flatMap((p) => offeneNachbarn(b, p)))
  const warmUran = new Set(uran.flatMap((p) => warmeNachbarn(b, p)))
  const wasserNah = new Set(P.flatMap((z, p) => (z?.teil === 'wasser' ? warmeNachbarn(b, p) : [])))
  const eckNah = new Set([...ecken].flatMap((p) => nachbarn(b, p)))
  const frei = Array.from({ length: n }, (_, p) => p).filter((p) => P[p] === null)
  const out: Zug[] = []
  const dazu = (von: Ort, nach: Ort) => {
    if (zielGrund(s, von, nach, zone) === null) out.push({ von, nach })
  }
  const fuerTeil = (teil: string): number[] => {
    if (teil === 'wasser') return frei.filter((p) => ecken.has(p) || warmUran.has(p) || (eckNah.has(p) && wasserNah.has(p)))
    if (teil === 'uran') return frei.filter((p) => wasserNah.has(p) && (b.kern[p] || [...warmeNachbarn(b, p)].some((q) => ecken.has(q))))
    if (teil === 'elektrizitaet') return frei.filter((p) => ecken.has(p) && amTrafo.has(p))
    if (teil === 'absorption') return frei.filter((p) => nebenUran.has(p))
    if (teil === 'waerme') return frei.filter((p) => wasserNah.has(p) && !nebenUran.has(p))
    return []
  }
  for (const a of ABLAGEN) {
    if (quelleGrund(s, a)) continue
    // Zwei Uran genügen, sie schaukeln sich gegenseitig hoch. Mehr lässt sich mit drei Absorbern nicht bremsen.
    if (a === 'lager' && uran.length >= 2) continue
    const teil = a === 'fluss' ? 'wasser' : a === 'lager' ? 'uran' : a === 'stab' ? 'absorption' : 'elektrizitaet'
    for (const p of fuerTeil(teil)) dazu(a, p)
  }
  P.forEach((z, p) => {
    if (!z || quelleGrund(s, p)) return
    for (const a of ABLAGEN) dazu(p, a)
    if (z.teil === 'schwarz' && !istSpaltprodukt(z)) return
    for (const q of fuerTeil(z.teil)) dazu(p, q)
  })
  return out
}

interface Wahl {
  zug: Zug
  s: GameState
  w: number
}

function besteZuege(x: GameState, st: Stil, ks: Zug[] = kandidaten(x)): Wahl[] {
  const out: Wahl[] = []
  for (const zug of ks) {
    const r = ziehe(x, zug)
    if (r.ok) out.push({ zug, s: r.state, w: bewerte(r.state, st) })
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
      const r = ks.length ? ziehe(x, ks[nextInt(x, ks.length)]) : null
      if (r?.ok) {
        x = r.state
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
    // Manches hilft erst mit zwei Handgriffen, etwa zwei Absorber an zwei Uran.
    if (x.handgriffe < 2) break
    let paar: Wahl | null = null
    const uranZuege = eins.filter((e) => e.zug.von === 'lager').slice(0, 4)
    const vorne = [...new Set([...eins.slice(0, 12), ...uranZuege])]
    for (const e of vorne.slice(0, 6)) {
      const zwei = besteZuege(e.s, st, vorne.filter((v) => v !== e).map((v) => v.zug))[0]
      if (zwei && (!paar || zwei.w > paar.w)) paar = zwei
    }
    if (!paar || paar.w <= basis + 1) break
    x = paar.s
    basis = paar.w
  }
  return x
}

export function willUebergeben(s: GameState, art: BotArt): boolean {
  if (!darfUebergeben(s).ok) return false
  const st = stil(s, art)
  const danach = lauf(s)
  const knallt = danach.phase === 'ende'
  // Vorsichtige übergeben nur eine Anlage, die eine Runde ohne Handgriff übersteht. Gierige geben gerade dann ab.
  if (art === 'vorsichtig' || art === 'wechselnd') return s.rundenInSchicht >= st.schicht && !knallt && danach.stats.spaltprodukte === s.stats.spaltprodukte
  return s.rundenInSchicht >= st.schicht || (s.rundenInSchicht >= 2 && knallt)
}

/** Eine Runde eines Bots: antreten, vielleicht übergeben, Handgriffe, Runde beenden. */
export function botZug(s: GameState, art: BotArt): GameState {
  if (s.phase === 'uebergabe') return antreten(s)
  if (s.phase !== 'spiel') return s
  if (willUebergeben(s, art)) {
    const r = uebergeben(s, true)
    if (r.ok) return r.state
  }
  return rundeBeenden(plane(s, art), true, true).state
}
