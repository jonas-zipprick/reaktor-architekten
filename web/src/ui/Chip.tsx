import type { ReactNode } from 'react'
import type { Chip } from '../game/types.ts'

interface Farbe {
  flach: string
  rand: string
  zeichen: string
}

const FARBEN: Record<'blau' | 'rot' | 'gruen' | 'schwarz' | 'grau' | 'gelb', Farbe> = {
  blau: { flach: '#2f7fc4', rand: '#1b4f80', zeichen: '#e8f4ff' },
  rot: { flach: '#d8402c', rand: '#8c2115', zeichen: '#ffe9d8' },
  gruen: { flach: '#79b52f', rand: '#456f12', zeichen: '#1f2f08' },
  schwarz: { flach: '#35302d', rand: '#0f0d0c', zeichen: '#8d847c' },
  grau: { flach: '#a9aba6', rand: '#6c6f6a', zeichen: '#33352f' },
  gelb: { flach: '#f2bd2c', rand: '#a87708', zeichen: '#3d2c04' },
}

type Name = keyof typeof FARBEN

const ZEICHEN: Record<Name, ReactNode> = {
  blau: <path d="M0-6.4Q5 0 5 3a5 5 0 0 1-10 0Q-5 0 0-6.4z" fill="currentColor" />,
  rot: <path d="M.5-7Q6-1.5 5 3 3.5 7 0 7-4.5 7-5 2.5-5-.5-2.5-2.5-2 .5-.5 0-.5-3.5.5-7z" fill="currentColor" />,
  gruen: (
    <g fill="currentColor">
      <circle r="1.7" />
      <path d="M-1.5-2.600L-3.5-6.200A7 7 0 0 1 3.5-6.200L1.5-2.600A3 3 0 0 0-1.5-2.600zM3 0H7A7 7 0 0 1 3.5 6.200L1.5 2.600A3 3 0 0 0 3 0zM-3 0A3 3 0 0 0-1.5 2.600L-3.5 6.200A7 7 0 0 1-7 0z" />
    </g>
  ),
  schwarz: <path d="M-5.5-3L-1.5-1-2.5 2 2 .5 1 4.5 5.5 3M-1.5-1L1-5.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />,
  grau: <path d="M-5.2 1.500A5.4 5.4 0 1 1 1.5 5.200M1.5 5.200L5 3M1.5 5.200L4 8" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  gelb: <path d="M1.8-7L-4.8 1H-.6L-2 7 4.8-1.500H.8z" fill="currentColor" />,
}

function Scheibe({ name, r }: { name: Name; r: number }) {
  const f = FARBEN[name]
  const k = r / 11
  return (
    <g>
      <circle cy={r * 0.16} r={r} fill={f.rand} />
      <circle r={r} fill={f.flach} />
      <circle r={r * 0.84} fill="none" stroke={f.rand} strokeWidth={r * 0.07} opacity=".55" />
      <path d={`M${-r * 0.66} ${-r * 0.42}A${r * 0.78} ${r * 0.78} 0 0 1 ${r * 0.3} ${-r * 0.72}`} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth={r * 0.12} strokeLinecap="round" />
      <g transform={`scale(${k})`} color={f.zeichen}>
        {ZEICHEN[name]}
      </g>
    </g>
  )
}

const STAPEL: Record<Exclude<Chip, 'stecker'>, Name[]> = {
  wasser: ['blau'],
  schmutz: ['schwarz', 'blau'],
  strahl: ['gruen', 'blau'],
  dampf: ['rot', 'blau'],
  strahldampf: ['gruen', 'rot', 'blau'],
  abdampf: ['blau'],
  strahlabdampf: ['gruen', 'blau'],
  uran: ['gruen'],
  xenon: ['grau', 'gruen'],
  absorption: ['grau'],
  waerme: ['rot'],
  schwarz: ['schwarz'],
  gruen: ['gruen'],
  dreh: ['grau'],
  strom: ['gelb'],
}

export const CHIP_NAME: Record<Chip, string> = {
  wasser: 'Wasser',
  schmutz: 'schmutziges Wasser',
  strahl: 'strahlendes Wasser',
  dampf: 'Dampf',
  strahldampf: 'strahlender Dampf',
  abdampf: 'Abdampf',
  strahlabdampf: 'strahlender Abdampf',
  uran: 'Uran',
  xenon: 'verbrauchtes Uran',
  absorption: 'Absorption',
  waerme: 'Wärme',
  schwarz: 'schwarzer Chip',
  gruen: 'Strahlung',
  dreh: 'Drehzahl',
  stecker: 'Netzstecker',
  strom: 'Elektrizität',
}

