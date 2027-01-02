import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { antreten, beendeWennNetzlos, darfUebergeben, mussUebergeben, neuePartie, rundeBeenden, stilllegen, uebergeben, type Start } from '../game/partie.ts'
import { naturRisiko } from '../game/runde.ts'
import { sicherePartie, trageRekordEin, type Einstellungen } from '../game/storage.ts'
import type { Richtung } from '../game/ausbreitung.ts'
import type { GameState, Konto, LogEntry, Ort, Step, Wirkung } from '../game/types.ts'
import { quelleGrund, stelleStab, ziehe, ziele as zieleVon } from '../game/zuege.ts'
import { istEingefuehrt } from './einfuehrung.ts'
import { prozent } from './erklaerung.ts'
import { TON } from './ton.ts'

export interface Film {
  steps: Step[]
  i: number
  ziel: GameState
  wassili: boolean
  /** Vorschau: am Ende bleibt der jetzige Stand, die Partie läuft nicht weiter. */
  vorschau?: boolean
  /** Die einzelnen Schritte der Simulation. Die Wiedergabe zeigt sie sonst zusammen. */
  roh?: Step[]
  /** Neutronen, Wärmeteilchen und Schüsse fliegen in diesem Film gleichzeitig. */
  zusammen?: boolean
}

const FLUG = new Set(['Neutron', 'Wärme', 'Turbine', 'Verbraucher'])

/** Ein Flug nur, wenn der Schritt eine Linie hat. Leere und wirkungslose Schüsse haben keine. */
export function hatFlug(schritt: Step): boolean {
  return FLUG.has(schritt.titel) && (schritt.linie?.length ?? 0) >= 2
}

/** Ein Bild für die ganze Runde. Die Wirkung bleibt in der Reihenfolge der Simulation. */
export function rundeZusammen(steps: Step[], ziel: GameState): Step {
  const richtung = steps.find((schritt) => schritt.richtung)
  return {
    titel: richtung?.titel ?? 'Runde',
    zeilen: richtung?.zeilen ?? [{ text: 'Runde', ton: 'info' }],
    orte: [...new Set(steps.flatMap((schritt) => schritt.orte))],
    treffer: [...new Set(steps.flatMap((schritt) => schritt.treffer))],
    nachher: ziel,
    richtung: richtung?.richtung,
    muenzen: steps.find((schritt) => schritt.muenzen)?.muenzen,
  }
}

export interface Meldung {
  text: string
  ort?: Ort
  schlecht: boolean
  nr: number
}

/** Was am Rundenende ohne weiteren Handgriff passieren würde. */
export interface Blick {
  zeilen: { text: string; ton: LogEntry['ton'] }[]
  schmilzt: boolean
  /** Plätze, an denen etwas Schlechtes passiert. */
  treffer: number[]
  /** Grüne Scheiben im Fluss, wenn die Natur wirft, und die Wahrscheinlichkeit, dass die Partie dabei verloren geht. */
  natur: { scheiben: number; risiko: number }
  schritte: Step[]
  konten: Record<number, Konto>
  wirkungen: Wirkung[]
}

const DAUER = {
  ruhig: { schritt: 1700, zeile: 280, deckel: 2800, wurf: 700 },
  flott: { schritt: 800, zeile: 120, deckel: 1200, wurf: 420 },
  aus: { schritt: 0, zeile: 0, deckel: 0, wurf: 0 },
} as const

export const ortKey = (o: Ort): string => String(o)

/** Der Takt setzt die Konten nach dem Legen neu. Die Vorschau braucht den Anfang der Runde und alle Teile. */
export function kontenAusSchritten(steps: Step[]): Record<number, Konto> {
  const out: Record<number, Konto> = {}
  for (const st of steps) {
    if (!st.konten) continue
    for (const [key, k] of Object.entries(st.konten)) {
      const p = Number(key)
      const alt = out[p]
      if (!alt) {
        out[p] = { start: k.start, ende: k.ende, teile: k.teile.map((t) => ({ ...t })) }
        continue
      }
      if (k.start === alt.start) {
        alt.ende = k.ende
        alt.teile = k.teile.map((t) => ({ ...t }))
        continue
      }
      for (const t of k.teile) alt.teile.push({ ...t })
      alt.ende = k.ende
    }
  }
  return out
}

