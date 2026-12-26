import type { Fam, Tile, TileKind } from '../game/types.ts'
import { darfWeg, familienVon } from '../game/wege.ts'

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


/** Häufige Wege sollen Nachbarn sein, sobald beide Felder auf dem Brett liegen. */
const KETTE: [TileKind, TileKind][] = [
  ['lager', 'stab'],
  ['stab', 'kammer'],
  ['kammer', 'turbine'],
  ['kammer', 'trommel'],
  ['trommel', 'turbine'],
  ['turbine', 'generator'],
  ['generator', 'netz'],
  ['turbine', 'kondensator'],
  ['kammer', 'becken'],
  ['kammer', 'kondensator'],
  ['kammer', 'fluss'],
  ['becken', 'fluss'],
  ['kondensator', 'fluss'],
]

const LEHRE_LAGE: Record<string, Zelle> = {
  'lager-1': { q: -2, r: 1 },
  'stab-1': { q: -1, r: 0 },
  'kammer-1': { q: 0, r: 0 },
  'turbine-1': { q: 1, r: 0 },
  'generator-1': { q: 2, r: 0 },
  'netz-1': { q: 3, r: 0 },
  'fluss-1': { q: 0, r: -1 },
  'kondensator-1': { q: 1, r: -1 },
}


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


const KETTENGEWICHT: Record<string, number> = {
  'lager,stab': 5,
  'stab,kammer': 8,
  'kammer,turbine': 8,
  'kammer,trommel': 6,
  'trommel,turbine': 6,
  'turbine,generator': 6,
  'generator,netz': 6,
  'turbine,kondensator': 9,
  'kammer,becken': 3,
  'kammer,kondensator': 2,
  'kammer,fluss': 6,
  'becken,fluss': 2,
  'kondensator,fluss': 2,
}

function kettenTreffer(tiles: Pick<Tile, 'id' | 'kind'>[], lage: Map<string, Zelle>): number {
  let n = 0
  for (const [a, b] of KETTE) {
    const links = tiles.filter((t) => t.kind === a)
    const rechts = tiles.filter((t) => t.kind === b)
    if (links.length === 0 || rechts.length === 0) continue
    const nah = links.some((l) => {
      const lz = lage.get(l.id)
      return lz !== undefined && rechts.some((r) => {
        const rz = lage.get(r.id)
        return rz !== undefined && nachbarZelle(lz, rz)
      })
    })
    if (nah) n += KETTENGEWICHT[`${a},${b}`] ?? 1
  }
  return n
}


const LEITUNGSGEWICHT: Record<Fam, number> = {
  absorption: 8,
  uran: 8,
  stecker: 6,
  dampf: 5,
  wasser: 5,
  waerme: 4,
  dreh: 3,
  schwarz: 2,
}

function alsFeld(t: Pick<Tile, 'id' | 'kind'>): Tile {
  return { id: t.id, kind: t.kind, chips: {}, name: t.kind }
}

function hexAbstand(a: Zelle, b: Zelle): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2
}

interface Kante {
  von: string
  nach: string
  gewicht: number
}

/** Häufige Handgriffe sollen Nachbarn bleiben, auch wenn andere Leitungen kürzer würden. */
const NAH: [TileKind, TileKind, number][] = [
  ['stab', 'kammer', 24],
  ['lager', 'kammer', 16],
  ['kammer', 'turbine', 18],
  ['kammer', 'trommel', 14],
  ['trommel', 'turbine', 14],
  ['turbine', 'generator', 22],
  ['generator', 'netz', 22],
  ['turbine', 'kondensator', 16],
  ['kammer', 'kondensator', 12],
  ['kammer', 'fluss', 12],
  ['becken', 'fluss', 12],
  ['kondensator', 'fluss', 10],
  ['tauscher', 'kammer', 10],
]

/** Jede Leitung, die das Brett dauerhaft zeigt, einmal und gewichtet. */
function kantenVon(tiles: Pick<Tile, 'id' | 'kind'>[]): Kante[] {
  const felder = tiles.map(alsFeld)
  const out: Kante[] = []
  const gesehen = new Set<string>()
  const merke = (von: string, nach: string, gewicht: number) => {
    const key = von < nach ? `${von}|${nach}` : `${nach}|${von}`
    if (gesehen.has(key)) {
      const alt = out.find((k) => (k.von === von && k.nach === nach) || (k.von === nach && k.nach === von))
      if (alt) alt.gewicht += gewicht
      return
    }
    gesehen.add(key)
    out.push({ von, nach, gewicht })
  }
  for (const von of felder) {
    for (const fam of familienVon(von.kind)) {
      for (const nach of felder) {
        if (von.id >= nach.id || !darfWeg({} as never, fam, von, nach)) continue
        merke(von.id, nach.id, LEITUNGSGEWICHT[fam])
      }
    }
  }
  for (const [a, b, gewicht] of NAH) {
    for (const links of tiles.filter((t) => t.kind === a)) {
      for (const rechts of tiles.filter((t) => t.kind === b)) merke(links.id, rechts.id, gewicht)
    }
  }
  return out
}

