import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  antreten, darfUebergeben, karteSpielbar, kartenZiele, mussUebergeben, neuePartie, rundeBeenden, spieleKarte, stilllegen, uebergeben, type Start,
} from '../game/ablauf.ts'
import { feld, n } from '../game/anlage.ts'
import { griffe, koppeln, kostet, pruefe, ziehe } from '../game/moves.ts'
import { risiko } from '../game/risiko.ts'
import { sicherePartie, trageRekordEin, type Einstellungen } from '../game/storage.ts'
import type { Fam, GameState, Step } from '../game/types.ts'
import { vorschau } from '../game/vorschau.ts'
import { istEingefuehrt } from './einfuehrung.ts'
import { TON } from './ton.ts'

export interface Hand {
  from: string
  fam: Fam
  n: number
  max: number
  /** Kammer: der angetippte Platz. */
  platz?: number
}

export interface Film {
  steps: Step[]
  i: number
  /** Chips sind unterwegs, der neue Zustand ist noch nicht zu sehen. */
  fliegt: boolean
  ziel: GameState
  wassili: boolean
}

export interface Meldung {
  text: string
  tileId?: string
  schlecht: boolean
  nr: number
}

const DAUER = {
  ruhig: { flug: 720, halt: 850, zeile: 420, deckel: 2400 },
  flott: { flug: 380, halt: 320, zeile: 170, deckel: 900 },
  aus: { flug: 0, halt: 0, zeile: 0, deckel: 0 },
} as const

