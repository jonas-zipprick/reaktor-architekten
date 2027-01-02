import { useEffect, useState } from 'react'
import type { Stueck } from '../game/types.ts'

export const WUERFEL_FARBE = {
  wasser: { flach: '#2f7fc4', rand: '#1b4f80', auge: '#f4fbff' },
  dampf: { flach: '#e3eef6', rand: '#6d8798', auge: '#1b4f80' },
  uran: { flach: '#79b52f', rand: '#456f12', auge: '#1f2f08' },
  elektrizitaet: { flach: '#f2bd2c', rand: '#a87708', auge: '#3d2c04' },
  stab: { flach: '#b4b6b0', rand: '#5d605b', auge: '#1d1f1b' },
  verbraucher: { flach: '#fbf8f0', rand: '#8a7c66', auge: '#2b2420' },
}

/** Die Stapelhöhe ist der Wert. Ein Chip je Stufe. Darüber steht die Zahl. */
export function Wuerfel({ art, wert, s = 1 }: { art: keyof typeof WUERFEL_FARBE; wert: number; s?: number }) {
  const f = WUERFEL_FARBE[art]
  const n = Math.max(1, Math.min(6, Math.round(wert)))
  const rx = 0.4 * s
  const ry = 0.15 * s
  const stufe = 0.12 * s
  const unten = ((n - 1) * stufe) / 2
  const oben = unten - (n - 1) * stufe - ry
  return (
    <g data-stapel={n}>
      {Array.from({ length: n }, (_, i) => {
        const y = unten - i * stufe
        return (
          <g key={i} data-chip={i + 1}>
            <ellipse cx={0} cy={y + 0.045 * s} rx={rx} ry={ry} fill={f.rand} />
            <ellipse cx={0} cy={y} rx={rx} ry={ry} fill={i === n - 1 ? f.flach : f.rand} stroke={f.rand} strokeWidth={0.035 * s} />
            {i === n - 1 && <ellipse cx={0} cy={y} rx={rx * 0.72} ry={ry * 0.62} fill={f.flach} />}
          </g>
        )
      })}
      <text className="chip-zahl" data-zahl={n} x={0} y={oben - 0.08 * s} textAnchor="middle" dominantBaseline="text-after-edge" fontSize={0.32 * s}>
        {n}
      </text>
    </g>
  )
}

export function Scheibe({ s = 1 }: { s?: number }) {
  const f = ['#79b52f', '#456f12', '#1f2f08']
  const r = 0.5 * s
  return (
    <g>
      <circle cy={0.08 * s} r={r} fill={f[1]} />
      <circle r={r} fill={f[0]} />
      <circle r={r * 0.82} fill="none" stroke={f[1]} strokeWidth={0.04 * s} opacity=".6" />
      <g transform={`scale(${s * 0.045})`} color={f[2]} fill="currentColor">
        <circle r="1.7" />
        <path d="M-1.5-2.6L-3.5-6.2A7 7 0 0 1 3.5-6.2L1.5-2.6A3 3 0 0 0-1.5-2.6zM3 0H7A7 7 0 0 1 3.5 6.2L1.5 2.6A3 3 0 0 0 3 0zM-3 0A3 3 0 0 0-1.5 2.6L-3.5 6.2A7 7 0 0 1-7 0z" />
      </g>
    </g>
  )
}

const wuerfelArt = (z: Stueck): keyof typeof WUERFEL_FARBE | null => {
  if (z.teil === 'wasser') return z.wert >= 2 ? 'dampf' : 'wasser'
  if (z.teil === 'uran' || z.teil === 'elektrizitaet' || z.teil === 'stab') return z.teil
  if (z.teil === 'netz') return 'verbraucher'
  return null
}

/** Dreht einen Würfel sichtbar von der alten auf die neue Augenzahl. weg: er dreht sich und verschwindet. */
export function WuerfelDrehung({ art, von, nach, s = 1, dauer, weg = false }: { art: keyof typeof WUERFEL_FARBE; von: number; nach: number; s?: number; dauer: number; weg?: boolean }) {
  const reduziert = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [wert, setWert] = useState(reduziert && !weg ? nach : von)
  useEffect(() => {
    if (reduziert) {
      setWert(nach)
      return
    }
    setWert(von)
    if (weg) return
    const t = window.setTimeout(() => setWert(nach), Math.round(dauer * 0.48))
    return () => window.clearTimeout(t)
  }, [von, nach, dauer, weg, reduziert])
  const gezeigt = art === 'wasser' || art === 'dampf' ? (wert >= 2 ? 'dampf' : 'wasser') : art
  return (
    <g className={weg ? 'wuerfel-weg' : 'wuerfel-kippt'} style={{ ['--dreh' as string]: `${dauer}ms` }}>
      <Wuerfel art={gezeigt} wert={wert} s={s} />
    </g>
  )
}

/** Ein Stück, wie es auf einem Platz liegt. Darunter liegt die grüne Scheibe, wenn es verseucht ist. vorher dreht den Würfel, wenn sich sein Wert geändert hat. */
export function StueckBild({ z, s = 1, vorher = null, dauer = 0 }: { z: Stueck; s?: number; vorher?: Stueck | null; dauer?: number }) {
  if (z.teil === 'netz') return null
  const art = wuerfelArt(z)
  const dreht = Boolean(dauer && vorher && art && vorher.teil === z.teil && vorher.wert !== z.wert)
  return (
    <g>
      {z.verseucht && (
        <g transform={`translate(${0.3 * s} ${0.3 * s})`}>
          <Scheibe s={0.7 * s} />
        </g>
      )}
      {dreht && art && vorher ? <WuerfelDrehung art={art === 'dampf' || art === 'wasser' ? 'wasser' : art} von={vorher.wert} nach={z.wert} s={0.9 * s} dauer={dauer} /> : (
        <>
          {z.teil === 'wasser' && <Wuerfel art={z.wert >= 2 ? 'dampf' : 'wasser'} wert={z.wert} s={0.9 * s} />}
          {z.teil === 'uran' && <Wuerfel art="uran" wert={z.wert} s={0.9 * s} />}
          {z.teil === 'elektrizitaet' && <Wuerfel art="elektrizitaet" wert={z.wert} s={0.9 * s} />}
          {z.teil === 'stab' && <Wuerfel art="stab" wert={z.wert} s={0.9 * s} />}
        </>
      )}
    </g>
  )
}

export function StueckSvg({ z, groesse, className }: { z: Stueck; groesse: number; className?: string }) {
  return (
    <svg width={groesse} height={groesse} viewBox="-0.9 -1.35 1.8 2.4" className={className} aria-hidden="true">
      <StueckBild z={z} />
    </svg>
  )
}

export function TurbineBild({ s = 1, laeuft = false }: { s?: number; laeuft?: boolean }) {
  return (
    <g transform={`scale(${s})`}>
      <circle r={0.46} fill="#1d1a17" cy={0.04} />
      <circle r={0.44} fill="#b9bdb6" stroke="#1d1a17" strokeWidth={0.05} />
      <g className={laeuft ? 'dreht' : ''}>
        {[0, 120, 240].map((w) => (
          <path key={w} d="M0 0Q.1-.18 0-.38Q-.16-.2 0 0z" fill="#4a4f55" transform={`rotate(${w})`} />
        ))}
      </g>
      <circle r={0.07} fill="#1d1a17" />
    </g>
  )
}