function leitungsKosten(lage: Map<string, Zelle>, kanten: Kante[]): number {
  let n = 0
  for (const k of kanten) {
    const a = lage.get(k.von)
    const b = lage.get(k.nach)
    if (!a || !b) continue
    n += k.gewicht * hexAbstand(a, b)
  }
  return n
}

function stabAnKammer(tiles: Pick<Tile, 'id' | 'kind'>[], lage: Map<string, Zelle>): boolean {
  return tiles.every((stab) => {
    if (stab.kind !== 'stab') return true
    const sz = lage.get(stab.id)
    return sz !== undefined && tiles.some((k) => k.kind === 'kammer' && lage.get(k.id) !== undefined && nachbarZelle(sz, lage.get(k.id)!))
  })
}

function verbunden(lage: Map<string, Zelle>): boolean {
  const zellen = [...lage.values()]
  if (zellen.length === 0) return false
  const keys = new Set(zellen.map((z) => schluessel(z.q, z.r)))
  const start = zellen[0]
  const gesehen = new Set([schluessel(start.q, start.r)])
  const offen = [start]
  while (offen.length > 0) {
    const z = offen.pop()!
    for (const nb of nachbarnVon(z)) {
      const k = schluessel(nb.q, nb.r)
      if (!keys.has(k) || gesehen.has(k)) continue
      gesehen.add(k)
      offen.push(nb)
    }
  }
  return gesehen.size === zellen.length
}

/** Legt die Felder so, dass die Leitungen kurz bleiben. Die Lage ändert an den Wegen nichts. */
function legeKurz(tiles: Pick<Tile, 'id' | 'kind'>[]): Map<string, Zelle> {
  const lage = new Map<string, Zelle>()
  const kanten = kantenVon(tiles)
  const grad = new Map(tiles.map((t) => [t.id, 0]))
  for (const k of kanten) {
    grad.set(k.von, (grad.get(k.von) ?? 0) + k.gewicht)
    grad.set(k.nach, (grad.get(k.nach) ?? 0) + k.gewicht)
  }
  const offen = tiles.slice().sort((a, b) => (grad.get(b.id) ?? 0) - (grad.get(a.id) ?? 0) || a.id.localeCompare(b.id, 'de', { numeric: true }))
  const start = offen.find((t) => t.kind === 'kammer') ?? offen[0]
  lage.set(start.id, { q: 0, r: 0 })
  const belegt = new Map<string, string>([[schluessel(0, 0), start.id]])

  for (const tile of offen) {
    if (lage.has(tile.id)) continue
    const kandidaten = freieZellen(belegt)
    let best = kandidaten[0] ?? { q: lage.size, r: 0 }
    let wert = Infinity
    for (const z of kandidaten) {
      lage.set(tile.id, z)
      let score = 0
      for (const k of kanten) {
        if (k.von !== tile.id && k.nach !== tile.id) continue
        const other = lage.get(k.von === tile.id ? k.nach : k.von)
        if (!other) continue
        score += k.gewicht * hexAbstand(z, other)
      }
      score += 0.35 * (Math.abs(z.q) + Math.abs(z.r) + Math.abs(z.q + z.r))
      if (tile.kind === 'stab' && !tiles.some((k) => k.kind === 'kammer' && lage.get(k.id) && nachbarZelle(z, lage.get(k.id)!))) score += 40
      lage.delete(tile.id)
      if (score < wert) {
        wert = score
        best = z
      }
    }
    lage.set(tile.id, best)
    belegt.set(schluessel(best.q, best.r), tile.id)
  }

  const setze = (id: string, z: Zelle) => {
    lage.set(id, z)
    belegt.set(schluessel(z.q, z.r), id)
  }

  for (let runde = 0; runde < 24; runde++) {
    let besser = false
    const vorher = leitungsKosten(lage, kanten)
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i]
        const b = tiles[j]
        const az = lage.get(a.id)!
        const bz = lage.get(b.id)!
        setze(a.id, bz)
        setze(b.id, az)
        if (stabAnKammer(tiles, lage) && leitungsKosten(lage, kanten) < vorher - 0.01) {
          besser = true
          break
        }
        setze(a.id, az)
        setze(b.id, bz)
      }
      if (besser) break
    }
    if (besser) continue
    for (const tile of tiles) {
      const z = lage.get(tile.id)!
      belegt.delete(schluessel(z.q, z.r))
      lage.delete(tile.id)
      const kandidaten = freieZellen(belegt)
      let ziel: Zelle | null = null
      let best = vorher
      for (const frei of kandidaten) {
        lage.set(tile.id, frei)
        if (!verbunden(lage) || !stabAnKammer(tiles, lage)) {
          lage.delete(tile.id)
          continue
        }
        const jetzt = leitungsKosten(lage, kanten)
        lage.delete(tile.id)
        if (jetzt < best - 0.01) {
          best = jetzt
          ziel = frei
        }
      }
      if (ziel) {
        setze(tile.id, ziel)
        besser = true
        break
      }
      setze(tile.id, z)
    }
    if (!besser) break
  }
  return lage
}

