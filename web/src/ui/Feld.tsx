import { memo } from 'react'
import { bedarfJetzt, n } from '../game/anlage.ts'
import { abstand, nachbarn } from '../game/gitter.ts'
import { TILE_INFO } from '../game/tiles.ts'
import type { GameState, Tile } from '../game/types.ts'
import { aufbau, type Platz } from './aufbau.ts'
import { Bild } from './Bild.tsx'
import { ChipBild } from './Chip.tsx'

const HEX = 'M0-113L98-57V57L0 113L-98 57V-57Z'

const PAPIER = {
  wasser: { grund: '#cfdedb', kopf: '#8db9bf', rand: '#6d8f93' },
  kern: { grund: '#ecd6bd', kopf: '#df9b73', rand: '#a8694a' },
  dampf: { grund: '#e3dccb', kopf: '#c3b9a4', rand: '#8f8570' },
  strom: { grund: '#f0dfae', kopf: '#e0b04a', rand: '#a67d28' },
  hof: { grund: '#dcd6bf', kopf: '#a8b07f', rand: '#7b8258' },
} as const

const RING: Record<Platz['ring'], string> = {
  wasser: '#3f7f9f',
  uran: '#6f9434',
  absorption: '#6c6f6a',
  waerme: '#c2523c',
  dampf: '#8d6d86',
  maschine: '#8c8472',
  gitter: '#a8694a',
  keiner: 'none',
}

export interface FeldProps {
  s: GameState
  t: Tile
  klein: boolean
  rolle: '' | 'quelle' | 'ziel' | 'nein'
  /** So viele Chips dieser Sorte hat der Spieler gerade in der Hand. Sie fehlen auf dem Feld. */
  gehoben?: { fam: string; n: number; platz?: number }
  /** Kammerplatz, auf den die Einführung zeigt. */
  markiert?: number
}

/** Zieht die angehobenen Chips optisch vom Feld ab. In der Kammer zuerst den angetippten. */
function hebeAb(plaetze: Platz[], fam: string, k: number, platz?: number): Platz[] {
  let rest = k
  const out = plaetze.slice()
  const zellen = out.filter((p) => p.zelle !== undefined).length
  if (platz !== undefined && zellen > 0) {
    const reihe = out
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.zelle !== undefined && p.fam === fam)
      .sort((a, b) => abstand(zellen, platz, a.p.zelle!) - abstand(zellen, platz, b.p.zelle!) || a.p.zelle! - b.p.zelle!)
    for (const { i } of reihe.slice(0, rest)) out[i] = { ...out[i], chip: null, fam: null, wurf: 0 }
    return out
  }
  for (let i = out.length - 1; i >= 0 && rest > 0; i--) {
    if (out[i].fam === fam) {
      out[i] = { ...out[i], chip: null, wurf: 0 }
      rest--
    }
  }
  return out
}

/** Dünne Linien zwischen Nachbarplätzen, damit man sieht, was nebeneinander liegt. */
function Gitterlinien({ liste }: { liste: Platz[] }) {
  const zellen = liste.filter((p) => p.zelle !== undefined)
  const laenge = zellen.length
  const linien: { a: Platz; b: Platz }[] = []
  for (const a of zellen) for (const j of nachbarn(laenge, a.zelle!)) if (j > a.zelle!) linien.push({ a, b: zellen[j] })
  return (
    <g stroke="#a8694a" strokeWidth="3" strokeLinecap="round" opacity=".35">
      {linien.map(({ a, b }, i) => <path key={i} d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} />)}
    </g>
  )
}

function Kopplung({ an, bereit }: { an: boolean; bereit: boolean }) {
  return (
    <g transform="translate(0 -22)" opacity={bereit || an ? 1 : 0.45}>
      <rect x="-32" y="-9" width="64" height="18" rx="9" fill={an ? '#7ba23f' : '#fbf4e2'} stroke="#2b2420" strokeWidth="1.6" />
      <circle cx={an ? 18 : -18} cy="0" r="7" fill="#f0b429" stroke="#2b2420" strokeWidth="1.4" />
      <text y="22" className="f-klein" fontSize="10" textAnchor="middle">
        {an ? 'gekoppelt' : 'Kopplung'}
      </text>
    </g>
  )
}