export function vorschau(s: GameState): Blick {
  const scheiben = s.fluss.gruen
  const risiko = naturRisiko(scheiben, s.balance.umweltGrenze)
  const zeilen: Blick['zeilen'] = [{ text: 'Nach den Handgriffen wählst du eine Richtung. Neutronen, Wärmeteilchen und die Schüsse fliegen nur dorthin.', ton: 'info' }]
  if (risiko > 0) zeilen.unshift({ text: `Die Natur wirft ${scheiben} grüne Scheiben: Zeigen mehr als ${s.balance.umweltGrenze} Kopf, ist die Partie verloren (${prozent(risiko)}).`, ton: risiko >= 0.2 ? 'schlimm' : 'warn' })
  return { zeilen, schmilzt: false, treffer: [], natur: { scheiben, risiko }, schritte: [], konten: {}, wirkungen: [] }
}

export function useSpiel(start: GameState | null, einst: Einstellungen, setEinst: (e: Einstellungen) => void) {
  const [s, setS] = useState<GameState | null>(start)
  const [zeige, setZeige] = useState<GameState | null>(start)
  const [film, setFilm] = useState<Film | null>(null)
  const [hand, setHand] = useState<Ort | null>(null)
  const [meldung, setMeldung] = useState<Meldung | null>(null)
  const [zuletzt, setZuletzt] = useState<Step[]>([])
  const [verlauf, setVerlauf] = useState<GameState[]>([])
  const [runden, setRunden] = useState<GameState[]>([])
  const [rekord, setRekord] = useState(false)
  /** Zuletzt gewählter Stabwert. Liegende Stäbe verstellt man direkt. */
  const [stabWert, setStabWert] = useState(1)
  const nr = useRef(0)

  const setze = useCallback((next: GameState | null) => {
    setS(next)
    setZeige(next)
    sicherePartie(next)
  }, [])

  const melde = useCallback((text: string, schlecht: boolean, ort?: Ort) => {
    if (!text) return
    setMeldung({ text, schlecht, ort, nr: ++nr.current })
  }, [])

  useEffect(() => {
    if (!meldung) return
    const t = setTimeout(() => setMeldung(null), 2200 + meldung.text.length * 35)
    return () => clearTimeout(t)
  }, [meldung])

  const fertig = useCallback(
    (f: Film) => {
      setFilm(null)
      if (f.vorschau) {
        setZeige(s)
        return
      }
      setze(f.ziel)
      setZuletzt(f.roh ?? f.steps)
      if (f.ziel.phase === 'ende') {
        if (f.ziel.ende?.art === 'schmelze' || f.ziel.ende?.art === 'verseucht') TON.schmelze()
        const p = f.ziel.players[0]
        if (f.ziel.solo) setRekord(trageRekordEin({ name: p.name, rubel: p.rubel, runden: f.ziel.runde, szenario: f.ziel.szenario }))
      }
    },
    [s, setze],
  )

  const starteFilm = useCallback(
    (ziel: GameState, steps: Step[], wassili: boolean) => {
      setHand(null)
      setMeldung(null)
      // Der neue Stand wird sofort gesichert. Wer mitten in der Animation neu lädt, verliert nichts.
      sicherePartie(ziel)
      if (steps.length === 0 || (einst.tempo === 'aus' && !einst.einzelschritt)) {
        fertig({ steps, i: 0, ziel, wassili })
        return
      }
      if (einst.einzelschritt || steps.some((schritt) => schritt.titel === 'Übergabe')) setFilm({ steps, i: 0, ziel, wassili, roh: steps })
      else setFilm({ steps: [rundeZusammen(steps, ziel)], i: 0, ziel, wassili, roh: steps, zusammen: true })
    },
    [einst.tempo, einst.einzelschritt, fertig],
  )

  const weiter = useCallback(() => {
    setFilm((f) => (f ? { ...f, i: Math.min(f.steps.length, f.i + 1) } : f))
  }, [])

  useEffect(() => {
    if (!film) return
    if (film.i >= film.steps.length) {
      fertig(film)
      return
    }
    const schritt = film.steps[film.i]
    const lage = film.zusammen ? (film.roh ?? film.steps) : [schritt]
    setZeige(schritt.nachher)
    if (lage.some((x) => x.titel === 'Kernschmelze' || (x.titel === 'Natur' && x.zeilen.some((z) => z.ton === 'schlimm')))) TON.alarm()
    else if (lage.some((x) => x.treffer.length > 0)) TON.rost()
    else if (lage.some((x) => x.zeilen.some((z) => z.text.includes('Rubel') && z.ton === 'gut'))) TON.geld()
    const d = DAUER[einst.tempo]
    if (einst.einzelschritt) return
    const wurf = schritt.titel === 'Richtung' && d.deckel > 0
    const muenzen = lage.some((x) => x.muenzen)
    const t = setTimeout(weiter, muenzen && d.deckel > 0 ? d.deckel * 2 : wurf ? d.wurf : Math.min(d.deckel, d.schritt + d.zeile * schritt.zeilen.length))
    return () => clearTimeout(t)
  }, [film, einst.tempo, einst.einzelschritt, fertig, weiter])

  const ueberspringen = useCallback(() => {
    if (film) fertig(film)
  }, [film, fertig])

  const zuruecksetzen = useCallback(() => {
    setHand(null)
    setMeldung(null)
    setVerlauf([])
    setRunden([])
    setZuletzt([])
    setFilm(null)
  }, [])

  const beginne = useCallback(
    (opt: Start) => {
      zuruecksetzen()
      setRekord(false)
      const start = { ...neuePartie(opt), begonnen: Date.now() }
      setze(start)
      const letzte = start.log.at(-1)
      if (letzte) melde(letzte.text, letzte.ton === 'schlimm')
    },
    [zuruecksetzen, setze, melde],
  )

  const lade = useCallback(
    (next: GameState | null) => {
      zuruecksetzen()
      setze(next)
    },
    [zuruecksetzen, setze],
  )

  /** Erster Tipp: aufnehmen. Gibt zurück, ob etwas in der Hand liegt. */
  const nimm = useCallback(
    (von: Ort): boolean => {
      if (!s || film || s.phase !== 'spiel') return false
      const grund = quelleGrund(s, von)
      if (grund) {
        melde(grund, true, von)
        TON.nein()
        return false
      }
      if (s.phase === 'spiel' && s.handgriffe <= 0) {
        melde('Keine Handgriffe mehr. Wähle eine Richtung.', true)
        TON.nein()
        return false
      }
      setMeldung(null)
      TON.nehmen()
      setHand(von)
      return true
    },
    [s, film, melde],
  )

  const legZurueck = useCallback(() => setHand(null), [])

  /** Zweiter Tipp: ablegen. */
  const lege = useCallback(
    (nach: Ort, von: Ort | null = hand): boolean => {
      if (!s || von === null || film) return false
      const r = ziehe(s, { von, nach, ...(von === 'kiste-stab' ? { wert: stabWert } : {}) })
      if (!r.ok) {
        melde(r.grund, true, nach)
        TON.nein()
        return false
      }
      setVerlauf((v) => [...v, s])
      setze(beendeWennNetzlos(r.state))
      setHand(null)
      TON.legen()
      if (r.text) melde(r.text, false, nach)
      return true
    },
    [s, hand, film, melde, setze, stabWert],
  )

  /** Einen liegenden Stab auf einen anderen Wert drehen. */
  const stelle = useCallback(
    (p: number, wert: number) => {
      if (!s || film) return
      const r = stelleStab(s, p, wert)
      if (!r.ok) {
        melde(r.grund, true, p)
        TON.nein()
        return
      }
      setVerlauf((v) => [...v, s])
      setze(r.state)
      setHand(null)
      TON.legen()
    },
    [s, film, melde, setze],
  )

  const waehleRundeRichtung = useCallback(
    (richtung: Richtung) => {
      if (!s || film || s.phase !== 'spiel') return
      if (mussUebergeben(s)) {
        melde('Keine Handgriffe mehr. Die Schicht ist vorbei, übergib.', true)
        return
      }
      TON.hebel()
      setHand(null)
      if (s.szenario === 'lehre' && !einst.einfuehrungFertig && istEingefuehrt(s)) setEinst({ ...einst, einfuehrungFertig: true })
      const a = rundeBeenden(s, false, false, true, richtung)
      setRunden((r) => [...r.slice(-60), verlauf[0] ?? s])
      setVerlauf([])
      starteFilm(a.state, a.steps, false)
    },
    [s, film, verlauf, einst, setEinst, melde, starteFilm],
  )

  const uebergib = useCallback(() => {
    if (!s || film) return
    const darf = darfUebergeben(s)
    if (!darf.ok) {
      melde(darf.grund, true)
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

  const zurueck = useCallback(() => {
    if (film) return
    const alt = verlauf[verlauf.length - 1]
    if (!alt) return
    setHand(null)
    setVerlauf((v) => v.slice(0, -1))
    setze(alt)
    TON.nehmen()
  }, [film, verlauf, setze])

  const rundeZurueck = useCallback(() => {
    const alt = runden[runden.length - 1]
    if (!alt) return
    setHand(null)
    setFilm(null)
    setVerlauf([])
    setRunden((r) => r.slice(0, -1))
    setZuletzt([])
    setze(alt)
  }, [runden, setze])

  const antritt = useCallback(() => {
    if (s) setze(antreten(s))
  }, [s, setze])

  const beendePartie = useCallback(() => {
    if (!s) return
    setHand(null)
    setFilm(null)
    const ende = stilllegen(s)
    setRekord(ende.solo ? trageRekordEin({ name: ende.players[0].name, rubel: ende.players[0].rubel, runden: ende.runde, szenario: ende.szenario }) : false)
    setze(ende)
  }, [s, setze])

  /** Direkte Änderung aus dem Konstruktionsbüro. */
  const aendere = useCallback(
    (next: GameState) => {
      setHand(null)
      if (s) setVerlauf((v) => [...v, s])
      setze(next)
    },
    [s, setze],
  )

  const blick = useMemo(() => (s && s.phase === 'spiel' ? vorschau(s) : null), [s])

  const zeigeTakt = useCallback(() => {
    if (!s || film || !blick || blick.schritte.length === 0) return
    setHand(null)
    setFilm({ steps: blick.schritte, i: 0, ziel: s, wassili: false, vorschau: true, roh: blick.schritte })
  }, [s, film, blick])

  const ziele = useMemo(() => {
    const out = new Set<string>()
    if (!s || film) return out
    if (hand !== null) for (const o of zieleVon(s, hand)) out.add(ortKey(o))
    return out
  }, [s, film, hand])

  return {
    s, zeige, film, hand, meldung, zuletzt, ziele, blick, rekord, stabWert, tempo: einst.tempo,
    kannZurueck: verlauf.length > 0 && !film, kannRundeZurueck: runden.length > 0,
    beginne, lade, nimm, legZurueck, lege, stelle, setStabWert, waehleRundeRichtung, uebergib, zurueck, rundeZurueck, antritt, beendePartie, aendere,
    weiter, ueberspringen, zeigeTakt, melde,
  }
}

export type Spiel = ReturnType<typeof useSpiel>
