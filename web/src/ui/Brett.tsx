import { useEffect, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { RICHTUNG_TEXT, W8_PHASEN } from '../game/ausbreitung.ts'
import { nachbarn } from '../game/brett.ts'
import type { Ablage, GameState, Ort } from '../game/types.ts'
import { verbunden } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import { ABLAGE_TITEL, prozent, stueckName } from './erklaerung.ts'
import { brettMass, mitte } from './geometrie.ts'
import { Scheibe, StueckBild, TurbineBild, Wuerfel, WuerfelDrehung } from './Stueck.tsx'
import { ortKey, type Spiel } from './useSpiel.ts'

export interface Zeigt {
  von?: Ort
  nach?: Ort
}

export type InfoZiel = Ort | 'netz'

interface Props {
  spiel: Spiel
  zeige: GameState
  zeigt: Zeigt
  onInfo: (o: InfoZiel) => void
}

function Pfeil({ x, y, text, richtung }: { x: number; y: number; text: string; richtung?: string }) {
  const d = richtung === 'NS' ? 'M0 -0.16 V0.16 M-0.08 0.06 L0 0.16 L0.08 0.06' : richtung === 'SN' ? 'M0 0.16 V-0.16 M-0.08 -0.06 L0 -0.16 L0.08 -0.06' : richtung === 'WO' ? 'M-0.16 0 H0.16 M0.06 -0.08 L0.16 0 L0.06 0.08' : 'M0.16 0 H-0.16 M-0.06 -0.08 L-0.16 0 L-0.06 0.08'
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={d} fill="none" stroke="#f4efe4" strokeWidth={0.06} strokeLinecap="round" strokeLinejoin="round" />
      <text x={0.28} y={0.08} className="w8-pfeil">{text}</text>
    </g>
  )
}

function Flug({ brett, linie, art, dauer }: { brett: { breite: number }; linie: number[]; art: 'neutron' | 'waerme' | 'turbine' | 'verbrauch'; dauer: number }) {
  const start = mitte(brett, linie[0])
  const ziel = mitte(brett, linie[linie.length - 1])
  const ref = useRef<SVGCircleElement>(null)
  useEffect(() => {
    ref.current?.querySelectorAll('animate').forEach((flug) => flug.beginElement())
  }, [linie, dauer])
  const klasse = art === 'neutron' ? 'neutron-flug' : art === 'waerme' ? 'teilchen-flug' : art === 'turbine' ? 'turbinen-flug' : 'verbrauch-flug'
  return (
    <circle ref={ref} className={klasse} r={0.14} cx={start.x} cy={start.y} pointerEvents="none">
      <animate attributeName="cx" from={start.x} to={ziel.x} dur={`${dauer}ms`} begin="indefinite" fill="freeze" />
      <animate attributeName="cy" from={start.y} to={ziel.y} dur={`${dauer}ms`} begin="indefinite" fill="freeze" />
    </circle>
  )
}

const FLUSS_HOEHE = 1.2
const W8_TEXT: Record<number, [string, string]> = Object.fromEntries(Object.entries(W8_PHASEN).map(([w8, phasen]) => [w8, [RICHTUNG_TEXT[phasen[0]], RICHTUNG_TEXT[phasen[1]]]]))
/** Ab dieser Fingerbewegung gilt die Geste als Ziehen, darunter als Tippen. */
const ZUG_SCHWELLE = 28
/** Ab hier bricht langes Drücken ab, noch bevor gezogen wird. */
const LANG_SCHWELLE = 10