function Drehzahl({ wert, max, soll, sicher }: { wert: number; max: number; soll: number; sicher: number }) {
  const winkel = (v: number) => Math.PI - (v / max) * Math.PI
  const pkt = (v: number, r: number) => `${(Math.cos(winkel(v)) * r).toFixed(1)} ${(-Math.sin(winkel(v)) * r).toFixed(1)}`
  const bogen = (a: number, b: number, r: number) => `M${pkt(a, r)}A${r} ${r} 0 0 1 ${pkt(b, r)}`
  return (
    <g transform="translate(0 34)">
      <path d="M-66 8V0A66 66 0 0 1 66 0V8Z" fill="#fbf4e2" stroke="#2b2420" strokeWidth="2.6" />
      <path d={bogen(sicher, max, 55)} fill="none" stroke="#c5402d" strokeWidth="13" />
      <path d={bogen(soll - 0.5, soll + 0.5, 55)} fill="none" stroke="#7ba23f" strokeWidth="13" />
      {Array.from({ length: max + 1 }, (_, i) => (
        <path key={i} d={`M${pkt(i, 61)}L${pkt(i, i % 2 === 0 ? 48 : 54)}`} stroke="#2b2420" strokeWidth={i % 2 === 0 ? 2 : 1.3} />
      ))}
      <text x={Math.cos(winkel(soll)) * 38} y={-Math.sin(winkel(soll)) * 38 + 5} className="f-zahl" fontSize="15" textAnchor="middle" fill="#55752a">
        {soll}
      </text>
      <g className="f-zeiger" style={{ transform: `rotate(${(Math.min(max, wert) / max) * 180}deg)` }}>
        <path d="M6-4L-50 0L6 4Z" fill="#c5402d" stroke="#2b2420" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
      <circle r="13" fill="#2b2420" />
      <text y="5.5" className="f-zahl" fontSize="16" textAnchor="middle" fill="#fbf4e2">
        {wert}
      </text>
    </g>
  )
}

function Netz({ s }: { s: GameState }) {
  const g = s.balance.spannungsgrenze
  const felder = 2 * g + 1
  const w = Math.min(17, 180 / felder)
  const jetzt = bedarfJetzt(s)
  const dann = bedarfJetzt(s, 1)
  const v = Math.max(-g, Math.min(g, s.spannung))
  return (
    <g>
      <g transform="translate(2 -6)">
        <rect x="-25" y="-24" width="50" height="52" rx="5" fill="#fbf4e2" stroke="#2b2420" strokeWidth="2" />
        <text y="-10" className="f-klein" fontSize="12" textAnchor="middle">
          Bedarf
        </text>
        <text y="20" className="f-zahl" fontSize="30" textAnchor="middle">
          {jetzt}
        </text>
      </g>
      <g transform="translate(58 0)" opacity=".85">
        <rect x="-20" y="-18" width="40" height="40" rx="4" fill="#fbf4e2" stroke="#2b2420" strokeWidth="1.5" />
        <text y="-6" className="f-klein" fontSize="10.5" textAnchor="middle">
          danach
        </text>
        <text y="16" className="f-zahl" fontSize="20" textAnchor="middle">
          {dann}
        </text>
      </g>
      <g transform="translate(0 39)">
        {Array.from({ length: felder }, (_, i) => {
          const wert = i - g
          const farbe = Math.abs(wert) >= g ? '#c5402d' : Math.abs(wert) >= g - 1 ? '#e2a72e' : wert === 0 ? '#7ba23f' : '#fbf4e2'
          return <rect key={i} x={(i - g) * w - w / 2 + 0.7} y="-9" width={w - 1.4} height="18" rx="2" fill={farbe} stroke="#2b2420" strokeWidth="1.3" />
        })}
        <text x={-g * w - 6} y="24" className="f-klein" fontSize="13">
          −{g}
        </text>
        <text y="25" className="f-klein" fontSize="13" textAnchor="middle">
          Spannung
        </text>
        <text x={g * w + 6} y="24" className="f-klein" fontSize="13" textAnchor="end">
          +{g}
        </text>
        <g className="f-marke" style={{ transform: `translateX(${v * w}px)` }}>
          <ChipBild chip="strom" r={12.5} />
        </g>
      </g>
    </g>
  )
}

