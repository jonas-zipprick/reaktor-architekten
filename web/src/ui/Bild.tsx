import type { ReactNode } from 'react'
import type { TileKind } from '../game/types.ts'

const T = '#2b2420'
const P = '#f6ecd6'
const ROT = '#c5402d'
const SENF = '#e2a72e'
const PETROL = '#2f7f88'
const BLAU = '#4a8fbd'
const HELL = '#a9cdd6'
const GRUEN = '#7ba23f'
const GRAU = '#9b9c94'
const STAHL = '#c9c9bd'
const BRAUN = '#9a6a42'

/** Strahlenzeichen um den Mittelpunkt x, y. */
function Strahl({ x, y, r, farbe = T }: { x: number; y: number; r: number; farbe?: string }) {
  const blatt = (w: number) => {
    const a = (w * Math.PI) / 180
    const b = ((w + 60) * Math.PI) / 180
    const i = r * 0.32
    return `M${x + i * Math.cos(a)} ${y + i * Math.sin(a)}L${x + r * Math.cos(a)} ${y + r * Math.sin(a)}A${r} ${r} 0 0 1 ${x + r * Math.cos(b)} ${y + r * Math.sin(b)}L${x + i * Math.cos(b)} ${y + i * Math.sin(b)}A${i} ${i} 0 0 0 ${x + i * Math.cos(a)} ${y + i * Math.sin(a)}Z`
  }
  return (
    <g fill={farbe} stroke="none">
      <circle cx={x} cy={y} r={r * 0.18} />
      <path d={blatt(-30) + blatt(90) + blatt(210)} />
    </g>
  )
}

function Fass({ x, y, farbe = SENF }: { x: number; y: number; farbe?: string }) {
  return (
    <g>
      <rect x={x} y={y} width="18" height="24" rx="2.5" fill={farbe} />
      <path d={`M${x} ${y + 7}h18M${x} ${y + 17}h18`} strokeWidth="1.6" />
    </g>
  )
}