/** Fläche für Brett und Ablagen. Tippen, Ziehen, langes Drücken und Rechtsklick laufen hier zusammen. */
export function Spielflaeche({ spiel, zeige, zeigt, onInfo, children }: Props & { children?: ReactNode }) {
  const { s, hand, film, ziele } = spiel
  const druck = useRef<{ ort: Ort; x: number; y: number; gezogen: boolean; aufgenommen: boolean; lang?: ReturnType<typeof setTimeout>; langGedrueckt?: boolean } | null>(null)

  const ortBei = (x: number, y: number): Ort | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-ort]')
    const roh = el?.getAttribute('data-ort')
    if (roh === null || roh === undefined) return null
    return /^\d+$/.test(roh) ? Number(roh) : (roh as Ablage)
  }

  const tippe = (o: Ort) => {
    if (!s) return
    if (film) {
      spiel.weiter()
      return
    }
    if (s.phase !== 'spiel') return
    if (typeof o === 'number' && s.plaetze[o]?.teil === 'netz' && hand === null) {
      onInfo('netz')
      return
    }
    if (hand !== null) {
      if (o === hand) spiel.legZurueck()
      else if (ziele.has(ortKey(o))) spiel.lege(o)
      else if (typeof o === 'number' && s.plaetze[o] && !quelleGrund(s, o)) spiel.nimm(o)
      else spiel.lege(o)
      return
    }
    if ((typeof o === 'number' && !s.plaetze[o]) || quelleGrund(s, o)) {
      if (typeof o === 'number' && s.plaetze[o]) spiel.melde(quelleGrund(s, o) ?? '', true, o)
      onInfo(o)
      return
    }
    spiel.nimm(o)
  }

  const darfZiehen = (o: Ort) =>
    !!s && !film && s.phase === 'spiel' && hand === null && !quelleGrund(s, o) && !(typeof o === 'number' && !s.plaetze[o])

  const beginneZug = (d: NonNullable<typeof druck.current>) => {
    if (d.gezogen) return
    d.gezogen = true
    clearTimeout(d.lang)
    if (darfZiehen(d.ort)) d.aufgenommen = spiel.nimm(d.ort)
  }

  const runter = (e: RPointerEvent) => {
    if (e.button !== 0) return
    const o = ortBei(e.clientX, e.clientY)
    if (o === null) {
      if (hand !== null) spiel.legZurueck()
      return
    }
    // Erst aufnehmen, wenn der Finger wirklich zieht. Sonst schiebt schon ein Tipp
    // die Leiste auf, das Brett rutscht, und der Stab landet auf dem Nachbarn.
    const d: NonNullable<typeof druck.current> = { ort: o, x: e.clientX, y: e.clientY, gezogen: false, aufgenommen: false }
    d.lang = setTimeout(() => {
      if (druck.current !== d || d.gezogen) return
      // Das Blatt erst beim Loslassen öffnen. Sonst liegt es über dem Brett und ein späteres Ziehen kommt nicht mehr an.
      d.langGedrueckt = true
    }, 550)
    druck.current = d
  }

  const bewegt = (e: RPointerEvent) => {
    const d = druck.current
    if (!d) return
    const weg = Math.hypot(e.clientX - d.x, e.clientY - d.y)
    if (weg > LANG_SCHWELLE) clearTimeout(d.lang)
    if (weg >= ZUG_SCHWELLE) beginneZug(d)
  }

  const hoch = (e: RPointerEvent) => {
    const d = druck.current
    druck.current = null
    if (!d) return
    clearTimeout(d.lang)
    const weg = Math.hypot(e.clientX - d.x, e.clientY - d.y)
    // Unter der Schwelle bleibt es ein Tipp, auch wenn der Finger auf dem Nachbarfeld loslässt.
    if (!d.gezogen && weg < ZUG_SCHWELLE) {
      if (d.langGedrueckt) onInfo(d.ort)
      else tippe(d.ort)
      return
    }
    if (!d.gezogen) beginneZug(d)
    if (!d.aufgenommen) return
    const o = ortBei(e.clientX, e.clientY)
    if (o === null || o === d.ort) return
    if (!spiel.lege(o, d.ort)) spiel.legZurueck()
  }

  useEffect(() => () => clearTimeout(druck.current?.lang), [])

  if (!s) return null
  return (
    <div
      className={`spielflaeche ${hand !== null ? 'traegt' : ''}`}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, .fuss, .werkzeug')) return
        e.currentTarget.setPointerCapture(e.pointerId)
        runter(e)
      }}
      onPointerMove={bewegt}
      onPointerUp={hoch}
      onPointerCancel={() => {
        clearTimeout(druck.current?.lang)
        druck.current = null
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        const o = ortBei(e.clientX, e.clientY)
        if (o !== null && !film) {
          spiel.legZurueck()
          onInfo(o)
        }
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        const roh = (e.target as HTMLElement).closest?.('[data-ort]')?.getAttribute('data-ort')
        if (roh === null || roh === undefined) return
        e.preventDefault()
        tippe(/^\d+$/.test(roh) ? Number(roh) : (roh as Ablage))
      }}
    >
      <BrettSvg spiel={spiel} zeige={zeige} zeigt={zeigt} />
      <Seitenleiste spiel={spiel} zeige={zeige} zeigt={zeigt} onInfo={onInfo} />
      {children}
    </div>
  )
}

