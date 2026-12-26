/** Wege durch die Fugen zwischen den Feldern, damit Leitungen nicht quer über Chips laufen. */

export interface Punkt {
  x: number
  y: number
}

/** Zwei Felder sind Nachbarn, wenn ihre Mitten etwa eine Feldbreite auseinanderliegen. */
export function nachbarn(punkte: Punkt[], w: number): number[][] {
  const limit = w * 1.06
  return punkte.map((a, i) => punkte.flatMap((b, j) => (i !== j && Math.hypot(a.x - b.x, a.y - b.y) <= limit ? [j] : [])))
}

/** Kürzester Weg von Feld zu Feld über die Nachbarschaft, beide Enden eingeschlossen. */
export function weg(graph: number[][], von: number, nach: number): number[] {
  if (von < 0 || nach < 0) return []
  if (von === nach) return [von]
  const vorher = new Int16Array(graph.length).fill(-1)
  vorher[von] = von
  const offen = [von]
  for (let i = 0; i < offen.length; i++) {
    for (const j of graph[offen[i]] ?? []) {
      if (vorher[j] >= 0) continue
      vorher[j] = offen[i]
      if (j === nach) {
        const kette = [nach]
        let k = nach
        while (k !== von) {
          k = vorher[k]
          kette.push(k)
        }
        return kette.reverse()
      }
      offen.push(j)
    }
  }
  return []
}

export interface Rohr {
  d: string
  /** Fuß der Pfeilspitze, auf dem Rand des Zielfelds. */
  pfeil: Punkt
  /** Spitze des Pfeils, noch außerhalb der Chips. */
  spitze: Punkt
  winkel: number
  punkte: Punkt[]
}

/**
 * Eine Leitung in den Fugen. Anfang und Ende bleiben auf dem Feldrand,
 * Zwischenfelder werden außen umgangen.
 */
export function leitung(punkte: Punkt[], kette: number[], w: number, _graph = nachbarn(punkte, w)): Rohr {
  const leer: Rohr = { d: '', pfeil: punkte[kette[0]] ?? { x: 0, y: 0 }, spitze: punkte[kette[0]] ?? { x: 0, y: 0 }, winkel: 0, punkte: [] }
  if (kette.length < 2) return leer
  const startFeld = punkte[kette[0]]
  const zielFeld = punkte[kette[kette.length - 1]]
  if (!startFeld || !zielFeld) return leer

  const teile: Punkt[] = [rand(startFeld, punkte[kette[1]], w)]
  for (let i = 1; i < kette.length - 1; i++) {
    const rein = mitte(punkte[kette[i - 1]], punkte[kette[i]])
    const raus = mitte(punkte[kette[i]], punkte[kette[i + 1]])
    teile.push(rein)
    for (const p of umEcken(punkte[kette[i]], rein, raus, startFeld, zielFeld, w)) teile.push(p)
    teile.push(raus)
  }
  const vorZiel = punkte[kette[kette.length - 2]]
  const basis = rand(zielFeld, vorZiel, w)
  const spitze = innen(zielFeld, vorZiel, w)
  teile.push(basis)
  const sauber = ohneDoppel(teile)
  const d = sauber.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  return {
    d,
    pfeil: basis,
    winkel: (Math.atan2(zielFeld.y - basis.y, zielFeld.x - basis.x) * 180) / Math.PI,
    punkte: sauber,
    spitze,
  }
}

/** Ecken eines spitzen Sechsecks, Kante 0 liegt zwischen Ecke 0 und 1. */
function ecken(mitteFeld: Punkt, w: number): Punkt[] {
  const r = w / Math.sqrt(3)
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k - Math.PI / 2
    return { x: mitteFeld.x + r * Math.cos(a), y: mitteFeld.y + r * Math.sin(a) }
  })
}

