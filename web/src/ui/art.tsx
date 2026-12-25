import type { ComponentKind } from '../game/types'

export function MachineArt({ kind }: { kind: ComponentKind }) {
  return (
    <svg className="machine-art" viewBox="0 0 64 64" aria-hidden="true">
      {kind === 'brennkammer' && (
        <>
          <rect x="16" y="14" width="32" height="38" rx="4" fill="#6d6252" stroke="#1b1b1b" />
          <rect x="22" y="20" width="20" height="10" fill="#c4492c" />
          <rect x="24" y="34" width="4" height="12" fill="#d7c48a" />
          <rect x="30" y="34" width="4" height="12" fill="#d7c48a" />
          <rect x="36" y="34" width="4" height="12" fill="#d7c48a" />
          <circle cx="32" cy="12" r="4" fill="#8d1f1f" />
        </>
      )}
      {kind === 'dampferzeuger' && (
        <>
          <ellipse cx="32" cy="46" rx="18" ry="8" fill="#4d5c62" />
          <rect x="14" y="18" width="36" height="28" rx="8" fill="#7f9096" stroke="#1b1b1b" />
          <path d="M22 18 C22 8, 42 8, 42 18" fill="none" stroke="#d9e4e6" strokeWidth="3" />
        </>
      )}
      {kind === 'wasserzufuhr' && (
        <>
          <rect x="10" y="28" width="44" height="10" rx="4" fill="#3d6f8c" />
          <circle cx="18" cy="33" r="8" fill="#2f5870" stroke="#d5e6ee" />
          <path d="M40 20 L52 33 L40 46" fill="#7eb6d4" />
        </>
      )}
      {kind === 'turbine' && (
        <>
          <circle cx="32" cy="32" r="18" fill="#5c6660" stroke="#1b1b1b" />
          <path d="M32 32 L32 14 M32 32 L48 40 M32 32 L16 40" stroke="#d7c48a" strokeWidth="3" />
          <circle cx="32" cy="32" r="4" fill="#222" />
        </>
      )}
      {kind === 'generator' && (
        <>
          <rect x="12" y="20" width="40" height="26" rx="4" fill="#3e4a44" stroke="#d7c48a" />
          <circle cx="32" cy="33" r="8" fill="#c4492c" />
          <rect x="28" y="12" width="8" height="10" fill="#888" />
        </>
      )}
      {kind === 'netzanschluss' && (
        <>
          <path d="M18 46 L32 14 L46 46" fill="none" stroke="#d7c48a" strokeWidth="3" />
          <path d="M24 34 H40" stroke="#d7c48a" strokeWidth="3" />
          <circle cx="32" cy="50" r="4" fill="#c4492c" />
        </>
      )}
      {kind === 'dampfsammler' && (
        <>
          <rect x="10" y="24" width="44" height="18" rx="9" fill="#8aa0a4" stroke="#1b1b1b" />
          <rect x="28" y="14" width="8" height="12" fill="#5c6660" />
        </>
      )}
      {kind === 'brennstabsteuerung' && (
        <>
          <rect x="14" y="12" width="36" height="40" rx="3" fill="#cbb98a" stroke="#1b1b1b" />
          <rect x="20" y="20" width="24" height="4" fill="#333" />
          <rect x="20" y="30" width="16" height="4" fill="#333" />
          <rect x="20" y="40" width="20" height="4" fill="#8d1f1f" />
        </>
      )}
      {kind === 'kuehlwasserbecken' && (
        <>
          <rect x="10" y="22" width="44" height="26" rx="3" fill="#2f5870" stroke="#d5e6ee" />
          <path d="M14 34 Q24 28 34 34 T54 34" fill="none" stroke="#9fd0e6" strokeWidth="2" />
        </>
      )}
      {kind === 'wasserpumpe' && (
        <>
          <circle cx="28" cy="34" r="14" fill="#3d6f8c" stroke="#1b1b1b" />
          <rect x="40" y="28" width="14" height="10" fill="#7f9096" />
          <circle cx="28" cy="34" r="4" fill="#d5e6ee" />
        </>
      )}
      {kind === 'kuehlturm' && (
        <>
          <path d="M20 50 L26 16 H38 L44 50 Z" fill="#9aa39a" stroke="#1b1b1b" />
          <ellipse cx="32" cy="16" rx="8" ry="3" fill="#d9e4e6" />
        </>
      )}
      {kind === 'bypassventil' && (
        <>
          <rect x="12" y="28" width="40" height="8" fill="#7f9096" />
          <circle cx="32" cy="32" r="10" fill="#c4492c" stroke="#1b1b1b" />
          <path d="M32 22 V42" stroke="#f0d36a" strokeWidth="2" />
        </>
      )}
      {kind === 'turbinenventil' && (
        <>
          <rect x="12" y="28" width="40" height="8" fill="#5c6660" />
          <circle cx="32" cy="32" r="10" fill="#d7c48a" stroke="#1b1b1b" />
          <path d="M24 32 H40" stroke="#1b1b1b" strokeWidth="2" />
        </>
      )}
      {kind === 'druckbehaelter' && (
        <>
          <rect x="18" y="12" width="28" height="40" rx="12" fill="#6d6252" stroke="#1b1b1b" />
          <rect x="24" y="22" width="16" height="6" fill="#c4492c" />
        </>
      )}
      {kind === 'kondensator' && (
        <>
          <rect x="12" y="16" width="40" height="32" rx="4" fill="#4d6d78" stroke="#1b1b1b" />
          <path d="M18 24 H46 M18 32 H46 M18 40 H46" stroke="#d5e6ee" strokeWidth="2" />
        </>
      )}
      {kind === 'deaerator' && (
        <>
          <ellipse cx="32" cy="34" rx="16" ry="18" fill="#7f9096" stroke="#1b1b1b" />
          <circle cx="32" cy="28" r="5" fill="#d5e6ee" />
        </>
      )}
      {kind === 'sicherheitsventil' && (
        <>
          <rect x="26" y="28" width="12" height="22" fill="#8d1f1f" />
          <path d="M20 28 L32 12 L44 28 Z" fill="#f0d36a" stroke="#1b1b1b" />
        </>
      )}
      {kind === 'turbinenbremse' && (
        <>
          <circle cx="32" cy="32" r="16" fill="none" stroke="#c4492c" strokeWidth="6" />
          <rect x="28" y="14" width="8" height="16" fill="#333" />
        </>
      )}
      {kind === 'werkstatt' && (
        <>
          <rect x="12" y="24" width="40" height="24" fill="#6d6252" stroke="#1b1b1b" />
          <path d="M12 24 L32 12 L52 24" fill="#8d1f1f" />
          <rect x="28" y="34" width="8" height="14" fill="#d7c48a" />
        </>
      )}
      {kind === 'abfalllager' && (
        <>
          <rect x="14" y="20" width="36" height="28" fill="#2a2a2a" stroke="#d7c48a" />
          <path d="M20 28 H44 M20 36 H44" stroke="#777" />
        </>
      )}
      {kind === 'synchronisationsautomatik' && (
        <>
          <circle cx="32" cy="32" r="16" fill="#cbb98a" stroke="#1b1b1b" />
          <path d="M32 32 L32 20" stroke="#8d1f1f" strokeWidth="2" />
          <path d="M32 32 L42 36" stroke="#1b1b1b" strokeWidth="2" />
        </>
      )}
      {kind === 'notabschaltung' && (
        <>
          <rect x="14" y="14" width="36" height="36" rx="4" fill="#8d1f1f" stroke="#f0d36a" strokeWidth="3" />
          <text x="32" y="38" textAnchor="middle" fontSize="16" fill="#f0d36a">
            STOP
          </text>
        </>
      )}
      {kind === 'wasserfilter' && (
        <>
          <rect x="20" y="12" width="24" height="40" rx="4" fill="#d9e4e6" stroke="#1b1b1b" />
          <rect x="24" y="20" width="16" height="24" fill="#3d6f8c" />
        </>
      )}
    </svg>
  )
}

