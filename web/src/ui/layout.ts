import type { Tile, TileKind } from '../game/types.ts'

export interface Lage {
  /** Breite eines Sechsecks in Pixeln, von Flanke zu Flanke. */
  w: number
  /** Mittelpunkte in der Reihenfolge der Felder. */
  punkte: { x: number; y: number }[]
  breite: number
  hoehe: number
}

const W3 = Math.sqrt(3)

/** Punktspitze oben: Nachbarn in Axialkoordinaten. */
const RICHTUNG: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
]

interface Zelle {
  q: number
  r: number
}

const PARTNER: Partial<Record<TileKind, TileKind[]>> = {
  kammer: ['stab', 'trommel', 'becken', 'kondensator', 'tauscher', 'kuehlturm', 'notaus', 'lager', 'fluss'],
  stab: ['kammer', 'lager', 'notaus'],
  lager: ['stab', 'kammer'],
  notaus: ['kammer', 'stab'],
  kuehlturm: ['kammer', 'tauscher'],
  trommel: ['kammer', 'turbine', 'bypass', 'druck', 'tauscher', 'sicherheit', 'entgaser'],
  turbine: ['trommel', 'generator', 'bremse', 'bypass'],
  generator: ['turbine', 'netz', 'automatik'],
  netz: ['generator', 'automatik'],
  automatik: ['generator', 'netz'],
  bremse: ['turbine'],
  becken: ['kammer', 'fluss', 'filter', 'kondensator'],
  kondensator: ['kammer', 'fluss', 'bypass', 'becken', 'tauscher'],
  tauscher: ['kammer', 'trommel', 'kondensator', 'fluss'],
  fluss: ['becken', 'kondensator', 'filter', 'tauscher', 'kammer'],
  filter: ['fluss', 'becken'],
  bypass: ['trommel', 'kondensator', 'turbine'],
  druck: ['trommel'],
  sicherheit: ['trommel', 'kammer'],
  entgaser: ['trommel', 'kammer'],
  werkstatt: ['endlager', 'fluss'],
  endlager: ['fluss', 'werkstatt'],
}

const REIHENFOLGE: TileKind[] = [
  'kammer',
  'stab',
  'trommel',
  'turbine',
  'generator',
  'netz',
  'becken',
  'kondensator',
  'tauscher',
  'fluss',
  'lager',
  'notaus',
  'kuehlturm',
  'bypass',
  'druck',
  'sicherheit',
  'entgaser',
  'bremse',
  'automatik',
  'filter',
  'werkstatt',
  'endlager',
]

const schluessel = (q: number, r: number) => `${q},${r}`

function nachbarnVon(z: Zelle): Zelle[] {
  return RICHTUNG.map(([dq, dr]) => ({ q: z.q + dq, r: z.r + dr }))
}

function freieZellen(belegt: Map<string, string>): Zelle[] {
  const gesehen = new Set<string>()
  const out: Zelle[] = []
  for (const key of belegt.keys()) {
    const [q, r] = key.split(',').map(Number)
    for (const n of nachbarnVon({ q, r })) {
      const k = schluessel(n.q, n.r)
      if (belegt.has(k) || gesehen.has(k)) continue
      gesehen.add(k)
      out.push(n)
    }
  }
  return out
}

function partnerZahl(kind: TileKind, zelle: Zelle, belegt: Map<string, string>, arten: Map<string, TileKind>): number {
  const partner = PARTNER[kind] ?? []
  let n = 0
  for (const nb of nachbarnVon(zelle)) {
    const id = belegt.get(schluessel(nb.q, nb.r))
    if (!id) continue
    const art = arten.get(id)
    if (art && partner.includes(art)) n += art === 'kammer' && kind === 'stab' ? 4 : 2
    else n += 0.15
  }
  return n
}