const BILDER: Record<TileKind, ReactNode> = {
  fluss: (
    <>
      <path d="M4 30q9-9 18 0t18 0 18 0 18 0 18 0 18 0 6-4V62H4z" fill={BLAU} />
      <path d="M8 44q8-7 16 0t16 0M66 52q8-7 16 0t16 0" stroke={HELL} fill="none" />
      <g transform="translate(60 26) rotate(-14)">
        <path d="M-18 0q14-15 32 0q-18 15-32 0l-10-8v16z" fill={ROT} />
        <circle cx="6" cy="-2" r="2.6" fill={P} />
        <circle cx="0" cy="-3.5" r="2" fill={P} />
        <circle cx="10" cy="2" r="1.8" fill={P} />
      </g>
    </>
  ),
  lager: (
    <>
      <path d="M14 60V26L60 6l46 20v34z" fill={BRAUN} />
      <path d="M8 29L60 6l52 23" fill="none" strokeWidth="4" />
      <rect x="34" y="32" width="52" height="28" fill={T} />
      <Fass x={38} y={36} />
      <Fass x={60} y={36} />
      <Strahl x={47} y={48} r={5.5} />
      <Strahl x={69} y={48} r={5.5} />
      <circle cx="60" cy="20" r="5" fill={SENF} />
    </>
  ),
  kammer: (
    <>
      <path d="M22 62V22q0-14 38-14t38 14v40z" fill={STAHL} />
      <path d="M32 62V28q0-9 28-9t28 9v34z" fill={T} />
      <path d="M40 60V32M50 60V28M60 60V27M70 60V28M80 60V32" stroke={SENF} strokeWidth="5" />
      <path d="M40 60V32M50 60V28M60 60V27M70 60V28M80 60V32" stroke={ROT} strokeWidth="1.8" />
      <path d="M22 34h-8v14h8M98 34h8v14h-8" fill={GRAU} />
    </>
  ),
  trommel: (
    <>
      <path d="M30 50v12M60 50v12M90 50v12" strokeWidth="6" />
      <path d="M30 50v12M60 50v12M90 50v12" stroke={STAHL} strokeWidth="2" />
      <rect x="10" y="18" width="100" height="34" rx="17" fill={ROT} />
      <path d="M28 18v34M92 18v34" />
      <path d="M36 25h40" stroke={P} strokeWidth="3" opacity=".6" />
      <path d="M60 18V4h34" fill="none" strokeWidth="6" />
      <path d="M60 18V4h34" fill="none" stroke={STAHL} strokeWidth="2" />
      <circle cx="60" cy="36" r="8" fill={P} />
      <path d="M60 36l4-5" />
    </>
  ),
  turbine: (
    <>
      <path d="M6 34h108" strokeWidth="6" />
      <path d="M6 34h108" stroke={STAHL} strokeWidth="2" />
      <path d="M24 26l66-20v56L24 42z" fill={PETROL} />
      <path d="M36 23v22M48 19v30M60 15v38M72 11v46M84 8v52" stroke={P} />
    </>
  ),
  generator: (
    <>
      <path d="M4 36h14" strokeWidth="7" />
      <rect x="16" y="12" width="82" height="44" rx="8" fill={SENF} />
      <path d="M30 12v44M44 12v44M58 12v44M72 12v44M86 12v44" strokeWidth="1.8" />
      <path d="M24 56l-6 6h78l-6-6" fill={GRAU} />
      <path d="M60 16l-14 20h11l-5 16 18-22H58z" fill={P} />
      <path d="M98 26h12v18H98" fill={GRAU} />
    </>
  ),
  netz: (
    <>
      <path d="M0 18q30 14 60 0t60 0M0 28q30 14 60 0t60 0" fill="none" strokeWidth="1.6" />
      <g fill="none">
        <path d="M46 62L56 4h8l10 58M50 40h20M53 24h14M48 62l22-22M72 62L50 40M67 24L50 40M53 24l17 16" />
        <path d="M34 18h52M38 28h44" strokeWidth="3" />
      </g>
      <path d="M34 18v5M86 18v5M38 28v5M82 28v5" stroke={ROT} strokeWidth="4" />
    </>
  ),
  stab: (
    <>
      <path d="M12 8h96v9H12z" fill={GRAU} />
      <path d="M28 17v26M44 17v14M60 17v32M76 17v18M92 17v28" strokeWidth="9" />
      <path d="M28 17v25M44 17v13M60 17v31M76 17v17M92 17v27" stroke={GRUEN} strokeWidth="4.4" />
      <path d="M12 62V40h9v14h14V40h2v0M12 62h96V40h-9v14H85" fill="none" />
      <path d="M12 54h96v8H12z" fill={STAHL} />
    </>
  ),
  kondensator: (
    <>
      <rect x="14" y="12" width="92" height="40" rx="6" fill={HELL} />
      <path d="M14 22h78q8 0 8 7t-8 7H28q-8 0-8 6t8 6h78" fill="none" stroke={PETROL} strokeWidth="6" />
      <path d="M46 52q-5 7 0 9 5-2 0-9zM66 52q-5 7 0 9 5-2 0-9zM86 52q-5 7 0 9 5-2 0-9z" fill={BLAU} strokeWidth="1.6" />
    </>
  ),
  pumpe: (
    <>
      <rect x="66" y="22" width="40" height="28" rx="4" fill={ROT} />
      <path d="M76 22v28M86 22v28M96 22v28" strokeWidth="1.8" />
      <path d="M40 10H22v16" fill={PETROL} />
      <circle cx="44" cy="36" r="23" fill={PETROL} />
      <circle cx="44" cy="36" r="10" fill={P} />
      <path d="M44 26q8 4 10 10M54 36q-4 8-10 10M44 46q-8-4-10-10M34 36q4-8 10-10" fill="none" />
      <path d="M10 60h100" strokeWidth="4" />
    </>
  ),
  becken: (
    <>
      <path d="M8 18h104l-8 44H16z" fill={STAHL} />
      <path d="M17 26h86l-5 32H22z" fill={BLAU} />
      <path d="M26 36q7-6 14 0t14 0M62 46q7-6 14 0t14 0" stroke={HELL} fill="none" />
      <path d="M80 6v34M92 6v34M80 16h12M80 25h12M80 34h12" strokeWidth="3" />
    </>
  ),
  bypass: (
    <>
      <path d="M4 50h30q8 0 8-10V26q0-12 12-12h12q12 0 12 12v14q0 10 8 10h30" fill="none" strokeWidth="13" />
      <path d="M4 50h30q8 0 8-10V26q0-12 12-12h12q12 0 12 12v14q0 10 8 10h30" fill="none" stroke={STAHL} strokeWidth="8" />
      <circle cx="60" cy="14" r="12" fill={ROT} />
      <circle cx="60" cy="14" r="4" fill={P} />
      <path d="M60 2v24M48 14h24" />
      <path d="M36 50h48" strokeDasharray="4 5" />
    </>
  ),
  druck: (
    <>
      <path d="M40 58l-6 5M80 58l6 5" strokeWidth="4" />
      <rect x="36" y="4" width="48" height="56" rx="20" fill={SENF} />
      <path d="M36 22h48M36 46h48" />
      <circle cx="60" cy="34" r="9" fill={P} />
      <path d="M60 34l5-5" stroke={ROT} />
      <path d="M84 14h22v10" fill="none" strokeWidth="5" />
    </>
  ),
  kuehlturm: (
    <>
      <path d="M40 14q-8-8 2-11 4-5 12-1 8-5 14 1 12 0 8 11" fill={P} />
      <path d="M36 14h48q-8 22 10 48H26q18-26 10-48z" fill={STAHL} />
      <path d="M38 22h44" stroke={ROT} strokeWidth="6" />
      <path d="M34 62l5-10 7 10 7-10 7 10 7-10 7 10 7-10 5 10" fill="none" strokeWidth="1.8" />
    </>
  ),
  sicherheit: (
    <>
      <path d="M30 60h60M50 60V44h20v16" fill={GRAU} strokeWidth="3" />
      <path d="M42 44h36l-6-10H48z" fill={ROT} />
      <path d="M52 34l16-4-16-5 16-5-16-4" fill="none" />
      <path d="M48 14h24" strokeWidth="4" />
      <path d="M82 40q12-3 14-12M84 32q8-3 9-10M38 40q-12-3-14-12M36 32q-8-3-9-10" fill="none" stroke={GRAU} strokeWidth="3" />
    </>
  ),
  entgaser: (
    <>
      <rect x="12" y="32" width="96" height="26" rx="13" fill={PETROL} />
      <path d="M44 32V20q0-12 16-12t16 12v12z" fill={STAHL} />
      <circle cx="54" cy="22" r="3" fill={P} strokeWidth="1.6" />
      <circle cx="64" cy="16" r="2.4" fill={P} strokeWidth="1.6" />
      <circle cx="66" cy="26" r="3.4" fill={P} strokeWidth="1.6" />
      <path d="M26 45h68" stroke={HELL} strokeWidth="3" />
      <path d="M60 8V1" strokeWidth="4" />
    </>
  ),
  filter: (
    <>
      <path d="M22 6h76L70 36v16l-20 8V36z" fill={SENF} />
      <path d="M31 16h58M41 26h38" strokeDasharray="5 4" />
      <circle cx="44" cy="11" r="2.4" fill={T} />
      <circle cx="60" cy="11" r="2.4" fill={T} />
      <circle cx="76" cy="11" r="2.4" fill={T} />
      <path d="M60 56q-4 5 0 7 4-2 0-7z" fill={BLAU} strokeWidth="1.6" />
    </>
  ),
  werkstatt: (
    <>
      <g transform="rotate(38 60 34)">
        <path d="M55 20h10v42H55z" fill={BRAUN} />
        <path d="M42 6h36v15H42z" fill={GRAU} />
      </g>
      <g transform="rotate(-40 60 34)">
        <path d="M55 22h10v40q-5 5-10 0z" fill={ROT} />
        <path d="M49 4q-8 8-2 17 13 8 26 0 6-9-2-17v11H49z" fill={STAHL} />
      </g>
    </>
  ),
  endlager: (
    <>
      <path d="M4 62Q8 8 60 8t56 54z" fill={BRAUN} />
      <path d="M22 62q2-38 38-38t38 38z" fill={T} />
      <Fass x={33} y={37} />
      <Fass x={53} y={37} farbe={ROT} />
      <Fass x={73} y={37} />
      <Strahl x={62} y={49} r={5.5} farbe={P} />
    </>
  ),
  bremse: (
    <>
      <circle cx="54" cy="35" r="26" fill={STAHL} />
      <circle cx="54" cy="35" r="9" fill={T} />
      <circle cx="54" cy="35" r="19" fill="none" strokeDasharray="3 5" />
      <path d="M70 14q22 8 20 34l-16 4q2-20-12-26z" fill={ROT} />
      <path d="M90 30h20" strokeWidth="5" />
    </>
  ),
  automatik: (
    <>
      <rect x="20" y="6" width="80" height="54" rx="4" fill={PETROL} />
      <circle cx="42" cy="24" r="10" fill={P} />
      <circle cx="78" cy="24" r="10" fill={P} />
      <path d="M42 24v-7M78 24v-7" stroke={ROT} />
      <circle cx="36" cy="46" r="3.6" fill={ROT} />
      <circle cx="50" cy="46" r="3.6" fill={SENF} />
      <circle cx="64" cy="46" r="3.6" fill={GRUEN} />
      <path d="M78 41v10M86 41v10" strokeWidth="4" />
    </>
  ),
  notaus: (
    <>
      <rect x="22" y="38" width="76" height="22" rx="4" fill={SENF} />
      <path d="M28 60l8-22M44 60l8-22M60 60l8-22M76 60l8-22" strokeWidth="4" />
      <rect x="48" y="26" width="24" height="14" fill={GRAU} />
      <path d="M34 28q0-20 26-20t26 20z" fill={ROT} />
      <path d="M46 17q6-4 14-4" stroke={P} strokeWidth="3" fill="none" />
    </>
  ),
  tauscher: (
    <>
      <rect x="10" y="16" width="100" height="36" rx="18" fill={STAHL} />
      <path d="M10 26h70q12 0 12 8t-12 8H10" fill="none" stroke={ROT} strokeWidth="5" />
      <path d="M10 34h66" fill="none" stroke={ROT} strokeWidth="5" />
      <path d="M40 16V4M84 52v11" strokeWidth="8" />
      <path d="M40 16V4M84 52v11" stroke={BLAU} strokeWidth="4" />
      <path d="M26 16v36" />
    </>
  ),
}

/** Illustration im Format 120 × 64. */
export function Bild({ kind }: { kind: TileKind }) {
  return (
    <g fill="none" stroke={T} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
      {BILDER[kind]}
    </g>
  )
}

export function BildSvg({ kind, className }: { kind: TileKind; className?: string }) {
  return (
    <svg viewBox="0 -2 120 68" className={className} aria-hidden="true">
      <Bild kind={kind} />
    </svg>
  )
}