function BrettSvg({ spiel, zeige, zeigt }: { spiel: Spiel; zeige: GameState; zeigt: Zeigt }) {
  const { s, hand, film, ziele, blick, meldung } = spiel
  const b = zeige.brett
  const { w, h } = brettMass(b)
  const n = b.breite * b.hoehe
  const schritt = film ? film.steps[Math.min(film.i, film.steps.length - 1)] : undefined
  const vorherFilm = film ? (film.i > 0 ? film.steps[film.i - 1].nachher : spiel.s) : null
  const dreh = film ? (schritt?.titel === 'Verbraucherbedarf' ? (spiel.tempo === 'flott' ? 280 : 480) : spiel.tempo === 'flott' ? 420 : 900) : 0
  const orte = new Set(schritt?.orte ?? [])
  const treffer = new Set(schritt?.treffer ?? [])
  const warn = new Set(!film && hand === null && s?.phase === 'spiel' ? (blick?.treffer ?? []) : [])
  return (
    <svg className="brett-svg" viewBox={`-0.15 -1.15 ${w + 0.3} ${h + FLUSS_HOEHE + 1.4}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Spielbrett" style={{ aspectRatio: `${w + 0.3} / ${h + FLUSS_HOEHE + 1.4}` }}>
      <defs>
        <pattern id="wellen" width="0.6" height="0.32" patternUnits="userSpaceOnUse">
          <path d="M0 .2q.15-.1.3 0t.3 0" fill="none" stroke="#9cc9e6" strokeWidth=".04" />
        </pattern>
        <radialGradient id="leuchten">
          <stop offset="0" stopColor="#ffe27a" stopOpacity=".95" />
          <stop offset="1" stopColor="#ffe27a" stopOpacity=".25" />
        </radialGradient>
        <marker id="pfeil" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#3a312b" />
        </marker>
      </defs>
      <rect x={-0.15} y={-0.15} width={w + 0.3} height={h + 0.3} rx={0.3} fill="#c9b48a" />
      {Array.from({ length: n }, (_, p) => {
        const m = mitte(b, p)
        const netz = zeige.plaetze[p]?.teil === 'netz'
        const linie = schritt?.linie?.includes(p)
        const paar = schritt?.paar?.includes(p)
        const fuell = paar ? '#ffe08a' : linie ? '#f6e7b8' : netz ? '#3a312b' : b.kern[p] ? '#e3d9a6' : b.turbinen.includes(p) ? '#d5e4ea' : b.endlager[p] ? '#d3cdbf' : b.lagerhof[p] ? '#e6dcc0' : '#f1e7cf'
        return <rect key={`f${p}`} x={m.x - 0.48} y={m.y - 0.48} width={0.96} height={0.96} rx={0.06} fill={fuell} stroke={netz ? '#1d1a17' : '#b19d74'} strokeWidth={0.03} />
      })}
      {Array.from({ length: n }, (_, p) => {
        const m = mitte(b, p)
        const z = zeige.plaetze[p]
        const alt = vorherFilm?.plaetze[p] ?? null
        const paar = Boolean(schritt?.paar?.includes(p))
        const key = ortKey(p)
        const istZiel = ziele.has(key)
        const gehoben = hand === p
        const klasse = [
          'platz',
          istZiel ? 'ziel' : '',
          gehoben ? 'gehoben' : '',
          hand !== null && !istZiel && !gehoben ? 'matt' : '',
          zeigt.von === p && hand === null ? 'zeigt' : '',
          zeigt.nach === p && zeigt.nach !== zeigt.von && (hand === zeigt.von || zeigt.von === undefined) ? 'zeigt' : '',
          orte.has(p) ? 'tut' : '',
          treffer.has(p) ? 'trifft' : '',
          warn.has(p) ? 'warnt' : '',
          meldung?.ort === p ? (meldung.schlecht ? 'nein' : 'ja') : '',
        ].join(' ')
        return (
          <g key={`p${p}`} data-ort={p} className={klasse} role="button" tabIndex={film ? -1 : 0} aria-label={`${z ? stueckName(z) : 'Freier Platz'}${b.kern[p] ? ', Kern' : ''}${b.ufer[p] ? ', Ufer' : ''}`}>
            <rect x={m.x - 0.48} y={m.y - 0.48} width={0.96} height={0.96} rx={0.06} className="flaeche" />
            {z?.teil === 'netz' && (
              <g transform={`translate(${m.x} ${m.y})`} className="stueck">
                {dreh && alt?.teil === 'netz' && alt.wert !== z.wert ? <WuerfelDrehung key={`${film!.i}-${p}`} art="verbraucher" von={alt.wert} nach={z.wert} s={0.72} dauer={dreh} /> : <Wuerfel art="verbraucher" wert={z.wert} s={0.72} />}
              </g>
            )}
            {!z && dreh > 0 && alt?.teil === 'netz' && (
              <g transform={`translate(${m.x} ${m.y})`} className="stueck">
                <WuerfelDrehung key={`weg-${film!.i}-${p}`} art="verbraucher" von={alt.wert} nach={alt.wert} s={0.72} dauer={dreh} weg />
              </g>
            )}
            {z && z.teil !== 'netz' && (
              <g transform={`translate(${m.x} ${m.y - (gehoben ? 0.12 : 0)})`} className={`stueck ${paar ? 'waerme' : ''}`}>
                <StueckBild key={dreh ? `${film!.i}-${p}-${z.wert}` : p} z={z} s={0.78} vorher={dreh ? alt : null} dauer={dreh} />
              </g>
            )}
            {film && paar && alt && z && alt.wert !== z.wert && (
              <text x={m.x} y={m.y - 0.55} textAnchor="middle" className={`delta ${z.wert > alt.wert ? 'rauf' : 'runter'}`}>
                {z.wert > alt.wert ? `+${z.wert - alt.wert}` : `−${alt.wert - z.wert}`}
              </text>
            )}
          </g>
        )
      })}
      {!film && hand === null && blick && s?.phase === 'spiel' && (
        <g className="vorschau" pointerEvents="none">
          {blick.wirkungen.map((w, i) => {
            const a = mitte(b, w.von)
            const c = mitte(b, w.nach)
            const farbe = w.art === 'verseuchung' ? '#2f7a28' : w.art === 'turbine' || w.art === 'frequenz' || w.art === 'verbrauch' ? '#a87708' : w.art === 'wasser' ? '#1b4f80' : '#456f12'
            return <line key={`w${i}`} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={farbe} strokeWidth={0.045} opacity={0.7} markerEnd="url(#pfeil)" />
          })}
          {Object.entries(blick.konten).map(([p, k]) => {
            const d = k.ende - k.start
            if (!d) return null
            const m = mitte(b, Number(p))
            return (
              <text key={`d${p}`} x={m.x + 0.42} y={m.y - 0.38} className={`delta ${d > 0 ? 'rauf' : 'runter'}`}>
                {d > 0 ? `+${d}` : `−${-d}`}
              </text>
            )
          })}
        </g>
      )}
      {b.turbinen.map((t) => {
        const m = mitte(b, t)
        const nah = [t, ...nachbarn(b, t)]
        const laeuft = nah.some((p) => zeige.plaetze[p]?.teil === 'wasser' && zeige.plaetze[p]!.wert >= 2) && nah.some((p) => zeige.plaetze[p]?.teil === 'elektrizitaet')
        return (
          <g key={`tu${t}`} transform={`translate(${m.x} ${m.y + 0.32})`} pointerEvents="none">
            <TurbineBild s={0.42} laeuft={laeuft} />
          </g>
        )
      })}
      {film && schritt && (schritt.titel === 'Neutron' || schritt.titel === 'Wärme' || schritt.titel === 'Turbine' || schritt.titel === 'Verbraucher') && (schritt.linie?.length ?? 0) >= 2 && (
        <Flug key={film.i} brett={b} linie={schritt.linie!} art={schritt.titel === 'Neutron' ? 'neutron' : schritt.titel === 'Wärme' ? 'waerme' : schritt.titel === 'Turbine' ? 'turbine' : 'verbrauch'} dauer={spiel.tempo === 'flott' ? 280 : 520} />
      )}
      {film && schritt?.w8 && (
        <g className="w8" pointerEvents="none">
          <rect x={-0.1} y={-1.08} width={w + 0.2} height={0.95} rx={0.12} fill="#1d3330" />
          <g transform="translate(0.55 -0.62)">
          <g className="w8-wurf">
            <rect x={-0.42} y={-0.42} width={0.84} height={0.84} rx={0.12} fill="#f4efe4" stroke="#3a312b" strokeWidth={0.05} />
            <text textAnchor="middle" dominantBaseline="central" className="w8-zahl">{schritt.w8}</text>
          </g>
          </g>
          <Pfeil x={1.25} y={-0.82} text={`zuerst ${W8_TEXT[schritt.w8]?.[0] ?? ''}`} richtung={W8_PHASEN[schritt.w8]?.[0]} />
          <Pfeil x={1.25} y={-0.42} text={`dann ${W8_TEXT[schritt.w8]?.[1] ?? ''}`} richtung={W8_PHASEN[schritt.w8]?.[1]} />
        </g>
      )}
      <Fluss zeige={zeige} spiel={spiel} zeigt={zeigt} y={h + 0.15} w={w} />
    </svg>
  )
}

function Fluss({ zeige, spiel, zeigt, y, w }: { zeige: GameState; spiel: Spiel; zeigt: Zeigt; y: number; w: number }) {
  const { hand, ziele, film } = spiel
  const istZiel = ziele.has('fluss')
  const k = ['platz', 'ablage-fluss', istZiel ? 'ziel' : '', hand === 'fluss' ? 'gehoben' : '', hand !== null && !istZiel && hand !== 'fluss' ? 'matt' : '', zeigt.von === 'fluss' && hand === null ? 'zeigt' : '', zeigt.nach === 'fluss' && hand === zeigt.von ? 'zeigt' : ''].join(' ')
  const chips = Array.from({ length: zeige.fluss.gruen }, (_, i) => i)
  const natur = film ? 0 : (spiel.blick?.natur.risiko ?? 0)
  const muenzen = film?.steps[film.i]?.muenzen
  const kopf = (i: number) => (muenzen ? muenzen[i] : undefined)
  return (
    <g data-ort="fluss" className={k} role="button" tabIndex={film ? -1 : 0} aria-label={`Fluss, ${zeige.fluss.gruen} grüne Scheiben`}>
      <rect x={0} y={y} width={w} height={FLUSS_HOEHE} rx={0.35} className="flaeche fluss-wasser" />
      <rect x={0} y={y} width={w} height={FLUSS_HOEHE} rx={0.35} fill="url(#wellen)" pointerEvents="none" />
      <text x={0.35} y={y + 0.75} className="flussname">
        Fluss
      </text>
      <g transform={`translate(${2.0} ${y + 0.6})`} pointerEvents="none">
        <Wuerfel art="wasser" wert={1} s={0.55} />
      </g>
      {chips.slice(0, 14).map((i) => (
        <g key={i} transform={`translate(${2.9 + i * 0.72} ${y + 0.6})`} pointerEvents="none">
          <g className={kopf(i) === undefined ? '' : kopf(i) ? 'muenze kopf' : 'muenze zahl'} style={{ animationDelay: `${i * 60}ms` }}>
            <Scheibe s={0.62} />
            {kopf(i) && <circle r={0.36} className="kopfring" />}
          </g>
        </g>
      ))}
      {(chips.length >= 3 || natur > 0) && (
        <text x={w - 0.3} y={y + 0.74} textAnchor="end" className={`flussstrafe ${natur >= 0.2 ? 'gefahr' : ''}`}>
          {natur > 0 ? `Natur ${prozent(natur)}` : ''}
        </text>
      )}
    </g>
  )
}

function Ablagefeld({ spiel, zeigt, ort, titel, kurz, zahl, children, voll }: { spiel: Spiel; zeigt: Zeigt; ort: Ablage; titel: string; kurz: string; zahl: string; children: ReactNode; voll?: boolean }) {
  const { hand, ziele, film, meldung } = spiel
  const istZiel = ziele.has(ort)
  const k = [
    'ablage', 'platz',
    istZiel ? 'ziel' : '',
    hand === ort ? 'gehoben' : '',
    hand !== null && !istZiel && hand !== ort ? 'matt' : '',
    zeigt.von === ort && hand === null ? 'zeigt' : '',
    zeigt.nach === ort && hand === zeigt.von ? 'zeigt' : '',
    voll ? 'voll' : '',
    meldung?.ort === ort ? (meldung.schlecht ? 'nein' : 'ja') : '',
  ].join(' ')
  return (
    <div data-ort={ort} className={k} role="button" tabIndex={film ? -1 : 0} aria-label={`${titel}, ${zahl}`}>
      <span className="ablage-inhalt">{children}</span>
      <span className="ablage-kopf">
        <b>
          <span className="lang">{kurz}</span>
          <span className="kurz">{kurz === 'Verbraucher' ? 'Verbr.' : kurz}</span>
        </b>
        <span>{zahl}</span>
      </span>
    </div>
  )
}

function Stapel({ n, max, bild }: { n: number; max: number; bild: ReactNode }) {
  return (
    <svg viewBox={`-0.6 -0.6 ${Math.max(1, Math.min(n, max)) * 0.8 + 0.4} 1.3`} className="stapel" aria-hidden="true">
      {Array.from({ length: Math.min(n, max) }, (_, i) => (
        <g key={i} transform={`translate(${i * 0.8} 0)`}>
          {bild}
        </g>
      ))}
    </svg>
  )
}

function Seitenleiste({ spiel, zeige, zeigt, onInfo }: { spiel: Spiel; zeige: GameState; zeigt: Zeigt; onInfo: (o: InfoZiel) => void }) {
  const b = zeige.balance
  const rest = Math.max(0, b.brennstoff - zeige.stats.abbrand)
  return (
    <aside className="seitenleiste">
      <Netz zeige={zeige} onInfo={() => onInfo('netz')} />
      <div className="ablagen">
        {zeige.szenario === 'lehre' && (
          <>
            <Ablagefeld spiel={spiel} zeigt={zeigt} ort="kiste-uran" titel={ABLAGE_TITEL['kiste-uran']} kurz="Uran" zahl={`${zeige.kiste.uran}`} voll={zeige.kiste.uran === 0}>
              <Stapel n={zeige.kiste.uran} max={4} bild={<Wuerfel art="uran" wert={1} s={0.62} />} />
            </Ablagefeld>
            <Ablagefeld spiel={spiel} zeigt={zeigt} ort="kiste-stab" titel={ABLAGE_TITEL['kiste-stab']} kurz="Stäbe" zahl={`${zeige.kiste.stab}`} voll={zeige.kiste.stab === 0}>
              <Stapel n={zeige.kiste.stab} max={4} bild={<Wuerfel art="stab" wert={spiel.stabWert} s={0.62} />} />
            </Ablagefeld>
          </>
        )}
        <Ablagefeld spiel={spiel} zeigt={zeigt} ort="vorrat" titel={ABLAGE_TITEL.vorrat} kurz="Frequenz" zahl={`${zeige.vorrat.netz + zeige.lager.frequenz.length}`} voll={zeige.vorrat.netz + zeige.lager.frequenz.length === 0}>
          <Stapel n={zeige.vorrat.netz + zeige.lager.frequenz.length} max={4} bild={<Wuerfel art="elektrizitaet" wert={zeige.lager.frequenz.at(-1)?.wert ?? 1} s={0.62} />} />
        </Ablagefeld>
        <Ablagefeld spiel={spiel} zeigt={zeigt} ort="vorrat-verbraucher" titel={ABLAGE_TITEL['vorrat-verbraucher']} kurz="Verbraucher" zahl={`${zeige.vorrat.verbraucher + zeige.lager.verbraucher.length}`} voll={zeige.vorrat.verbraucher + zeige.lager.verbraucher.length === 0}>
          <Stapel n={zeige.vorrat.verbraucher + zeige.lager.verbraucher.length} max={4} bild={<Wuerfel art="verbraucher" wert={zeige.lager.verbraucher.at(-1)?.wert ?? 3} s={0.62} />} />
        </Ablagefeld>
      </div>
      <div className="brennstoff" title="Uran, das ein Neutron getroffen hat, verbraucht Brennstoff. Ist er leer, endet die Partie nach dieser Runde.">
        <b>Brennstoff</b>
        <span className="brennstoff-leiste" aria-label={`Noch ${rest} Brennstoff, dann endet die Partie`}>
          {Array.from({ length: b.brennstoff }, (_, i) => (
            <i key={i} className={i < rest ? 'da' : ''} />
          ))}
        </span>
        <small>{rest}/{b.brennstoff}</small>
      </div>
    </aside>
  )
}

function Netz({ zeige, onInfo }: { zeige: GameState; onInfo: () => void }) {
  const grenze = zeige.balance.schadenGrenze
  return (
    <button className="netz" onClick={onInfo} onPointerDown={(e) => e.stopPropagation()} aria-label="Netz erklären">
      <span className="netz-kopf">
        <b>Netz</b>
        <span>{verbunden(zeige) ? 'am Netz' : 'getrennt'}</span>
      </span>
      <span className={zeige.schaden > 0 ? 'schaden' : ''}>
        Schaden {zeige.schaden}/{grenze}
      </span>
    </button>
  )
}
