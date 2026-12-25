import { useRef, useState } from 'react'
import type { GameState, Tile } from '../game/types'
import { heatCapacity, isBroken, steamAmount, usableCapacity, waterAmount } from '../game/plant'
import { ChipStack, MachineArt } from './art'

const SIZE = 46

function hexCenter(q: number, r: number): { x: number; y: number } {
  const x = SIZE * Math.sqrt(3) * (q + r / 2)
  const y = SIZE * 1.5 * r
  return { x, y }
}

function hexPoints(cx: number, cy: number): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    pts.push(`${cx + SIZE * Math.cos(angle)},${cy + SIZE * Math.sin(angle)}`)
  }
  return pts.join(' ')
}

export function Board({
  state,
  selectedId,
  targetIds,
  showLines,
  onSelect,
}: {
  state: GameState
  selectedId: string | null
  targetIds: string[]
  showLines: boolean
  onSelect: (tile: Tile) => void
}) {
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ dist: number; scale: number } | null>(null)

  const centers = state.tiles.map((tile) => ({ tile, ...hexCenter(tile.q, tile.r) }))
  const xs = centers.map((item) => item.x)
  const ys = centers.map((item) => item.y)
  const minX = Math.min(...xs, 0) - 78
  const minY = Math.min(...ys, 0) - 78
  const maxX = Math.max(...xs, 0) + 78
  const maxY = Math.max(...ys, 0) + 108

  const exchanger = state.tiles.find((tile) => tile.kind === 'waermetauscher' && !tile.faceDown)
  const separated = Boolean(state.mechanics.radiation && exchanger && !isBroken(exchanger, state.balance))
  const byKind = (kind: string) => state.tiles.find((tile) => tile.kind === kind && !tile.faceDown)
  const pathOf = (kinds: string[]) =>
    kinds
      .map((kind) => byKind(kind))
      .filter((tile): tile is NonNullable<typeof tile> => Boolean(tile))

  return (
    <div
      className="board-viewport"
      onPointerDown={(event) => {
        if (event.pointerType === 'touch' && event.isPrimary === false) return
        drag.current = { x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false }
      }}
      onPointerMove={(event) => {
        if (!drag.current) return
        const dx = event.clientX - drag.current.x
        const dy = event.clientY - drag.current.y
        if (Math.hypot(dx, dy) > 8) drag.current.moved = true
        if (drag.current.moved) setView((prev) => ({ ...prev, x: drag.current!.vx + dx, y: drag.current!.vy + dy }))
      }}
      onPointerUp={() => {
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onWheel={(event) => {
        event.preventDefault()
        const next = Math.min(2.2, Math.max(0.55, view.scale * (event.deltaY > 0 ? 0.92 : 1.08)))
        setView((prev) => ({ ...prev, scale: next }))
      }}
      onTouchStart={(event) => {
        if (event.touches.length === 2) {
          const a = event.touches[0]
          const b = event.touches[1]
          pinch.current = { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), scale: view.scale }
        }
      }}
      onTouchMove={(event) => {
        if (event.touches.length === 2 && pinch.current) {
          const a = event.touches[0]
          const b = event.touches[1]
          const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
          const scale = Math.min(2.2, Math.max(0.55, pinch.current.scale * (dist / pinch.current.dist)))
          setView((prev) => ({ ...prev, scale }))
        }
      }}
      onTouchEnd={() => {
        pinch.current = null
      }}
    >
      <svg
        className="board-svg"
        viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
      >
        {centers.map(({ tile, x, y }) => {
          const selected = tile.id === selectedId
          const target = targetIds.includes(tile.id)
          const broken = isBroken(tile, state.balance)
          return (
            <g
              key={tile.id}
              className="hex"
              onPointerUp={(event) => {
                event.stopPropagation()
                const moved = drag.current?.moved
                drag.current = null
                if (moved) return
                onSelect(tile)
              }}
            >
              <polygon
                points={hexPoints(x, y)}
                fill={tile.faceDown ? '#3a463c' : broken ? '#4a4038' : separated && tile.kind === 'waermetauscher' ? '#e7c98a' : '#d9cba3'}
                stroke={selected ? '#f0d36a' : target ? '#7dcea0' : tile.radioactive ? '#3f8f4a' : '#1b1b1b'}
                strokeWidth={selected || target ? 4 : 2}
              />
              {!tile.faceDown && (
                <foreignObject x={x - 28} y={y - 30} width="56" height="60">
                  <div className="hex-body">
                    <ChipStack
                      water={tile.water}
                      dirty={tile.dirty}
                      heat={tile.heat}
                      fuel={tile.fuel}
                      poisoned={tile.poisonedFuel}
                      steam={tile.steam}
                      dirtySteam={tile.dirtySteam}
                      hot={tile.hot}
                      hotDirty={tile.hotDirty}
                      hotSteam={tile.hotSteam}
                      hotDirtySteam={tile.hotDirtySteam}
                      radioWaste={tile.radioWaste}
                      wear={tile.wear + tile.filterLoad + tile.waste}
                    />
                    <MachineArt kind={tile.kind} />
                    {tile.radioactive && <span className="rad-mark">☢</span>}
                  </div>
                </foreignObject>
              )}
              {tile.faceDown && (
                <text x={x} y={y + 4} textAnchor="middle" fill="#d7c48a" fontSize="11">
                  ?
                </text>
              )}
            </g>
          )
        })}
        {showLines && (
          <g pointerEvents="none">
            {drawCircuit(
              separated
                ? pathOf(['brennkammer', 'waermetauscher', 'brennkammer'])
                : pathOf(['wasserzufuhr', 'brennkammer', 'dampferzeuger']),
              separated ? '#c4492c' : '#3f8f4a',
            )}
            {drawCircuit(
              separated
                ? pathOf(['waermetauscher', 'dampferzeuger', 'dampfsammler', 'turbine', 'kondensator', 'waermetauscher'])
                : pathOf(['dampferzeuger', 'dampfsammler', 'turbine', 'kondensator', 'wasserzufuhr']),
              separated ? '#3d8ec4' : '#d7c48a',
            )}
          </g>
        )}
        {centers.map(({ tile, x, y }) => {
          if (tile.faceDown) return null
          const drop = (Math.abs(tile.q) + Math.abs(tile.r)) % 2 === 0 ? 0 : 14
          return (
            <g key={`${tile.id}-label`} pointerEvents="none">
              <rect x={x - 36} y={y + 22 + drop} width="72" height="20" rx="2" fill="#1b1b1b" opacity="0.92" />
              <text x={x} y={y + 36 + drop} textAnchor="middle" fill="#f6edd4" fontSize="13" fontWeight="700">
                {shortName(tile)} {tile.kind === 'brennkammer' ? `${tile.heat}/${heatCapacity(tile, state)}` : shortCap(tile, state)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function drawCircuit(tiles: Tile[], color: string) {
  return tiles.slice(1).map((tile, index) => {
    const a = hexCenter(tiles[index].q, tiles[index].r)
    const b = hexCenter(tile.q, tile.r)
    return <line key={`${tiles[index].id}-${tile.id}-${color}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="3" opacity="0.8" />
  })
}

function shortName(tile: Tile): string {
  const names: Record<string, string> = {
    brennkammer: 'Kammer',
    dampferzeuger: 'Erzeuger',
    wasserzufuhr: 'Zufuhr',
    turbine: 'Turbine',
    generator: 'Generator',
    netzanschluss: 'Netz',
    dampfsammler: 'Sammler',
    brennstabsteuerung: 'Stäbe',
    kuehlwasserbecken: 'Becken',
    wasserpumpe: 'Pumpe',
    kuehlturm: 'Kühlturm',
    bypassventil: 'Bypass',
    turbinenventil: 'Ventil',
    druckbehaelter: 'Druck',
    kondensator: 'Kondens',
    deaerator: 'Deaer.',
    sicherheitsventil: 'Sicherh.',
    turbinenbremse: 'Bremse',
    werkstatt: 'Werkstatt',
    abfalllager: 'Abfall',
    synchronisationsautomatik: 'Sync',
    notabschaltung: 'Not-Aus',
    wasserfilter: 'Filter',
    waermetauscher: 'Tauscher',
    dekontamination: 'Dekont.',
    rueckhaltebecken: 'Rückhalt',
    endlager: 'Endlager',
    strahlenschutz: 'Schutz',
  }
  return names[tile.kind] ?? tile.label
}

function shortCap(tile: Tile, state: GameState): string {
  if (waterAmount(tile) > 0) return `${waterAmount(tile)}`
  if (steamAmount(tile) > 0) return `${steamAmount(tile)}`
  if (tile.radioWaste > 0) return `E${tile.radioWaste}`
  if (tile.wear > 0) return `V${tile.wear}`
  const cap = usableCapacity(tile, state.balance)
  return cap > 0 ? `${cap}` : 'def'
}