/** Legt zusammengehörige Felder aneinander. Der Kontrollstab kommt direkt neben eine Kammer. */
export function legeFelder(tiles: Pick<Tile, 'id' | 'kind'>[]): Map<string, Zelle> {
  const lage = new Map<string, Zelle>()
  if (tiles.length === 0) return lage
  const arten = new Map(tiles.map((t) => [t.id, t.kind]))
  const belegt = new Map<string, string>()
  const offen = tiles.slice().sort((a, b) => REIHENFOLGE.indexOf(a.kind) - REIHENFOLGE.indexOf(b.kind) || a.id.localeCompare(b.id, 'de', { numeric: true }))

  const setzen = (id: string, z: Zelle) => {
    lage.set(id, z)
    belegt.set(schluessel(z.q, z.r), id)
  }

  const erste = offen.shift()!
  setzen(erste.id, { q: 0, r: 0 })

  for (const tile of offen) {
    const kandidaten = freieZellen(belegt)
    let best = kandidaten[0] ?? { q: lage.size, r: 0 }
    let wert = -Infinity
    for (const z of kandidaten) {
      let score = partnerZahl(tile.kind, z, belegt, arten)
      if (tile.kind === 'stab') {
        const kammerOhneStab = nachbarnVon(z).some((nb) => {
          const id = belegt.get(schluessel(nb.q, nb.r))
          if (!id || arten.get(id) !== 'kammer') return false
          return ![...lage.entries()].some(([sid, sz]) => arten.get(sid) === 'stab' && nachbarnVon(sz).some((k) => k.q === nb.q && k.r === nb.r))
        })
        if (kammerOhneStab) score += 8
      }
      score -= 0.08 * (Math.abs(z.q) + Math.abs(z.r) + Math.abs(z.q + z.r))
      if (score > wert) {
        wert = score
        best = z
      }
    }
    setzen(tile.id, best)
  }

  const partnerHier = (id: string, z: Zelle) => {
    const kind = arten.get(id)
    const partner = (kind && PARTNER[kind]) || []
    return nachbarnVon(z).some((nb) => {
      const other = belegt.get(schluessel(nb.q, nb.r))
      return other !== undefined && partner.includes(arten.get(other)!)
    })
  }
  for (let runde = 0; runde < 8; runde++) {
    let bewegt = false
    for (const tile of tiles) {
      const z = lage.get(tile.id)
      if (!z || partnerHier(tile.id, z)) continue
      for (const other of tiles) {
        if (other.id === tile.id) continue
        const oz = lage.get(other.id)
        if (!oz) continue
        lage.set(tile.id, oz)
        lage.set(other.id, z)
        belegt.set(schluessel(oz.q, oz.r), tile.id)
        belegt.set(schluessel(z.q, z.r), other.id)
        const stabBleibt = tiles.filter((t) => t.kind === 'stab').every((stab) => {
          const sz = lage.get(stab.id)!
          return nachbarnVon(sz).some((nb) => arten.get(belegt.get(schluessel(nb.q, nb.r)) ?? '') === 'kammer')
        })
        const wasser = tile.kind === 'becken' || tile.kind === 'kondensator' || tile.kind === 'tauscher' || tile.kind === 'fluss'
        if (stabBleibt && partnerHier(tile.id, oz) && (wasser || partnerHier(other.id, z) || !partnerHier(other.id, oz))) {
          bewegt = true
          break
        }
        lage.set(tile.id, z)
        lage.set(other.id, oz)
        belegt.set(schluessel(z.q, z.r), tile.id)
        belegt.set(schluessel(oz.q, oz.r), other.id)
      }
    }
    if (!bewegt) break
  }

  // Falls ein Stab doch nicht an einer Kammer liegt, tauscht er mit einem Nachbarn der Kammer.
  for (const stab of tiles.filter((t) => t.kind === 'stab')) {
    const sz = lage.get(stab.id)
    if (!sz) continue
    const schon = nachbarnVon(sz).some((nb) => {
      const id = belegt.get(schluessel(nb.q, nb.r))
      return id !== undefined && arten.get(id) === 'kammer'
    })
    if (schon) continue
    const kammer = tiles.find((t) => t.kind === 'kammer')
    const kz = kammer ? lage.get(kammer.id) : undefined
    if (!kammer || !kz) continue
    const platz = nachbarnVon(kz).find((nb) => {
      const id = belegt.get(schluessel(nb.q, nb.r))
      return id !== undefined && arten.get(id) !== 'kammer' && arten.get(id) !== 'stab'
    })
    if (!platz) continue
    const andere = belegt.get(schluessel(platz.q, platz.r))!
    lage.set(stab.id, platz)
    lage.set(andere, sz)
    belegt.set(schluessel(platz.q, platz.r), stab.id)
    belegt.set(schluessel(sz.q, sz.r), andere)
  }
  return lage
}

function pixel(z: Zelle, w: number): { x: number; y: number } {
  const radius = w / W3
  return { x: w * (z.q + z.r / 2), y: radius * 1.5 * z.r }
}

/** Sucht die größte Feldgröße, bei der die gelegte Anlage in die Fläche passt. */
export function besteLage(felder: Pick<Tile, 'id' | 'kind'>[] | number, breite: number, hoehe: number, maxW = 236): Lage {
  const tiles = typeof felder === 'number' ? Array.from({ length: felder }, (_, i) => ({ id: `f-${i}`, kind: 'kammer' as TileKind })) : felder
  if (tiles.length === 0 || breite <= 0 || hoehe <= 0) return { w: 0, punkte: [], breite, hoehe }
  const zellen = legeFelder(tiles)
  const roh = tiles.map((t) => pixel(zellen.get(t.id) ?? { q: 0, r: 0 }, 1))
  const xs = roh.map((p) => p.x)
  const ys = roh.map((p) => p.y)
  const halbH = 1 / W3
  const spanX = Math.max(...xs) - Math.min(...xs) + 1.08
  const spanY = Math.max(...ys) - Math.min(...ys) + halbH * 2.15
  const w = Math.min(maxW, (breite * 0.98) / spanX, (hoehe * 0.98) / spanY)
  const punkteRoh = tiles.map((t) => pixel(zellen.get(t.id) ?? { q: 0, r: 0 }, w))
  const minX = Math.min(...punkteRoh.map((p) => p.x))
  const maxX = Math.max(...punkteRoh.map((p) => p.x))
  const minY = Math.min(...punkteRoh.map((p) => p.y))
  const maxY = Math.max(...punkteRoh.map((p) => p.y))
  const dx = (breite - (maxX - minX)) / 2 - minX
  const dy = (hoehe - (maxY - minY)) / 2 - minY
  return { w, punkte: punkteRoh.map((p) => ({ x: p.x + dx, y: p.y + dy })), breite, hoehe }
}
