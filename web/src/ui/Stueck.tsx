import { useEffect, useState } from 'react'
import type { Stueck } from '../game/types.ts'

const AUGEN: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-0.25, -0.25], [0.25, 0.25]],
  3: [[-0.27, -0.27], [0, 0], [0.27, 0.27]],
  4: [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]],
  5: [[-0.25, -0.25], [0.25, -0.25], [0, 0], [-0.25, 0.25], [0.25, 0.25]],
  6: [[-0.22, -0.27], [0.22, -0.27], [-0.22, 0], [0.22, 0], [-0.22, 0.27], [0.22, 0.27]],
}

export const WUERFEL_FARBE = {
  wasser: { flach: '#2f7fc4', rand: '#1b4f80', auge: '#f4fbff' },
  dampf: { flach: '#e3eef6', rand: '#6d8798', auge: '#1b4f80' },
  uran: { flach: '#79b52f', rand: '#456f12', auge: '#1f2f08' },
  elektrizitaet: { flach: '#f2bd2c', rand: '#a87708', auge: '#3d2c04' },
  stab: { flach: '#b4b6b0', rand: '#5d605b', auge: '#1d1f1b' },
  verbraucher: { flach: '#fbf8f0', rand: '#8a7c66', auge: '#2b2420' },
}

export function Wuerfel({ art, wert, s = 1 }: { art: keyof typeof WUERFEL_FARBE; wert: number; s?: number }) {
  const f = WUERFEL_FARBE[art]
  const seite = 1.05 * s
  return (
    <g>
      <rect x={-seite / 2} y={-seite / 2 + 0.09 * s} width={seite} height={seite} rx={0.2 * s} fill={f.rand} />
      <rect x={-seite / 2} y={-seite / 2} width={seite} height={seite} rx={0.2 * s} fill={f.flach} stroke={f.rand} strokeWidth={0.06 * s} />
      {(AUGEN[wert] ?? []).map(([x, y], i) => (
        <circle key={i} cx={x * seite * 1.25} cy={y * seite * 1.25} r={(wert >= 4 ? 0.085 : 0.1) * s} fill={f.auge} />
      ))}
    </g>
  )
}

export function Scheibe({ farbe, s = 1 }: { farbe: 'gruen' | 'schwarz' | 'grau' | 'rot'; s?: number }) {
  const f = {
    gruen: ['#79b52f', '#456f12', '#1f2f08'],
    schwarz: ['#35302d', '#0f0d0c', '#8d847c'],
    grau: ['#a9aba6', '#6c6f6a', '#33352f'],
    rot: ['#d8402c', '#8c2115', '#ffe9d8'],
  }[farbe]
  const r = 0.5 * s
  return (
    <g>
      <circle cy={0.08 * s} r={r} fill={f[1]} />
      <circle r={r} fill={f[0]} />
      <circle r={r * 0.82} fill="none" stroke={f[1]} strokeWidth={0.04 * s} opacity=".6" />
      <g transform={`scale(${s * 0.045})`} color={f[2]}>
        {farbe === 'gruen' && (
          <g fill="currentColor">
            <circle r="1.7" />
            <path d="M-1.5-2.6L-3.5-6.2A7 7 0 0 1 3.5-6.2L1.5-2.6A3 3 0 0 0-1.5-2.6zM3 0H7A7 7 0 0 1 3.5 6.2L1.5 2.6A3 3 0 0 0 3 0zM-3 0A3 3 0 0 0-1.5 2.6L-3.5 6.2A7 7 0 0 1-7 0z" />
          </g>
        )}
        {farbe === 'schwarz' && <path d="M-5.5-3L-1.5-1-2.5 2 2 .5 1 4.5 5.5 3M-1.5-1L1-5.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
        {farbe === 'grau' && <path d="M-6 0h12M-4-4l8 8M-4 4l8-8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
        {farbe === 'rot' && <path d="M.5-7Q6-1.5 5 3 3.5 7 0 7-4.5 7-5 2.5-5-.5-2.5-2.5-2 .5-.5 0-.5-3.5.5-7z" fill="currentColor" />}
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
export function WuerfelDrehung({ art, von, nach, s = 1, werk = false, dauer, weg = false }: { art: keyof typeof WUERFEL_FARBE; von: number; nach: number; s?: number; werk?: boolean; dauer: number; weg?: boolean }) {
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
      {werk && <circle r={0.64 * s} fill="none" stroke="#6b3f08" strokeWidth={0.08 * s} />}
    </g>
  )
}

/** Ein Stück, wie es auf einem Platz liegt. Darunter liegt, was es mitträgt: grüne Scheibe, schwarzer Chip. vorher dreht den Würfel, wenn sich sein Wert geändert hat. */
export function StueckBild({ z, s = 1, vorher = null, dauer = 0 }: { z: Stueck; s?: number; vorher?: Stueck | null; dauer?: number }) {
  const unter = z.verseucht && z.teil !== 'schwarz'
  if (z.teil === 'netz') return null
  const art = wuerfelArt(z)
  const dreht = Boolean(dauer && vorher && art && vorher.teil === z.teil && vorher.wert !== z.wert)
  return (
    <g>
      {z.schmutzig && (
        <g transform={`translate(${-0.3 * s} ${0.3 * s})`}>
          <Scheibe farbe="schwarz" s={0.7 * s} />
        </g>
      )}
      {unter && (
        <g transform={`translate(${0.3 * s} ${0.3 * s})`}>
          <Scheibe farbe="gruen" s={0.7 * s} />
        </g>
      )}
      {dreht && art && vorher ? <WuerfelDrehung art={art === 'dampf' || art === 'wasser' ? 'wasser' : art} von={vorher.wert} nach={z.wert} s={0.9 * s} werk={Boolean(z.werk)} dauer={dauer} /> : (
        <>
          {z.teil === 'wasser' && <Wuerfel art={z.wert >= 2 ? 'dampf' : 'wasser'} wert={z.wert} s={0.9 * s} />}
          {z.teil === 'uran' && <Wuerfel art="uran" wert={z.wert} s={0.9 * s} />}
          {z.teil === 'elektrizitaet' && <Wuerfel art="elektrizitaet" wert={z.wert} s={0.9 * s} />}
          {z.teil === 'elektrizitaet' && z.werk && <circle r={0.58 * s} fill="none" stroke="#6b3f08" strokeWidth={0.07 * s} />}
          {z.teil === 'stab' && <Wuerfel art="stab" wert={z.wert} s={0.9 * s} />}
        </>
      )}
      {z.teil === 'schwarz' && (
        <>
          {z.verseucht && (
            <g transform={`translate(${0.2 * s} ${0.2 * s})`}>
              <Scheibe farbe="gruen" s={1.3 * s} />
            </g>
          )}
          <g transform={z.verseucht ? `translate(${-0.12 * s} ${-0.12 * s})` : undefined}>
            <Scheibe farbe="schwarz" s={1.3 * s} />
          </g>
        </>
      )}
    </g>
  )
}

export function StueckSvg({ z, groesse, className }: { z: Stueck; groesse: number; className?: string }) {
  return (
    <svg width={groesse} height={groesse} viewBox="-0.8 -0.8 1.6 1.6" className={className} aria-hidden="true">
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