export function useSpiel(start: GameState | null, einst: Einstellungen, setEinst: (e: Einstellungen) => void) {
  const [s, setS] = useState<GameState | null>(start)
  const [zeige, setZeige] = useState<GameState | null>(start)
  const [film, setFilm] = useState<Film | null>(null)
  const [hand, setHand] = useState<Hand | null>(null)
  const [karte, setKarte] = useState<number | null>(null)
  const [meldung, setMeldung] = useState<Meldung | null>(null)
  const [neu, setNeu] = useState<string[]>([])
  const [zuletzt, setZuletzt] = useState<Step[]>([])
  const [verlauf, setVerlauf] = useState<GameState[]>([])
  const [runden, setRunden] = useState<GameState[]>([])
  const [rekord, setRekord] = useState(false)
  const nr = useRef(0)
  const gewarnt = useRef<GameState | null>(null)

  const setze = useCallback((next: GameState | null) => {
    setS(next)
    setZeige(next)
    sicherePartie(next)
  }, [])

  const melde = useCallback((text: string, schlecht: boolean, tileId?: string) => {
    if (!text) return
    setMeldung({ text, schlecht, tileId, nr: ++nr.current })
  }, [])

  useEffect(() => {
    if (!meldung) return
    const t = setTimeout(() => setMeldung(null), 1800 + meldung.text.length * 35)
    return () => clearTimeout(t)
  }, [meldung])

  const raeume = useCallback(() => {
    setHand(null)
    setKarte(null)
    setMeldung(null)
  }, [])

  const fertig = useCallback(
    (f: Film) => {
      setFilm(null)
      setze(f.ziel)
      setNeu([...new Set(f.steps.flatMap((x) => x.treffer))])
      setZuletzt(f.steps)
      if (f.ziel.phase === 'ende') {
        TON.schmelze()
        const p = f.ziel.players[0]
        if (f.ziel.solo) setRekord(trageRekordEin({ name: p.name, rubel: p.rubel, runden: f.ziel.runde, szenario: f.ziel.szenario }))
      }
    },
    [setze],
  )

  const starteFilm = useCallback(
    (ziel: GameState, steps: Step[], wassili: boolean) => {
      raeume()
      // Der neue Stand wird sofort gesichert. Wer mitten in der Animation neu lädt, verliert nichts.
      sicherePartie(ziel)
      if (steps.length === 0 || einst.tempo === 'aus') {
        fertig({ steps, i: 0, fliegt: false, ziel, wassili })
        return
      }
      setFilm({ steps, i: 0, fliegt: true, ziel, wassili })
    },
    [einst.tempo, fertig, raeume],
  )

  const weiter = useCallback(() => {
    setFilm((f) => {
      if (!f) return f
      if (f.fliegt) return { ...f, fliegt: false }
      if (f.i + 1 < f.steps.length) return { ...f, i: f.i + 1, fliegt: true }
      return { ...f, i: f.steps.length }
    })
  }, [])

  useEffect(() => {
    if (!film) return
    if (film.i >= film.steps.length) {
      fertig(film)
      return
    }
    const schritt = film.steps[film.i]
    const d = DAUER[einst.tempo]
    if (film.fliegt) {
      if (schritt.titel === 'Kernschmelze') TON.alarm()
      const t = setTimeout(weiter, schritt.flows.length > 0 ? d.flug : 60)
      return () => clearTimeout(t)
    }
    setZeige(schritt.nachher)
    if (schritt.treffer.length > 0) TON.rost()
    else if (schritt.zeilen.some((z) => z.text.includes('Rubel'))) TON.geld()
    const t = setTimeout(weiter, Math.min(d.deckel, d.halt + d.zeile * schritt.zeilen.length))
    return () => clearTimeout(t)
  }, [film, einst.tempo, fertig, weiter])

  const ueberspringen = useCallback(() => {
    if (film) fertig(film)
  }, [film, fertig])

  const beginne = useCallback(
    (opt: Start) => {
      raeume()
      setVerlauf([])
      setRunden([])
      setNeu([])
      setZuletzt([])
      setRekord(false)
      setFilm(null)
      setze({ ...neuePartie(opt), begonnen: Date.now() })
    },
    [raeume, setze],
  )

  const lade = useCallback(
    (next: GameState | null) => {
      raeume()
      setVerlauf([])
      setRunden([])
      setNeu([])
      setZuletzt([])
      setFilm(null)
      setze(next)
    },
    [raeume, setze],
  )

  const nimm = useCallback(
    (from: string, fam: Fam, wunsch?: number, platz?: number) => {
      if (!s || film) return
      const t = feld(s, from)
      const g = t && griffe(s, t).find((x) => x.fam === fam)
      if (!t || !g) return
      if (s.handgriffe <= 0 && kostet(s, fam, t)) {
        melde('Keine Handgriffe mehr. Beende die Runde.', true)
        TON.nein()
        return
      }
      setKarte(null)
      setMeldung(null)
      TON.nehmen()
      setHand((h) => {
        if (h && h.from === from && h.fam === fam && h.platz === platz) return { ...h, n: h.n > 1 ? h.n - 1 : g.max }
        return { from, fam, n: wunsch ? Math.max(1, Math.min(g.max, wunsch)) : g.max, max: g.max, platz }
      })
    },
    [s, film, melde],
  )

  const menge = useCallback((d: number) => setHand((h) => (h ? { ...h, n: Math.max(1, Math.min(h.max, h.n + d)) } : h)), [])

  const legZurueck = useCallback(() => {
    setHand(null)
    setKarte(null)
  }, [])

  /** Legt die Chips aus der Hand auf ein Feld. Gibt zurück, ob es geklappt hat. */
  const lege = useCallback(
    (to: string, h: Hand | null = hand, nach?: number): boolean => {
      if (!s || !h || film) return false
      const r = ziehe(s, { fam: h.fam, from: h.from, to, n: h.n, von: h.platz, nach })
      if (!r.ok) {
        melde(r.grund, true, to)
        TON.nein()
        return false
      }
      setVerlauf((v) => [...v, s])
      setze(r.state)
      setHand(null)
      setNeu([])
      if (h.fam === 'stecker' && to === 'netz-1') TON.geld()
      else TON.legen()
      const spaeter = feld(r.state, to)
      const vorher = feld(s, to)
      const rost = spaeter && vorher && h.fam !== 'schwarz' ? n(spaeter, 'schwarz') - n(vorher, 'schwarz') : 0
      if (rost > 0 || h.fam === 'stecker') melde(r.text ?? '', rost > 0, to)
      return true
    },
    [s, hand, film, melde, setze],
  )

  const schalteKopplung = useCallback(() => {
    if (!s || film) return
    const r = koppeln(s)
    if (!r.ok) {
      melde(r.grund, true, 'turbine-1')
      TON.nein()
      return
    }
    setVerlauf((v) => [...v, s])
    setze(r.state)
    setHand(null)
    TON.legen()
    melde(r.text ?? '', false, 'turbine-1')
  }, [s, film, melde, setze])

  const beendeRunde = useCallback(() => {
    if (!s || film || s.phase !== 'spiel') return
    if (mussUebergeben(s)) {
      melde('Keine Handgriffe mehr. Die Schicht ist vorbei, übergib.', true)
      return
    }
    TON.hebel()
    if (s.szenario === 'lehre' && !einst.einfuehrungFertig && istEingefuehrt(s)) setEinst({ ...einst, einfuehrungFertig: true })
    const a = rundeBeenden(s)
    setRunden((r) => [...r.slice(-60), verlauf[0] ?? s])
    setVerlauf([])
    starteFilm(a.state, a.steps, false)
  }, [s, film, verlauf, einst, setEinst, melde, starteFilm])

  const uebergib = useCallback(() => {
    if (!s || film) return
    const darf = darfUebergeben(s)
    if (!darf.ok) {
      melde(darf.grund, true)
      TON.nein()
      return
    }
    // Solo beendet eine Schmelze bei Wassili die Partie. Das soll niemandem aus Versehen passieren.
    const gefahr = s.solo && !mussUebergeben(s) ? risiko(s) : 0
    if (gefahr >= 0.15 && gewarnt.current !== s) {
      gewarnt.current = s
      melde(`Wassili fasst nichts an, und die Schmelzgefahr liegt bei ${Math.round(gefahr * 100)} %. Noch einmal drücken, dann ist es sein Problem.`, true)
      TON.nein()
      return
    }
    const r = uebergeben(s)
    if (!r.ok) return
    TON.geld()
    setRunden((x) => [...x.slice(-60), s])
    setVerlauf([])
    starteFilm(r.state, r.steps ?? [], s.solo)
  }, [s, film, melde, starteFilm])

  const waehleKarte = useCallback(
    (i: number | null) => {
      if (film) return
      setHand(null)
      setKarte((k) => (k === i ? null : i))
      TON.nehmen()
    },
    [film],
  )

  const spiele = useCallback(
    (i: number, zielId?: string) => {
      if (!s || film) return
      const r = spieleKarte(s, i, zielId)
      if (!r.ok) {
        melde(r.grund, true, zielId)
        TON.nein()
        return
      }
      setKarte(null)
      TON.geld()
      if (r.steps && r.steps.length > 0) {
        setVerlauf([])
        starteFilm(r.state, r.steps, true)
        return
      }
      setVerlauf((v) => (r.state.aktiv === s.aktiv ? [...v, s] : []))
      setze(r.state)
      if (r.text) melde(r.text, false, zielId)
    },
    [s, film, melde, setze, starteFilm],
  )

  const zurueck = useCallback(() => {
    if (film) return
    const alt = verlauf[verlauf.length - 1]
    if (!alt) return
    raeume()
    setVerlauf((v) => v.slice(0, -1))
    setze(alt)
    TON.nehmen()
  }, [film, verlauf, raeume, setze])

  const rundeZurueck = useCallback(() => {
    const alt = runden[runden.length - 1]
    if (!alt) return
    raeume()
    setFilm(null)
    setVerlauf([])
    setRunden((r) => r.slice(0, -1))
    setZuletzt([])
    setNeu([])
    setze(alt)
  }, [runden, raeume, setze])

  const antritt = useCallback(() => {
    if (s) setze(antreten(s))
  }, [s, setze])

  const beendePartie = useCallback(() => {
    if (!s) return
    raeume()
    setFilm(null)
    const ende = stilllegen(s)
    setRekord(ende.solo ? trageRekordEin({ name: ende.players[0].name, rubel: ende.players[0].rubel, runden: ende.runde, szenario: ende.szenario }) : false)
    setze(ende)
  }, [s, raeume, setze])

  /** Direkte Änderung aus dem Konstruktionsbüro. */
  const aendere = useCallback(
    (next: GameState) => {
      raeume()
      if (s) setVerlauf((v) => [...v, s])
      setze(next)
    },
    [s, raeume, setze],
  )

  const blick = useMemo(() => (s && s.phase === 'spiel' ? vorschau(s) : null), [s])
  const gefahr = useMemo(() => (s && s.phase === 'spiel' ? risiko(s) : 0), [s])

  const ziele = useMemo(() => {
    const out = new Map<string, number>()
    if (!s || film) return out
    if (hand) {
      for (const t of s.tiles) {
        if (t.id === hand.from) continue
        const p = pruefe(s, hand.fam, hand.from, t.id)
        if (p.max > 0) out.set(t.id, p.max)
      }
    } else if (karte !== null) {
      const c = s.players[s.aktiv].hand[karte]
      if (c && karteSpielbar(s, c).ok) {
        const z = kartenZiele(s, c)
        if (z !== 'tisch') for (const id of z) out.set(id, 1)
      }
    }
    return out
  }, [s, film, hand, karte])

  return {
    s, zeige, film, hand, karte, meldung, neu, zuletzt, ziele, blick, gefahr, rekord,
    kannZurueck: verlauf.length > 0 && !film, kannRundeZurueck: runden.length > 0,
    beginne, lade, nimm, menge, legZurueck, lege, schalteKopplung, beendeRunde, uebergib, waehleKarte, spiele, zurueck, rundeZurueck, antritt, beendePartie, aendere,
    weiter, ueberspringen, melde,
  }
}

export type Spiel = ReturnType<typeof useSpiel>
