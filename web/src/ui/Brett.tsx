import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { feld } from '../game/anlage.ts'
import { griffe, pruefe } from '../game/moves.ts'
import { anlagenWege } from '../game/wege.ts'
import type { Chip, Fam, GameState, Tile } from '../game/types.ts'
import { aufbau, naechsteFam, zelleBei } from './aufbau.ts'
import { nimmAusGitter } from '../game/gitter.ts'
import { leitung, nachbarn, weg } from './leitungen.ts'
import { handWuerfe } from '../game/wasser.ts'
import { ChipSvg } from './Chip.tsx'
import { Feld, FeldDefs } from './Feld.tsx'
import { besteLage, type Lage } from './layout.ts'
import { feldUnter } from './treffer.ts'
import type { Spiel } from './useSpiel.ts'

interface Props {
  spiel: Spiel
  zeige: GameState
  onInfo: (tileId: string) => void
  /** Felder, auf die die Einführung zeigt. */
  zeigt: { von?: string; nach?: string; n?: number; fam?: Fam; platz?: number }
  vorschauAn: boolean
}

const VERTRETER: Record<Fam, Chip> = {
  wasser: 'wasser', dampf: 'dampf', uran: 'uran', absorption: 'absorption', waerme: 'waerme', schwarz: 'schwarz', dreh: 'dreh', stecker: 'stecker', strom: 'strom',
}

const SORTEN: Partial<Record<Fam, Chip[]>> = {
  wasser: ['strahl', 'wasser', 'schmutz'],
  dampf: ['strahldampf', 'dampf', 'strahlabdampf', 'abdampf'],
  uran: ['uran', 'xenon'],
  absorption: ['absorption'],
  waerme: ['waerme'],
}

/** Was aus der Kammer in die Hand käme, vom angetippten Platz aus. */
export function kammerHand(t: Tile, fam: Fam, k: number, platz?: number): { chips: Chip[]; wuerfe: number[] } {
  const kopie: Tile = { ...t, chips: { ...t.chips }, gitter: t.gitter?.map((z) => (z ? { ...z } : null)) }
  const out = { chips: [] as Chip[], wuerfe: [] as number[] }
  for (let i = 0; i < k; i++) {
    const z = nimmAusGitter(kopie, SORTEN[fam] ?? [], platz)
    if (!z) break
    out.chips.push(z.chip)
    out.wuerfe.push(z.wurf)
  }
  return out
}

/** Welche Chips man konkret in der Hand hält, damit strahlendes Wasser auch in der Hand strahlt. */
export function handChips(t: Tile, fam: Fam, k: number): Chip[] {
  if (t.kind === 'fluss' || fam === 'strom') return Array.from({ length: k }, () => VERTRETER[fam])
  const sorten: Chip[] =
    fam === 'wasser' ? ['strahl', 'wasser', 'schmutz'] : fam === 'dampf' ? ['strahlabdampf', 'abdampf', 'strahldampf', 'dampf'] : fam === 'uran' ? ['uran', 'xenon'] : [VERTRETER[fam]]
  const out: Chip[] = []
  for (const c of sorten) for (let i = 0; i < (t.chips[c] ?? 0) && out.length < k; i++) out.push(c)
  return out
}

