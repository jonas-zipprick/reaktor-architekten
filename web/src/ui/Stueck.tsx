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
  netzlast: { flach: '#c5402d', rand: '#7d2216', auge: '#fff6ec' },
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

export function Trafo({ s = 1 }: { s?: number }) {
  return (
    <g transform={`scale(${s})`}>
      <rect x={-0.5} y={-0.44} width={1} height={0.94} rx={0.12} fill="#1d1a17" />
      <rect x={-0.5} y={-0.5} width={1} height={0.94} rx={0.12} fill="#4a4f55" stroke="#1d1a17" strokeWidth={0.05} />
      <path d="M-.3-.5v-.12M0-.5v-.12M.3-.5v-.12" stroke="#d9d9cf" strokeWidth={0.08} strokeLinecap="round" />
      <path d="M.1-.36L-.2.06h.18L-.1.36.22-.08H.04z" fill="#f2bd2c" />
    </g>
  )
}

/** Ein Stück, wie es auf einem Platz liegt. Darunter liegt, was es mitträgt: grüne Scheibe, schwarzer Chip. */
export function StueckBild({ z, s = 1 }: { z: Stueck; s?: number }) {
  const unter = z.verseucht && z.teil !== 'schwarz' && z.teil !== 'trafo'
  if (z.teil === 'netz') return null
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
      {z.teil === 'wasser' && <Wuerfel art={z.wert >= 2 ? 'dampf' : 'wasser'} wert={z.wert} s={0.9 * s} />}
      {z.teil === 'uran' && <Wuerfel art="uran" wert={z.wert} s={0.9 * s} />}
      {z.teil === 'elektrizitaet' && <Wuerfel art="elektrizitaet" wert={z.wert} s={0.9 * s} />}
      {z.teil === 'stab' && <Wuerfel art="stab" wert={z.wert} s={0.9 * s} />}
      {z.teil === 'waerme' && <Scheibe farbe="rot" s={1.4 * s} />}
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
      {z.teil === 'trafo' && (
        <>
          <Trafo s={0.95 * s} />
          {z.verseucht && (
            <g transform={`translate(${0.42 * s} ${0.42 * s})`}>
              <Scheibe farbe="gruen" s={0.55 * s} />
            </g>
          )}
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
