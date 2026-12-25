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
      {kind === 'waermetauscher' && (
        <>
          <rect x="8" y="18" width="20" height="28" rx="3" fill="#c4492c" stroke="#1b1b1b" />
          <rect x="36" y="18" width="20" height="28" rx="3" fill="#3d6f8c" stroke="#1b1b1b" />
          <path d="M28 26 H36 M28 38 H36" stroke="#f0d36a" strokeWidth="3" />
        </>
      )}
      {kind === 'dekontamination' && (
        <>
          <rect x="14" y="16" width="36" height="32" rx="4" fill="#3f8f4a" stroke="#1b1b1b" />
          <circle cx="32" cy="32" r="8" fill="#d9e4e6" />
          <path d="M32 24 V40 M24 32 H40" stroke="#1b1b1b" strokeWidth="2" />
        </>
      )}
      {kind === 'rueckhaltebecken' && (
        <>
          <rect x="8" y="20" width="48" height="28" rx="3" fill="#2f5870" stroke="#d5e6ee" />
          <path d="M12 32 Q22 26 32 32 T52 32" fill="none" stroke="#9fd0e6" strokeWidth="2" />
          <rect x="10" y="18" width="44" height="4" fill="#8d1f1f" />
        </>
      )}
      {kind === 'endlager' && (
        <>
          <rect x="16" y="22" width="32" height="26" fill="#3f8f4a" stroke="#1b1b1b" />
          <path d="M16 22 L32 10 L48 22" fill="#f0d36a" stroke="#1b1b1b" />
          <circle cx="32" cy="34" r="5" fill="#1b1b1b" />
        </>
      )}
      {kind === 'strahlenschutz' && (
        <>
          <circle cx="32" cy="32" r="18" fill="#f0d36a" stroke="#1b1b1b" />
          <path d="M32 18 L40 34 H24 Z" fill="#1b1b1b" />
          <circle cx="32" cy="36" r="3" fill="#1b1b1b" />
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
  hot = 0,
  hotDirty = 0,
  hotSteam = 0,
  hotDirtySteam = 0,
  radioWaste = 0,
  onPick,
}: {
  water: number
  dirty: number
  heat: number
  fuel: number
  poisoned: number
  steam: number
  dirtySteam: number
  wear: number
  hot?: number
  hotDirty?: number
  hotSteam?: number
  hotDirtySteam?: number
  radioWaste?: number
  onPick?: (kind: 'water' | 'steam' | 'heat' | 'fuel' | 'wear' | 'marker') => void
}) {
  const piles: { count: number; colors: string[]; pick: 'water' | 'steam' | 'heat' | 'fuel' | 'wear' | 'marker' | null }[] = []
  const add = (count: number, colors: string[], pick: 'water' | 'steam' | 'heat' | 'fuel' | 'wear' | 'marker' | null) => {
    if (count > 0) piles.push({ count, colors, pick })
  }
  add(water, ['#3d8ec4'], 'water')
  add(dirty, ['#3d8ec4', '#1a1a1a'], 'water')
  add(hot, ['#3d8ec4', '#3f8f4a'], 'water')
  add(hotDirty, ['#3d8ec4', '#3f8f4a', '#1a1a1a'], 'water')
  add(heat, ['#c4492c'], 'heat')
  add(fuel, ['#3f8f4a'], 'fuel')
  add(poisoned, ['#6fbf73'], 'fuel')
  add(steam, ['#c5d5d8'], 'steam')
  add(dirtySteam, ['#c5d5d8', '#1a1a1a'], 'steam')
  add(hotSteam, ['#c5d5d8', '#3f8f4a'], 'steam')
  add(hotDirtySteam, ['#c5d5d8', '#3f8f4a', '#1a1a1a'], 'steam')
  add(wear, ['#1a1a1a'], 'wear')
  add(radioWaste, ['#3f8f4a'], 'marker')
  if (piles.length === 0) return null
  return (
    <div className="chip-stack" aria-hidden="true">
      {piles.map((pile, pileIndex) => (
        <span
          key={`${pile.pick}-${pileIndex}`}
          className="pile"
          onPointerUp={(event) => {
            if (!onPick || !pile.pick) return
            event.stopPropagation()
            onPick(pile.pick)
          }}
        >
          {Array.from({ length: Math.min(pile.count, 3) }, (_, index) => (
            <span
              key={index}
              className="pile-unit"
              style={{
                marginLeft: index === 0 ? 0 : -7,
                height: 12 + (pile.colors.length - 1) * 4,
                zIndex: index + 1,
              }}
            >
              {pile.colors.map((color, layer) => (
                <span
                  key={`${color}-${layer}`}
                  className="chip"
                  style={{ background: color, left: layer * 2, bottom: layer * 4, zIndex: layer + 1 }}
                />
              ))}
            </span>
          ))}
          {pile.count > 1 && <span className="pile-count">{pile.count}</span>}
        </span>
      ))}
    </div>
  )
}

export function DemandMeter({
  value,
  predicted,
  min,
  max,
  active,
}: {
  value: number
  predicted: number
  min: number
  max: number
  active: boolean
}) {
  const span = Math.max(1, max - min)
  const clamp = (n: number) => Math.max(min - 0.6, Math.min(max + 0.6, n))
  const xOf = (n: number) => 8 + ((clamp(n) - min) / span) * 184
  const band = (n: number) => {
    if (n <= min + 1 || n >= max - 1) return '#8d1f1f'
    if (n <= min + 3 || n >= max - 3) return '#c47a22'
    return '#2f7d4a'
  }
  const needle = (n: number, color: string, opacity: number) => (
    <polygon points={`${xOf(n) - 4},34 ${xOf(n) + 4},34 ${xOf(n)},16`} fill={color} opacity={opacity} />
  )
  const ticks = []
  for (let n = min; n <= max; n++) ticks.push(n)
  return (
    <svg className="demand-meter" viewBox="0 0 200 42" role="img" aria-label={`Netzspannung ${value}`} opacity={active ? 1 : 0.45}>
      {ticks.map((n) => (
        <rect key={n} x={xOf(n) - 184 / span / 2} y="18" width={184 / span} height="10" fill={band(n)} />
      ))}
      <text x="8" y="14" fill="#e7dcc0" fontSize="8">{min}</text>
      <text x="100" y="14" fill="#e7dcc0" fontSize="8" textAnchor="middle">0</text>
      <text x="192" y="14" fill="#e7dcc0" fontSize="8" textAnchor="end">{max}</text>
      {active && needle(predicted, '#f6edd4', 0.45)}
      {needle(value, active ? '#f0d36a' : '#8a8474', 1)}
    </svg>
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
