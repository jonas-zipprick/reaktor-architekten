import { useEffect, useRef, useState } from 'react'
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
  lineKind,
  onSelect,
  onChip,
  onBackground,
}: {
  state: GameState
  selectedId: string | null
  targetIds: string[]
  showLines: boolean
  lineKind?: 'water' | 'steam' | null
  onSelect: (tile: Tile) => void
  onChip?: (tile: Tile, kind: 'water' | 'steam' | 'heat' | 'fuel' | 'wear' | 'marker') => void
  onBackground?: () => void
}) {
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ dist: number; scale: number } | null>(null)

  const tiles = Array.isArray(state.tiles) ? state.tiles : []
  const centers = tiles.map((tile) => ({ tile, ...hexCenter(tile.q, tile.r) }))
  const xs = centers.map((item) => item.x)
  const ys = centers.map((item) => item.y)
  const minX = Math.min(...xs, 0) - 78
  const minY = Math.min(...ys, 0) - 78
  const maxX = Math.max(...xs, 0) + 78
  const maxY = Math.max(...ys, 0) + 78
  const boardWidth = maxX - minX
  const boardHeight = maxY - minY

  useEffect(() => {
    const box = viewport.current
    if (!box) return
    const fit = () => {
      const scale = Math.min(1.35, box.clientWidth / boardWidth, box.clientHeight / boardHeight)
      setView({
        x: (box.clientWidth - boardWidth * scale) / 2,
        y: (box.clientHeight - boardHeight * scale) / 2,
        scale,
      })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    return () => observer.disconnect()
  }, [boardWidth, boardHeight, tiles.length])

  const exchanger = tiles.find((tile) => tile.kind === 'waermetauscher' && !tile.faceDown)
  const separated = Boolean(state.mechanics?.radiation && exchanger && !isBroken(exchanger, state.balance))
  const byKind = (kind: string) => tiles.find((tile) => tile.kind === kind && !tile.faceDown)
  const pathOf = (kinds: string[]) =>
    kinds
      .map((kind) => byKind(kind))
      .filter((tile): tile is NonNullable<typeof tile> => Boolean(tile))

  return (
    <div
      ref={viewport}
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
        if (drag.current.moved) {
          setView((prev) => clampView({ ...prev, x: drag.current!.vx + dx, y: drag.current!.vy + dy }, viewport.current, boardWidth, boardHeight))
        }
      }}
      onPointerUp={(event) => {
        const moved = drag.current?.moved
        drag.current = null
        if (moved) return
        if (event.target === event.currentTarget || (event.target as Element).classList?.contains('board-svg')) {
          onBackground?.()
        }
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
          const scale = Math.min(2.2, Math.max(0.45, pinch.current.scale * (dist / pinch.current.dist)))
          setView((prev) => clampView({ ...prev, scale }, viewport.current, boardWidth, boardHeight))
        }
      }}
      onTouchEnd={() => {
        pinch.current = null
      }}
    >
      <svg
        className="board-svg"
        viewBox={`${minX} ${minY} ${boardWidth} ${boardHeight}`}
        width={boardWidth}
        height={boardHeight}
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
                <foreignObject x={x - 26} y={y - 36} width="52" height="50">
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
                      onPick={onChip ? (kind) => onChip(tile, kind) : undefined}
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
        {showLines && lineKind === 'water' && (
          <g pointerEvents="none">
            {drawCircuit(
              separated
                ? pathOf(['brennkammer', 'waermetauscher', 'brennkammer'])
                : pathOf(['wasserzufuhr', 'brennkammer', 'dampferzeuger', 'kondensator', 'wasserzufuhr']),
              separated ? '#c4492c' : '#1d4e89',
            )}
            {separated && drawCircuit(pathOf(['wasserzufuhr', 'dampferzeuger', 'kondensator', 'wasserzufuhr']), '#1d4e89')}
          </g>
        )}
        {showLines && lineKind === 'steam' && (
          <g pointerEvents="none">
            {drawCircuit(pathOf(['dampferzeuger', 'dampfsammler', 'turbine', 'kondensator']), '#8d1f1f')}
            {drawCircuit(pathOf(['dampfsammler', 'bypassventil', 'kondensator']), '#8d1f1f')}
            {drawCircuit(pathOf(['dampfsammler', 'druckbehaelter']), '#8d1f1f')}
            {drawCircuit(pathOf(['dampfsammler', 'sicherheitsventil']), '#8d1f1f')}
            {drawCircuit(pathOf(['dampfsammler', 'deaerator']), '#8d1f1f')}
          </g>
        )}
        {centers.map(({ tile, x, y }) => {
          if (tile.faceDown) return null
          return (
            <g key={`${tile.id}-label`} pointerEvents="none">
              <rect x={x - 34} y={y + 14} width="68" height="18" rx="2" fill="#1b1b1b" opacity="0.94" />
              <text x={x} y={y + 27} textAnchor="middle" fill="#f6edd4" fontSize="12" fontWeight="700">
                {shortName(tile)} {tile.kind === 'brennkammer' ? `${tile.heat}/${heatCapacity(tile, state)}` : shortCap(tile, state)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function clampView(
  view: { x: number; y: number; scale: number },
  box: HTMLDivElement | null,
  boardWidth: number,
  boardHeight: number,
) {
  if (!box) return view
  return {
    ...view,
    x: clampAxis(view.x, box.clientWidth, boardWidth * view.scale),
    y: clampAxis(view.y, box.clientHeight, boardHeight * view.scale),
  }
}

function clampAxis(pos: number, viewSize: number, contentSize: number): number {
  if (contentSize <= viewSize) return (viewSize - contentSize) / 2
  return Math.min(16, Math.max(viewSize - contentSize - 16, pos))
}

function drawCircuit(tiles: Tile[], color: string) {
  return tiles.slice(1).map((tile, index) => {
    const a = hexCenter(tiles[index].q, tiles[index].r)
    const b = hexCenter(tile.q, tile.r)
    return <line key={`${tiles[index].id}-${tile.id}-${color}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="6" opacity="0.95" />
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
    brennstabsteuerung: 'Stab',
    kuehlwasserbecken: 'Becken',
    wasserpumpe: 'Pumpe',
    kuehlturm: 'Kühlturm',
    bypassventil: 'Bypass',
    turbinenventil: 'Ventil',
    druckbehaelter: 'Druck',
    kondensator: 'Kondens',
    deaerator: 'Entgas.',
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
  if ((tile.kind === 'brennstabsteuerung' || tile.kind === 'brennkammer') && tile.fuel + tile.poisonedFuel > 0) {
    return `${tile.fuel + tile.poisonedFuel}`
  }
  if (tile.radioWaste > 0) return `E${tile.radioWaste}`
  if (tile.wear > 0) return `V${tile.wear}`
  const cap = usableCapacity(tile, state.balance)
  return cap > 0 ? `${cap}` : 'def'
}