export const Feld = memo(function Feld({ s, t, klein, rolle, gehoben, markiert }: FeldProps) {
  const zone = PAPIER[TILE_INFO[t.kind].zone]
  let liste = aufbau(s, t, klein)
  if (gehoben) liste = hebeAb(liste, gehoben.fam, t.kind === 'fluss' && gehoben.fam === 'wasser' ? 0 : gehoben.n, gehoben.platz)
  const kaputt = liste.length > 0 && t.kind !== 'endlager' && t.kind !== 'filter' && n(t, 'schwarz') > 0 && n(t, 'schwarz') >= (s.balance.plaetze[t.kind as 'kammer'] ?? 99)
  const breite = klein ? 184 : 172
  const schrift = Math.min(klein ? 24 : 18.5, breite / (t.name.length * 0.62))
  const marken = t.kind === 'fluss' ? n(t, 'schwarz') + n(t, 'gruen') : 0
  return (
    <svg viewBox="-100 -116 200 238" className={`feld-svg ${rolle ? `ist-${rolle}` : ''}`} aria-hidden="true">
      <path d={HEX} transform="translate(0 7)" fill={zone.rand} />
      <path d={HEX} fill={zone.grund} />
      <g clipPath="url(#hex-kopf)">
        <path d="M-100-115H100V-60H-100Z" fill={zone.kopf} />
        <g transform={klein ? 'translate(-43 -107) scale(.72)' : 'translate(-44 -110) scale(.735)'}>
          <Bild kind={t.kind} />
        </g>
      </g>
      <path d="M-98-60H98" stroke="#2b2420" strokeWidth="1.6" opacity=".55" />
      <text y={klein ? -42 : -44} className="f-titel" fontSize={schrift} textAnchor="middle">
        {t.name}
      </text>
      <path d={HEX} fill="none" stroke="#2b2420" strokeOpacity=".45" strokeWidth="1.6" transform="scale(.955)" />
      {t.kind === 'turbine' && <Drehzahl wert={gehoben?.fam === 'dreh' || gehoben?.fam === 'strom' ? n(t, 'dreh') - gehoben.n : n(t, 'dreh')} max={s.balance.maxDrehzahl} soll={s.balance.syncDrehzahl} sicher={s.balance.sicherBisDrehzahl + 0.5} />}
      {t.kind === 'turbine' && <Kopplung an={s.gekoppelt} bereit={s.achtErreicht || n(t, 'dreh') >= s.balance.syncDrehzahl} />}
      {t.kind === 'netz' && <Netz s={s} />}
      {t.kind === 'fluss' && (
        <text x={-52} y="66" className="f-klein" fontSize="15" textAnchor="middle">
          Wasser
        </text>
      )}
      {t.kind === 'fluss' && (
        <text x="40" y="66" className="f-klein" fontSize="15" textAnchor="middle" fill={marken >= s.balance.flussStrafeJe ? '#a32a1a' : undefined}>
          {marken === 0 ? 'sauber' : marken > 8 ? `${marken} Altlasten` : marken >= s.balance.flussStrafeJe ? `−${Math.floor(marken / s.balance.flussStrafeJe)} Rubel` : 'Altlast'}
        </text>
      )}
      {t.kind === 'kammer' && <Gitterlinien liste={liste} />}
      {liste.map((p, i) => (
        <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y})`}>
          {p.ring !== 'keiner' && <circle r={p.r} fill="#fff" fillOpacity=".34" stroke={RING[p.ring]} strokeWidth="1.7" />}
          {markiert !== undefined && p.zelle === markiert && <circle className="f-platz-ziel" r={p.r + 4} fill="none" stroke="#e8a317" strokeWidth="4" strokeDasharray="7 5" />}
          {p.chip && (
            <g className="f-chip">
              <ChipBild chip={p.chip} r={p.chip === 'stecker' ? p.r * 0.86 : p.r - 1.2} wurf={p.wurf ?? 0} />
            </g>
          )}
        </g>
      ))}
      {kaputt && (
        <g transform={t.kind === 'kammer' ? `translate(0 ${liste[liste.length - 1].y}) rotate(-4)` : 'rotate(-11)'}>
          <rect x="-62" y={t.kind === 'kammer' ? -14 : -20} width="124" height={t.kind === 'kammer' ? 27 : 38} rx="4" fill="#fbf4e2" stroke="#b02a1a" strokeWidth={t.kind === 'kammer' ? 3 : 4} />
          <text y={t.kind === 'kammer' ? 5 : 9} className="f-titel" fontSize={t.kind === 'kammer' ? 14 : 26} textAnchor="middle" fill="#b02a1a">
            {t.kind === 'kammer' ? 'OHNE RESERVE' : 'KAPUTT'}
          </text>
        </g>
      )}
      <g transform="translate(0 92)" className="f-info">
        <circle r="8.5" />
        <text y="5" fontSize="14" textAnchor="middle">
          ?
        </text>
      </g>
      {rolle && <path d={HEX} className="f-rahmen" transform="scale(.985)" />}
    </svg>
  )
})

export function FeldDefs() {
  return (
    <svg width="0" height="0" className="versteckt" aria-hidden="true">
      <defs>
        <clipPath id="hex-kopf">
          <path d={HEX} />
        </clipPath>
      </defs>
    </svg>
  )
}