/** Legt zusammengehörige Felder aneinander. Der Kontrollstab kommt direkt neben eine Kammer. */
export function legeFelder(tiles: Pick<Tile, 'id' | 'kind'>[]): Map<string, Zelle> {
  const lage = new Map<string, Zelle>()
  if (tiles.length === 0) return lage
  if (tiles.length === 8 && tiles.every((t) => LEHRE_LAGE[t.id])) {
    for (const t of tiles) lage.set(t.id, { ...LEHRE_LAGE[t.id] })
    return lage
  }
  return legeKurz(tiles)
}

function pixel(z: Zelle, w: number): { x: number; y: number } {
  const radius = w / W3
  return { x: w * (z.q + z.r / 2), y: radius * 1.5 * z.r }
}

function drehe(z: Zelle, d: number): Zelle {
  let q = z.q
  let r = z.r
  for (let i = 0; i < d; i++) {
    const nq = -r
    r = q + r
    q = nq
  }
  return { q, r }
}

function spanne(zellen: Zelle[]): { spanX: number; spanY: number } {
  const roh = zellen.map((z) => pixel(z, 1))
  return {
    spanX: Math.max(...roh.map((p) => p.x)) - Math.min(...roh.map((p) => p.x)) + 1.08,
    spanY: Math.max(...roh.map((p) => p.y)) - Math.min(...roh.map((p) => p.y)) + (1 / W3) * 2.15,
  }
}

function nachbarZelle(a: Zelle, b: Zelle): boolean {
  return RICHTUNG.some(([dq, dr]) => a.q + dq === b.q && a.r + dr === b.r)
}

function stabNebenKammer(tiles: Pick<Tile, 'kind'>[], zellen: Zelle[]): boolean {
  return tiles.every((t, i) => t.kind !== 'stab' || tiles.some((k, j) => k.kind === 'kammer' && nachbarZelle(zellen[i], zellen[j])))
}

function guete(zellen: Zelle[], breite: number, hoehe: number, maxW: number): { w: number; fill: number } {
  const { spanX, spanY } = spanne(zellen)
  const w = Math.min(maxW, (breite * 0.98) / spanX, (hoehe * 0.98) / spanY)
  return { w, fill: (spanX * w) / breite }
}