export function ChipStack({
  water,
  dirty,
  heat,
  fuel,
  poisoned,
  steam,
  dirtySteam,
  wear,
}: {
  water: number
  dirty: number
  heat: number
  fuel: number
  poisoned: number
  steam: number
  dirtySteam: number
  wear: number
}) {
  const chips: { color: string; label: string }[] = []
  const push = (count: number, color: string, label: string) => {
    for (let i = 0; i < Math.min(count, 4); i++) chips.push({ color, label })
  }
  push(water, '#3d8ec4', 'W')
  push(dirty, '#3d8ec4', 'S')
  push(heat, '#c4492c', 'H')
  push(fuel, '#3f8f4a', 'U')
  push(poisoned, '#3f8f4a', 'G')
  push(steam, '#d9e4e6', 'D')
  push(dirtySteam, '#8aa0a4', 'D')
  push(wear, '#1a1a1a', 'V')
  if (chips.length === 0) return null
  return (
    <div className="chip-stack" aria-hidden="true">
      {chips.map((chip, index) => (
        <span
          key={`${chip.label}-${index}`}
          className="chip"
          style={{ background: chip.color, marginLeft: index === 0 ? 0 : -6, zIndex: index }}
        />
      ))}
    </div>
  )
}

export function SyncDial({ grid, generator, count }: { grid: number; generator: number; count: number }) {
  const angle = (phase: number) => (phase / count) * 360 - 90
  const hand = (phase: number, color: string) => {
    const rad = (angle(phase) * Math.PI) / 180
    const x = 50 + Math.cos(rad) * 32
    const y = 50 + Math.sin(rad) * 32
    return <line x1="50" y1="50" x2={x} y2={y} stroke={color} strokeWidth="3" />
  }
  return (
    <svg className="sync-dial" viewBox="0 0 100 100" role="img" aria-label="Synchronisationsanzeige">
      <circle cx="50" cy="50" r="44" fill="#e6dcc4" stroke="#1b1b1b" strokeWidth="3" />
      {Array.from({ length: count }, (_, i) => {
        const rad = (angle(i) * Math.PI) / 180
        return (
          <circle key={i} cx={50 + Math.cos(rad) * 36} cy={50 + Math.sin(rad) * 36} r="2.5" fill="#333" />
        )
      })}
      {hand(grid, '#8d1f1f')}
      {hand(generator, '#1d4e89')}
      <circle cx="50" cy="50" r="4" fill="#1b1b1b" />
    </svg>
  )
}