function useGroesse(): [React.RefObject<HTMLDivElement | null>, { b: number; h: number }] {
  const ref = useRef<HTMLDivElement>(null)
  const [g, setG] = useState({ b: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const messen = () => setG({ b: el.clientWidth, h: el.clientHeight })
    messen()
    const ro = new ResizeObserver(messen)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, g]
}

export function Brett({ spiel, zeige, onInfo, zeigt, vorschauAn }: Props) {
  const { s, hand, ziele, film, meldung, neu, blick, karte } = spiel
  const [ref, g] = useGroesse()
  const lage: Lage = useMemo(() => besteLage(zeige.tiles, g.b, g.h), [zeige.tiles, g.b, g.h])
  const klein = lage.w < 150
  const [ueber, setUeber] = useState<string | null>(null)
  const [maus, setMaus] = useState(false)
  /** Chip unter der Maus, solange noch nichts aufgenommen ist. */
  const [schwebt, setSchwebt] = useState<{ id: string; fam: Fam } | null>(null)
  const geist = useRef<HTMLDivElement>(null)
  const druck = useRef<{ x: number; y: number; id: string | null; fam: Fam | null; zelle?: number; zieht: boolean; typ: string; lang?: ReturnType<typeof setTimeout>; info: boolean; schalter: boolean } | null>(null)
  const letztesNein = useRef<{ id: string; wann: number } | null>(null)

  const ort = useCallback((id: string) => lage.punkte[zeige.tiles.findIndex((t) => t.id === id)], [lage, zeige.tiles])

  const trifft = useCallback(
    (clientX: number, clientY: number): { t: Tile; x: number; y: number } | null => {
      const r = ref.current?.getBoundingClientRect()
      if (!r || lage.w === 0) return null
      const treffer = feldUnter(zeige.tiles, lage, clientX - r.left, clientY - r.top)
      const t = treffer ? zeige.tiles[treffer.index] : undefined
      return treffer && t ? { t, x: treffer.x, y: treffer.y } : null
    },
    [ref, lage, zeige.tiles],
  )

  const zelleBeiTipp = useCallback(
    (t: Tile, x: number, y: number): number | undefined => {
      if (!s || t.kind !== 'kammer') return undefined
      const echt = feld(s, t.id)
      return echt ? zelleBei(aufbau(s, echt, klein), x, y) : undefined
    },
    [s, klein],
  )

  const famBei = useCallback(
    (t: Tile, x: number, y: number): Fam | null => {
      if (!s) return null
      const echt = feld(s, t.id)
      if (!echt) return null
      const vorgabe = zeigt.von === t.id ? (zeigt.fam ?? null) : null
      return naechsteFam(aufbau(s, echt, klein), x, y, griffe(s, echt).map((q) => q.fam), t.kind === 'turbine', t.kind === 'fluss', vorgabe)
    },
    [s, klein, zeigt.von, zeigt.fam],
  )

  const bewegeGeist = (x: number, y: number) => {
    if (geist.current) geist.current.style.transform = `translate(${x}px, ${y}px)`
  }

  const wunsch = (id: string, fam: Fam) => (zeigt.von === id && zeigt.n && (!zeigt.fam || zeigt.fam === fam) ? zeigt.n : undefined)

  const tippe = (t: Tile, fam: Fam | null, zelle?: number) => {
    if (karte !== null) {
      if (ziele.has(t.id)) spiel.spiele(karte, t.id)
      else spiel.waehleKarte(null)
      return
    }
    if (hand) {
      if (t.id === hand.from && t.kind === 'kammer' && zelle !== undefined && zelle !== hand.platz && s) {
        const echt = feld(s, t.id)
        if (echt && !echt.gitter?.[zelle]) {
          spiel.lege(t.id, hand, zelle)
          return
        }
        if (fam) {
          spiel.nimm(t.id, fam, undefined, zelle)
          return
        }
      }
      if (t.id === hand.from) {
        if (fam && (fam !== hand.fam || hand.max > 1)) spiel.nimm(t.id, fam)
        else spiel.legZurueck()
        return
      }
      if (!ziele.has(t.id)) {
        const nochmal = letztesNein.current?.id === t.id && Date.now() - letztesNein.current.wann < 2500
        if (nochmal && fam) {
          letztesNein.current = null
          spiel.nimm(t.id, fam, undefined, zelle)
          return
        }
        letztesNein.current = { id: t.id, wann: Date.now() }
      }
      spiel.lege(t.id, hand, zelle)
      return
    }
    if (fam) spiel.nimm(t.id, fam, wunsch(t.id, fam), zelle)
    else onInfo(t.id)
  }

  const runter = (e: RPointerEvent) => {
    if (film) {
      spiel.weiter()
      return
    }
    if (e.button !== 0) return
    const tr = trifft(e.clientX, e.clientY)
    setMaus(e.pointerType === 'mouse')
    if (!tr) {
      if (hand || karte !== null) spiel.legZurueck()
      return
    }
    const info = tr.y > 72 && Math.abs(tr.x) < 24
    const schalter = tr.t.kind === 'turbine' && tr.y > -34 && tr.y < -8 && Math.abs(tr.x) < 36
    const fam = schalter ? null : famBei(tr.t, tr.x, tr.y)
    const zelle = zelleBeiTipp(tr.t, tr.x, tr.y)
    druck.current = { x: e.clientX, y: e.clientY, id: tr.t.id, fam, zelle, zieht: false, typ: e.pointerType, info, schalter }
    if (!hand && karte === null && !schalter) {
      druck.current.lang = setTimeout(() => {
        if (druck.current && !druck.current.zieht) {
          druck.current = null
          onInfo(tr.t.id)
        }
      }, 550)
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const bewegt = (e: RPointerEvent) => {
    const tr = film ? null : trifft(e.clientX, e.clientY)
    const id = tr?.t.id ?? null
    if (id !== ueber && (e.pointerType === 'mouse' || druck.current?.zieht)) setUeber(id)
    if (e.pointerType === 'mouse' && !hand && karte === null && !film) {
      const fam = tr ? famBei(tr.t, tr.x, tr.y) : null
      const next = fam && tr ? { id: tr.t.id, fam } : null
      if (next?.id !== schwebt?.id || next?.fam !== schwebt?.fam) setSchwebt(next)
    } else if (schwebt) setSchwebt(null)
    bewegeGeist(e.clientX, e.clientY)
    const d = druck.current
    if (!d || d.zieht || !d.id || d.schalter || !d.fam) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > (d.typ === 'mouse' ? 7 : 12)) {
      clearTimeout(d.lang)
      if (karte !== null) return
      d.zieht = true
      setMaus(true)
      if (!hand || hand.from !== d.id || hand.fam !== d.fam) spiel.nimm(d.id, d.fam, wunsch(d.id, d.fam), d.zelle)
    }
  }

  const hoch = (e: RPointerEvent) => {
    const d = druck.current
    druck.current = null
    if (!d || !d.id) return
    clearTimeout(d.lang)
    const tr = trifft(e.clientX, e.clientY)
    if (d.zieht) {
      setMaus(d.typ === 'mouse')
      setUeber(null)
      const ziel = tr ? zelleBeiTipp(tr.t, tr.x, tr.y) : undefined
      if (tr && tr.t.id !== d.id) {
        if (!spiel.lege(tr.t.id, undefined, ziel)) spiel.legZurueck()
      } else if (tr && tr.t.kind === 'kammer' && ziel !== undefined && ziel !== d.zelle && s && !feld(s, tr.t.id)?.gitter?.[ziel]) {
        if (!spiel.lege(tr.t.id, undefined, ziel)) spiel.legZurueck()
      } else spiel.legZurueck()
      return
    }
    const t = zeige.tiles.find((x) => x.id === d.id)
    if (!t || !tr || tr.t.id !== d.id) return
    if (d.info && !hand && karte === null) {
      onInfo(t.id)
      return
    }
    if (!hand && karte === null && d.schalter) {
      spiel.schalteKopplung()
      return
    }
    tippe(t, d.fam, d.zelle)
  }

  // Der Geist folgt der Maus auch über Leisten hinweg.
  useEffect(() => {
    if (!hand) return
    const f = (e: PointerEvent) => bewegeGeist(e.clientX, e.clientY)
    window.addEventListener('pointermove', f)
    return () => window.removeEventListener('pointermove', f)
  }, [hand])

  const quelle = hand && s ? feld(s, hand.from) : undefined
  const ausKammer = hand && quelle?.kind === 'kammer' ? kammerHand(quelle, hand.fam, hand.n, hand.platz) : null
  const chips = ausKammer ? ausKammer.chips : hand && quelle ? handChips(quelle, hand.fam, hand.n) : []
  const wuerfe = ausKammer ? ausKammer.wuerfe : hand && quelle ? handWuerfe(quelle, chips) : []
  const schritt = film ? film.steps[film.i] : undefined
  const treffer = film ? (film.fliegt ? [] : (schritt?.treffer ?? [])) : neu
  const aktivZiel = hand && ueber && ziele.has(ueber) && s ? pruefe(s, hand.fam, hand.from, ueber) : null

  return (
    <div
      ref={ref}
      className={`brett ${hand || karte !== null ? 'traegt' : ''} ${klein ? 'klein' : ''}`}
      onPointerDown={runter}
      onPointerMove={bewegt}
      onPointerUp={hoch}
      onPointerCancel={() => {
        clearTimeout(druck.current?.lang)
        if (druck.current?.zieht) spiel.legZurueck()
        druck.current = null
      }}
      onPointerLeave={() => {
        setUeber(null)
        setSchwebt(null)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        if (hand || karte !== null) {
          spiel.legZurueck()
          return
        }
        const tr = trifft(e.clientX, e.clientY)
        if (tr && !film) onInfo(tr.t.id)
      }}
    >
      <FeldDefs />
      {lage.w > 0 &&
        zeige.tiles.map((t, i) => {
          const p = lage.punkte[i]
          if (!p) return null
          const rolle = hand?.from === t.id ? 'quelle' : hand || karte !== null ? (ziele.has(t.id) ? 'ziel' : 'nein') : ''
          const warnung = !film && !hand && karte === null ? blick?.warnungen[t.id] : undefined
          const zeiger = !film && (zeigt.von === t.id && !hand ? 'zeigt' : zeigt.nach === t.id && (hand?.from === zeigt.von || !zeigt.von) ? 'zeigt' : '')
          return (
            <div
              key={t.id}
              role="button"
              tabIndex={film ? -1 : 0}
              data-feld={t.id}
              aria-label={t.name}
              className={`feld ${rolle} ${zeiger} ${treffer.includes(t.id) ? 'getroffen' : ''} ${ueber === t.id && !film ? 'ueber' : ''} ${warnung?.stufe === 'schlimm' ? 'gefahr' : ''}`}
              style={{ width: lage.w * 0.975, height: lage.w * 0.975 * 1.19, transform: `translate(${p.x - lage.w * 0.4875}px, ${p.y - lage.w * 0.4875 * 1.16}px)` }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                if (s) tippe(t, hand?.from === t.id ? hand.fam : (griffe(s, feld(s, t.id) ?? t)[0]?.fam ?? null))
              }}
            >
              <Feld s={zeige} t={t} klein={klein} rolle={rolle} gehoben={hand?.from === t.id ? { fam: hand.fam, n: hand.n, platz: hand.platz } : undefined} markiert={!film && zeigt.nach === t.id && (!hand || hand.from === zeigt.von) ? zeigt.platz : undefined} />
              {warnung && (
                <span className={`schild ${warnung.stufe} ${p.x < g.b * 0.16 ? 'links' : p.x > g.b * 0.84 ? 'rechts' : ''}`} role="status">
                  {warnung.text}
                </span>
              )}
              {meldung?.tileId === t.id && (
                <span key={meldung.nr} className={`blase ${meldung.schlecht ? 'schlecht' : ''} ${p.x < g.b * 0.25 ? 'links' : p.x > g.b * 0.75 ? 'rechts' : ''}`} role="alert">
                  {meldung.text}
                </span>
              )}
              {aktivZiel?.hinweis && ueber === t.id && meldung?.tileId !== t.id && (
                <span className={`blase ${aktivZiel.gefahr ? 'schlecht' : ''} ${p.x < g.b * 0.25 ? 'links' : p.x > g.b * 0.75 ? 'rechts' : ''}`}>{aktivZiel.hinweis}</span>
              )}
            </div>
          )
        })}
      {lage.punkte.length > 1 && s && <Grundnetz s={zeige} lage={lage} />}
      {hand && s && <Leitungen s={s} lage={lage} von={hand.from} fam={hand.fam} ziele={[...ziele.keys()]} aktiv={ueber} />}
      {!hand && !film && schwebt && s && karte === null && (
        <Leitungen s={s} lage={lage} von={schwebt.id} fam={schwebt.fam} ziele={zieleVon(s, schwebt.id, schwebt.fam)} leise />
      )}
      {!hand && !film && !schwebt && zeigt.von && zeigt.nach && s && (
        <Leitungen s={s} lage={lage} von={zeigt.von} fam={famZwischen(s, zeigt.von, zeigt.nach) ?? 'wasser'} ziele={[zeigt.nach]} leise />
      )}
      {!hand && !film && vorschauAn && blick && s && <Vorschaupfeile s={s} spiel={spiel} ort={ort} w={lage.w} />}
      {film?.fliegt && schritt && <Flug key={`${film.i}-${schritt.titel}`} schritt={schritt} ort={ort} w={lage.w} />}
      {hand && chips.length > 0 && (maus ? (
        <div ref={geist} className="geist" style={{ transform: 'translate(-300px, -300px)' }}>
          <Faecher chips={chips} wuerfe={wuerfe} groesse={Math.max(30, lage.w * 0.2)} />
        </div>
      ) : (
        ort(hand.from) && (
          <div className="schweb" style={{ transform: `translate(${ort(hand.from).x}px, ${ort(hand.from).y - lage.w * 0.42}px)` }}>
            <Faecher chips={chips} wuerfe={wuerfe} groesse={Math.max(30, lage.w * 0.24)} />
          </div>
        )
      ))}
    </div>
  )
}

export function Faecher({ chips, groesse, wuerfe }: { chips: Chip[]; groesse: number; wuerfe?: number[] }) {
  return (
    <span className="faecher" style={{ '--g': `${groesse}px` } as React.CSSProperties}>
      {chips.map((c, i) => (
        <ChipSvg key={i} chip={c} groesse={groesse} wurf={wuerfe?.[i] ?? 0} />
      ))}
    </span>
  )
}

const FARBE: Record<Fam, string> = {
  wasser: '#3d9ad4',
  dampf: '#f3eef1',
  uran: '#86c43a',
  absorption: '#c5c7c0',
  waerme: '#e45d42',
  schwarz: '#d9cbb0',
  dreh: '#e4e6df',
  stecker: '#f0b429',
  strom: '#e0b04a',
}

const HOLZ = '#3a2416'

function kurve(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const h = Math.min(60, d * 0.18)
  return `M${a.x} ${a.y}Q${mx + ((b.y - a.y) / d) * h} ${my - ((b.x - a.x) / d) * h} ${b.x} ${b.y}`
}

function zieleVon(s: GameState, from: string, fam: Fam): string[] {
  return s.tiles.filter((t) => t.id !== from && pruefe(s, fam, from, t.id).max > 0).map((t) => t.id)
}

export function famZwischen(s: GameState, von: string, nach: string): Fam | null {
  const t = feld(s, von)
  if (!t) return null
  for (const g of griffe(s, t)) if (pruefe(s, g.fam, von, nach).max > 0) return g.fam
  return null
}

const FAM_FOLGE: Fam[] = ['wasser', 'dampf', 'uran', 'absorption', 'waerme', 'schwarz', 'dreh', 'stecker', 'strom']

/** Jeder erlaubte Chipweg bleibt sichtbar, auch wenn Start und Ziel nicht benachbart sind. */
function Grundnetz({ s, lage }: { s: GameState; lage: Lage }) {
  const graph = useMemo(() => nachbarn(lage.punkte, lage.w), [lage])
  const { wege, rueck } = useMemo(() => {
    const alle = anlagenWege(s)
    const hin = new Set(alle.map((w) => `${w.fam}:${w.von}:${w.nach}`))
    return {
      wege: alle.filter((w) => w.von < w.nach || !hin.has(`${w.fam}:${w.nach}:${w.von}`)),
      rueck: hin,
    }
  }, [s])
  const dick = Math.max(4.5, lage.w * 0.038)
  return (
    <svg className="leitungen grund" width={lage.breite} height={lage.hoehe} aria-hidden="true">
      {wege.map((wegstueck) => {
        const iVon = s.tiles.findIndex((t) => t.id === wegstueck.von)
        const iNach = s.tiles.findIndex((t) => t.id === wegstueck.nach)
        if (iVon < 0 || iNach < 0) return null
        const kette = weg(graph, iVon, iNach)
        const rohr = leitung(lage.punkte, kette, lage.w, graph)
        if (!rohr.d || kette.length < 2) return null
        const beide = rueck.has(`${wegstueck.fam}:${wegstueck.nach}:${wegstueck.von}`)
        const spur = FAM_FOLGE.indexOf(wegstueck.fam) - 3
        const punkte = versetzt(rohr.punkte, spur * Math.max(2.2, lage.w * 0.016))
        const d = punkte.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
        const farbe = FARBE[wegstueck.fam]
        const breite = wegstueck.fam === 'schwarz' ? dick * 0.62 : dick
        const lasche = Math.max(16, lage.w * 0.2)
        return (
          <g key={`${wegstueck.fam}:${wegstueck.von}:${wegstueck.nach}`} data-leitung={`${wegstueck.fam}:${wegstueck.von}:${wegstueck.nach}`} opacity={wegstueck.fam === 'schwarz' ? 0.78 : 1}>
            {kette.length > 2 && (
              <>
                <path d={d} stroke={HOLZ} strokeWidth={breite + 3.2} strokeLinejoin="round" strokeLinecap="round" />
                <path d={d} stroke={farbe} strokeWidth={breite} strokeLinejoin="round" strokeLinecap="round" />
              </>
            )}
            {kette.slice(0, -1).map((von, hop) => {
              const a = lage.punkte[von]
              const b = lage.punkte[kette[hop + 1]]
              const fuge = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
              const kante = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
              const schub = spur * Math.max(3.2, lage.w * 0.028)
              return (
                <g key={`${von}-${kette[hop + 1]}`} transform={`translate(${fuge.x} ${fuge.y}) rotate(${kante}) translate(${schub} 0)`}>
                  <rect x={-breite * 0.95} y={-lasche / 2} width={breite * 1.9} height={lasche} rx={breite * 0.45} fill={HOLZ} />
                  <rect x={-breite * 0.55} y={-lasche / 2 + 2} width={breite * 1.1} height={lasche - 4} rx={breite * 0.28} fill={farbe} />
                </g>
              )
            })}
            <Pfeil x={rohr.spitze.x} y={rohr.spitze.y} winkel={rohr.winkel} farbe={farbe} groesse={Math.max(8, lage.w * 0.06)} />
            {beide && (
              <Pfeil
                x={lage.punkte[iVon].x + (punkte[0].x - lage.punkte[iVon].x) * 0.92}
                y={lage.punkte[iVon].y + (punkte[0].y - lage.punkte[iVon].y) * 0.92}
                winkel={rohr.winkel + 180}
                farbe={farbe}
                groesse={Math.max(8, lage.w * 0.06)}
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

function versetzt(punkte: { x: number; y: number }[], abstand: number): { x: number; y: number }[] {
  if (punkte.length < 2 || abstand === 0) return punkte
  return punkte.map((p, i) => {
    const a = punkte[Math.max(0, i - 1)]
    const b = punkte[Math.min(punkte.length - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    return { x: p.x + (-dy / len) * abstand, y: p.y + (dx / len) * abstand }
  })
}

function Pfeil({ x, y, winkel, farbe, groesse }: { x: number; y: number; winkel: number; farbe: string; groesse: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${winkel})`}>
      <path d={`M${-groesse} ${-groesse * 0.55} L0 0 L${-groesse} ${groesse * 0.55} Z`} fill={HOLZ} />
      <path d={`M${-groesse * 0.72} ${-groesse * 0.32} L${-groesse * 0.12} 0 L${-groesse * 0.72} ${groesse * 0.32} Z`} fill={farbe} />
    </g>
  )
}

/** Leitungen wie auf einem Fließschema: nur zu Feldern, die den Chip aufnehmen. */
function Leitungen({
  s,
  lage,
  von,
  fam,
  ziele,
  aktiv,
  leise,
}: {
  s: GameState
  lage: Lage
  von: string
  fam: Fam
  ziele: string[]
  aktiv?: string | null
  leise?: boolean
}) {
  const graph = useMemo(() => nachbarn(lage.punkte, lage.w), [lage])
  const iVon = s.tiles.findIndex((t) => t.id === von)
  const dick = Math.max(6, lage.w * 0.05)
  const farbe = FARBE[fam]
  return (
    <svg className={`leitungen ${leise ? 'leise' : ''}`} width={lage.breite} height={lage.hoehe} aria-hidden="true">
      {ziele.map((id) => {
        const iNach = s.tiles.findIndex((t) => t.id === id)
        if (iVon < 0 || iNach < 0) return null
        const kette = weg(graph, iVon, iNach)
        const { d, pfeil, spitze, winkel } = leitung(lage.punkte, kette, lage.w, graph)
        if (!d || kette.length < 2) return null
        const betont = !aktiv || aktiv === id || !ziele.includes(aktiv)
        const a = Math.max(11, Math.hypot(spitze.x - pfeil.x, spitze.y - pfeil.y) + lage.w * 0.012)
        const vor = lage.punkte[kette[kette.length - 2]]
        const ziel = lage.punkte[iNach]
        const fuge = { x: (vor.x + ziel.x) / 2, y: (vor.y + ziel.y) / 2 }
        const kante = (Math.atan2(ziel.y - vor.y, ziel.x - vor.x) * 180) / Math.PI
        const lasche = Math.max(16, lage.w * 0.24)
        return (
          <g key={id} opacity={betont ? (leise ? 0.96 : 1) : 0.34}>
            <g transform={`translate(${fuge.x} ${fuge.y}) rotate(${kante})`}>
              <rect x={-dick * 0.85} y={-lasche / 2} width={dick * 1.7} height={lasche} rx={dick * 0.45} fill={HOLZ} />
              <rect x={-dick * 0.48} y={-lasche / 2 + 2.2} width={dick * 0.96} height={lasche - 4.4} rx={dick * 0.28} fill={farbe} />
            </g>
            <path d={d} stroke={HOLZ} strokeWidth={dick + 4} strokeLinejoin="round" strokeLinecap="butt" />
            <path d={d} stroke={farbe} strokeWidth={dick} strokeLinejoin="round" strokeLinecap="butt" />
            <path d={d} stroke="#fff" strokeOpacity=".55" strokeWidth={dick * 0.28} strokeDasharray="4 16" strokeLinecap="butt" className="stroemt" />
            <g transform={`translate(${spitze.x} ${spitze.y}) rotate(${winkel})`}>
              <path d={`M${-a} ${-a * 0.62} L0 0 L${-a} ${a * 0.62} Z`} fill={HOLZ} />
              <path d={`M${-a * 0.78} ${-a * 0.38} L${-a * 0.16} 0 L${-a * 0.78} ${a * 0.38} Z`} fill={farbe} />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

/** Fliegende Chips eines Schritts. */
function Flug({ schritt, ort, w }: { schritt: Spiel['zuletzt'][number]; ort: (id: string) => { x: number; y: number } | undefined; w: number }) {
  const teile = schritt.flows.flatMap((f, fi) => {
    const a = ort(f.from)
    const b = ort(f.to)
    if (!a || !b) return []
    return Array.from({ length: Math.min(6, f.n) }, (_, i) => ({ key: `${fi}-${i}`, a, b, chip: f.chip, verzug: fi * 40 + i * 55 }))
  })
  return (
    <>
      {teile.map((t) => (
        <span
          key={t.key}
          className="flug"
          style={{ '--ax': `${t.a.x}px`, '--ay': `${t.a.y}px`, '--bx': `${t.b.x}px`, '--by': `${t.b.y}px`, '--hub': `${-Math.min(70, w * 0.35)}px`, animationDelay: `${t.verzug}ms` } as React.CSSProperties}
        >
          <ChipSvg chip={t.chip} groesse={Math.max(22, w * 0.17)} />
        </span>
      ))}
    </>
  )
}

/** Was am Rundenende von selbst fließen wird, als Pfeile mit Zahlen. */
function Vorschaupfeile({ s, spiel, ort, w }: { s: GameState; spiel: Spiel; ort: (id: string) => { x: number; y: number } | undefined; w: number }) {
  const flows = useMemo(() => spiel.blick?.fluesse ?? [], [spiel.blick])
  const zahl = Math.max(20, w * 0.15)
  const r = ort(s.tiles[0].id)
  if (!r) return null
  return (
    <svg className="leitungen vorschau" width="100%" height="100%" aria-hidden="true">
      <defs>
        <marker id="spitze" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0L10 5L0 10Z" fill="#fff6dc" />
        </marker>
      </defs>
      {flows.map((f, i) => {
        const a = ort(f.from)
        const b = ort(f.to)
        if (!a || !b) return null
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
        const h = Math.min(60, d * 0.18)
        const mx = (a.x + b.x) / 2 + ((b.y - a.y) / d) * h * 0.5
        const my = (a.y + b.y) / 2 - ((b.x - a.x) / d) * h * 0.5
        return (
          <g key={i}>
            <path d={kurve(a, b)} stroke="#1d1a17" strokeWidth={Math.max(6, w * 0.05)} />
            <path d={kurve(a, b)} stroke="#fff6dc" strokeWidth={Math.max(3, w * 0.025)} markerEnd="url(#spitze)" strokeDasharray="9 7" className="stroemt" />
            <circle cx={mx} cy={my} r={zahl * 0.62} fill="#1d1a17" />
            <text x={mx} y={my + zahl * 0.27} textAnchor="middle" fontSize={zahl * 0.78} fill="#fff6dc" className="f-zahl">
              {f.n}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