function kante(eckenFeld: Punkt[], fuge: Punkt): number {
  let best = 0
  let d = Infinity
  for (let i = 0; i < 6; i++) {
    const m = mitte(eckenFeld[i], eckenFeld[(i + 1) % 6])
    const n = Math.hypot(m.x - fuge.x, m.y - fuge.y)
    if (n < d) {
      d = n
      best = i
    }
  }
  return best
}

/** Läuft auf den Kanten um ein Feld, ohne die Sehne durch die Chips. */
function umEcken(feld: Punkt, rein: Punkt, raus: Punkt, quelle: Punkt, ziel: Punkt, w: number): Punkt[] {
  const ring = ecken(feld, w)
  const ein = kante(ring, rein)
  const aus = kante(ring, raus)
  if (ein === aus) return []
  const vor: Punkt[] = []
  for (let i = (ein + 1) % 6; i !== aus; i = (i + 1) % 6) vor.push(ring[i])
  vor.push(ring[aus])
  const zurueck: Punkt[] = []
  for (let i = ein; i !== (aus + 1) % 6; i = (i - 1 + 6) % 6) zurueck.push(ring[i])
  zurueck.push(ring[(aus + 1) % 6])
  const luft = (bogen: Punkt[]) => {
    const linie = [rein, ...bogen, raus]
    let nah = Infinity
    for (let i = 1; i < linie.length; i++) nah = Math.min(nah, abstandZurStrecke(feld, linie[i - 1], linie[i]))
    return nah
  }
  // Benachbarte Kanten treffen sich an einer Ecke und bleiben am Rand.
  if ((ein + 1) % 6 === aus || (aus + 1) % 6 === ein) return luft([]) >= w * 0.46 ? [] : (ein + 1) % 6 === aus ? [ring[aus]] : [ring[ein]]
  const abseits = (bogen: Punkt[]) => {
    const linie = [rein, ...bogen, raus]
    return linie.reduce((s, p) => s + abstandZurStrecke(p, quelle, ziel), 0) / linie.length
  }
  const wahl = abseits(vor) === abseits(zurueck) ? (vor.length <= zurueck.length ? vor : zurueck) : abseits(vor) < abseits(zurueck) ? vor : zurueck
  return luft(wahl) >= luft([]) ? wahl : luft(vor) >= luft(zurueck) ? vor : zurueck
}

function abstandZurStrecke(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len))
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
}

function mitte(a: Punkt, b: Punkt): Punkt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** Punkt auf dem Feldrand, kurz vor der Fuge zum Nachbarn. */
function rand(feld: Punkt, nachbar: Punkt, w: number): Punkt {
  return entlang(feld, nachbar, Math.hypot(nachbar.x - feld.x, nachbar.y - feld.y) * 0.5 - Math.max(3, w * 0.028))
}

/** Pfeilspitze auf dem Rand des Zielfelds, noch außerhalb der Chips. */
function innen(feld: Punkt, nachbar: Punkt, w: number): Punkt {
  return entlang(feld, nachbar, Math.hypot(nachbar.x - feld.x, nachbar.y - feld.y) * 0.5 - Math.max(7, w * 0.058))
}

function entlang(feld: Punkt, nachbar: Punkt, radius: number): Punkt {
  const dx = nachbar.x - feld.x
  const dy = nachbar.y - feld.y
  const len = Math.hypot(dx, dy) || 1
  return { x: feld.x + (dx / len) * radius, y: feld.y + (dy / len) * radius }
}

function ohneDoppel(punkte: Punkt[]): Punkt[] {
  const out: Punkt[] = []
  for (const p of punkte) {
    const last = out.at(-1)
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.4) out.push(p)
  }
  return out
}

/** Abstand eines Punktes zur Leitungsmitte, für die Prüfung in den Tests. */
export function luftZurLeitung(punkte: Punkt[], feld: Punkt): number {
  let nah = Infinity
  for (let i = 1; i < punkte.length; i++) nah = Math.min(nah, abstandZurStrecke(feld, punkte[i - 1], punkte[i]))
  return nah
}