/** Schiebt Felder auf freie Nachbarplätze, solange die Felder größer werden oder bei gleicher Größe die Breite besser füllen. */
function weite(tiles: Pick<Tile, 'id' | 'kind'>[], start: Zelle[], breite: number, hoehe: number, maxW: number): Zelle[] {
  let zellen = start.map((z) => ({ ...z }))
  let jetzt = guete(zellen, breite, hoehe, maxW)
  for (let schritt = 0; schritt < 40; schritt++) {
    let best: Zelle[] | null = null
    let bestG = jetzt
    for (let i = 0; i < zellen.length; i++) {
      const belegt = new Set(zellen.map((z) => schluessel(z.q, z.r)))
      const ziele = new Map<string, Zelle>()
      for (const z of zellen) {
        for (const nb of nachbarnVon(z)) {
          const key = schluessel(nb.q, nb.r)
          if (!belegt.has(key)) ziele.set(key, nb)
        }
      }
      for (const ziel of ziele.values()) {
        const probe = zellen.map((z, j) => (j === i ? ziel : z))
        if (!verbunden(new Map(tiles.map((t, j) => [t.id, probe[j]]))) || !stabNebenKammer(tiles, probe)) continue
        const lage = new Map(tiles.map((t, j) => [t.id, probe[j]]))
        const vorherLage = new Map(tiles.map((t, j) => [t.id, zellen[j]]))
        if (kettenTreffer(tiles, lage) < kettenTreffer(tiles, vorherLage)) continue
        if (KETTE.some(([a, b]) => {
          const links = tiles.filter((t) => t.kind === a)
          const rechts = tiles.filter((t) => t.kind === b)
          const warNah = links.some((l) => rechts.some((r) => nachbarZelle(vorherLage.get(l.id)!, vorherLage.get(r.id)!)))
          const bleibtNah = links.some((l) => rechts.some((r) => nachbarZelle(lage.get(l.id)!, lage.get(r.id)!)))
          return warNah && !bleibtNah
        })) continue
        const kanten = kantenVon(tiles)
        const alt = leitungsKosten(vorherLage, kanten)
        const neu = leitungsKosten(lage, kanten)
        if (neu > alt + 0.01) continue
        const g = guete(probe, breite, hoehe, maxW)
        if (g.w > bestG.w + 0.3 || (Math.abs(g.w - bestG.w) <= 0.3 && g.fill > bestG.fill + 0.005)) {
          bestG = g
          best = probe
        }
      }
    }
    if (!best) break
    zellen = best
    jetzt = bestG
  }
  return zellen
}

/** Sucht die größte Feldgröße, bei der die gelegte Anlage in die Fläche passt. Auf breiten Flächen gewinnt bei gleicher Größe die Lage, die die Breite füllt. */
export function besteLage(felder: Pick<Tile, 'id' | 'kind'>[] | number, breite: number, hoehe: number, maxW = 320): Lage {
  const tiles = typeof felder === 'number' ? Array.from({ length: felder }, (_, i) => ({ id: `f-${i}`, kind: 'kammer' as TileKind })) : felder
  if (tiles.length === 0 || breite <= 0 || hoehe <= 0) return { w: 0, punkte: [], breite, hoehe }
  const quer = breite > hoehe * 1.05
  const packs = quer ? [legeFelder(tiles), legeFelder(tiles)] : [legeFelder(tiles)]
  const drehungen = quer ? 6 : 1
  let beste: Zelle[] | null = null
  let bestW = -1
  let bestFill = -1
  let bestKosten = Infinity
  const kanten = kantenVon(tiles)
  for (const zellen of packs) {
    for (let d = 0; d < drehungen; d++) {
      const gedreht = weite(tiles, tiles.map((t) => drehe(zellen.get(t.id) ?? { q: 0, r: 0 }, d)), breite, hoehe, maxW)
      const { spanX, spanY } = spanne(gedreht)
      const wD = Math.min(maxW, (breite * 0.98) / spanX, (hoehe * 0.98) / spanY)
      const fill = (spanX * wD) / breite
      const kosten = leitungsKosten(new Map(tiles.map((t, i) => [t.id, gedreht[i]])), kanten)
      if (kosten < bestKosten - 0.01 || (Math.abs(kosten - bestKosten) <= 0.01 && (wD > bestW + 0.4 || (Math.abs(wD - bestW) <= 0.4 && fill > bestFill)))) {
        bestKosten = kosten
        bestW = wD
        bestFill = fill
        beste = gedreht
      }
    }
  }
  const gewaehlt = beste ?? tiles.map(() => ({ q: 0, r: 0 }))
  const { spanX, spanY } = spanne(gewaehlt)
  const w = Math.min(maxW, (breite * 0.98) / spanX, (hoehe * 0.98) / spanY)
  const punkteRoh = gewaehlt.map((z) => pixel(z, w))
  const minX = Math.min(...punkteRoh.map((p) => p.x))
  const maxX = Math.max(...punkteRoh.map((p) => p.x))
  const minY = Math.min(...punkteRoh.map((p) => p.y))
  const maxY = Math.max(...punkteRoh.map((p) => p.y))
  const dx = (breite - (maxX - minX)) / 2 - minX
  const dy = (hoehe - (maxY - minY)) / 2 - minY
  return { w, punkte: punkteRoh.map((p) => ({ x: p.x + dx, y: p.y + dy })), breite, hoehe }
}