const WUERFEL: Partial<Record<Chip, { flach: string; rand: string; auge: string }>> = {
  wasser: { flach: '#2f7fc4', rand: '#1b4f80', auge: '#f4fbff' },
  schmutz: { flach: '#3d6f8f', rand: '#243844', auge: '#f4fbff' },
  strahl: { flach: '#3f8f78', rand: '#1f4f40', auge: '#f4fff6' },
  dampf: { flach: '#d7e7f2', rand: '#6d8798', auge: '#1b4f80' },
  strahldampf: { flach: '#d5ead8', rand: '#4d7a45', auge: '#1f4f28' },
  abdampf: { flach: '#c5d5e0', rand: '#5c7382', auge: '#1b3d52' },
  strahlabdampf: { flach: '#c5dcc8', rand: '#4a6e44', auge: '#1f4f28' },
  uran: { flach: '#79b52f', rand: '#456f12', auge: '#1f2f08' },
  xenon: { flach: '#8d9a62', rand: '#4d5534', auge: '#1f2f08' },
}

const AUGEN: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-0.38, -0.38], [0.38, 0.38]],
  3: [[-0.38, -0.38], [0, 0], [0.38, 0.38]],
  4: [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]],
  5: [[-0.32, -0.32], [0.32, -0.32], [0, 0], [-0.32, 0.32], [0.32, 0.32]],
  6: [[-0.27, -0.33], [0.27, -0.33], [-0.27, 0], [0.27, 0], [-0.27, 0.33], [0.27, 0.33]],
}

/** Wasser, Dampf und Uran liegen als Würfel. Die Augenzahl steht auf der Fläche. */
function WuerfelBild({ chip, r, wurf }: { chip: Chip; r: number; wurf: number }) {
  const f = WUERFEL[chip] ?? WUERFEL.wasser!
  const seite = r * 1.72
  const eck = seite * 0.18
  const punkte = AUGEN[wurf] ?? []
  return (
    <g>
      <rect x={-seite / 2} y={-seite / 2 + r * 0.12} width={seite} height={seite} rx={eck} fill={f.rand} />
      <rect x={-seite / 2} y={-seite / 2} width={seite} height={seite} rx={eck} fill={f.flach} stroke={f.rand} strokeWidth={Math.max(1.1, r * 0.08)} />
      {punkte.map(([x, y], i) => (
        <circle key={i} cx={x * seite} cy={y * seite} r={Math.max(1.3, r * (wurf >= 4 ? 0.13 : 0.16))} fill={f.auge} />
      ))}
    </g>
  )
}

/** Ein Platz mit einem Chip oder einem Stapel. Stapel liegen aufgefächert, damit man sie als einen Stapel erkennt. */
export function ChipBild({ chip, r, wurf = 0 }: { chip: Chip | 'strom'; r: number; wurf?: number }) {
  if (chip === 'strom') return <Scheibe name="gelb" r={r} />
  if (chip === 'stecker') return <Stecker r={r} />
  if (chip in WUERFEL) return <WuerfelBild chip={chip} r={r} wurf={wurf || (chip === 'uran' || chip === 'xenon' ? 0 : chip === 'wasser' || chip === 'strahl' || chip === 'schmutz' ? 1 : 2)} />
  const teile = STAPEL[chip]
  if (teile.length === 1) return <Scheibe name={teile[0]} r={r} />
  const kleiner = r * (teile.length === 2 ? 0.8 : 0.72)
  const weg = r - kleiner
  return (
    <g>
      {teile.map((name, i) => {
        const t = teile.length === 1 ? 0 : (i / (teile.length - 1)) * 2 - 1
        return (
          <g key={name} transform={`translate(${-t * weg * 1.25} ${-t * weg * 1.1})`}>
            <Scheibe name={name} r={kleiner} />
          </g>
        )
      })}
    </g>
  )
}

function Stecker({ r }: { r: number }) {
  const k = r / 20
  return (
    <g transform={`scale(${k})`}>
      <path d="M-7 14q-1 8 6 10" fill="none" stroke="#2b2420" strokeWidth="5" strokeLinecap="round" />
      <rect x="-15" y="-8" width="30" height="24" rx="6" fill="#a87708" />
      <rect x="-15" y="-11" width="30" height="24" rx="6" fill="#f2bd2c" stroke="#2b2420" strokeWidth="1.8" />
      <path d="M-7-11v-9M7-11v-9" stroke="#2b2420" strokeWidth="5" strokeLinecap="round" />
      <path d="M-7-12v-7M7-12v-7" stroke="#d9d9cf" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M2-7L-5 2h4l-2 7 8-9H1z" fill="#2b2420" />
    </g>
  )
}

export function ChipSvg({ chip, groesse, className, wurf = 0 }: { chip: Chip | 'strom'; groesse: number; className?: string; wurf?: number }) {
  return (
    <svg width={groesse} height={groesse} viewBox="-12 -12 24 24.6" className={className} aria-hidden="true">
      <ChipBild chip={chip} r={chip === 'stecker' ? 10 : 11} wurf={wurf} />
    </svg>
  )
}
