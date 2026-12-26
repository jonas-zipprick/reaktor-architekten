export interface Lage {
  /** Breite eines Sechsecks in Pixeln, von Flanke zu Flanke. */
  w: number
  /** Mittelpunkte in der Reihenfolge der Felder. */
  punkte: { x: number; y: number }[]
  breite: number
  hoehe: number
}

const W3 = Math.sqrt(3)

interface Reihen {
  laengen: number[]
  /** Jede zweite Reihe um ein halbes Feld versetzt statt zentriert. */
  versetzt: boolean
}

function zentrierte(n: number): Reihen[] {
  const out: Reihen[] = []
  const suche = (rest: number, bisher: number[]) => {
    if (rest === 0) {
      out.push({ laengen: bisher, versetzt: false })
      return
    }
    if (bisher.length >= 8) return
    const letzte = bisher[bisher.length - 1]
    const kandidaten = letzte === undefined ? [1, 2, 3, 4, 5, 6, 7, 8] : [letzte - 1, letzte + 1]
    for (const k of kandidaten) if (k >= 1 && k <= 8 && k <= rest) suche(rest - k, [...bisher, k])
  }
  suche(n, [])
  return out
}

function versetzte(n: number): Reihen[] {
  const out: Reihen[] = []
  for (let k = 2; k <= 8; k++) {
    const zeilen = Math.ceil(n / k)
    const luecken = zeilen * k - n
    const laengen = Array.from({ length: zeilen }, () => k)
    // Lücken auf die erste und die letzte Reihe verteilen, damit nichts einseitig hängt.
    laengen[zeilen - 1] -= zeilen > 1 ? Math.ceil(luecken / 2) : luecken
    if (zeilen > 1) laengen[0] -= Math.floor(luecken / 2)
    out.push({ laengen, versetzt: true })
  }
  return out
}

const merker = new Map<number, Reihen[]>()

/** Sucht die Anordnung, bei der die Felder am größten werden. Bei fast gleicher Größe gewinnt die ruhigere Form. */
export function besteLage(n: number, breite: number, hoehe: number, maxW = 236): Lage {
  let kandidaten = merker.get(n)
  if (!kandidaten) {
    kandidaten = [...zentrierte(n), ...versetzte(n)]
    merker.set(n, kandidaten)
  }
  let best: { r: Reihen; w: number; wert: number } | null = null
  for (const r of kandidaten) {
    const laengste = Math.max(...r.laengen)
    const kuerzeste = Math.min(...r.laengen)
    const einheiten = laengste + (r.versetzt && r.laengen.length > 1 ? 0.5 : 0)
    const zeilen = r.laengen.length
    const w = Math.min(maxW, breite / einheiten, (hoehe / (1.5 * zeilen + 0.5)) * W3)
    const wert = w * (1 - 0.02 * Math.max(0, laengste - kuerzeste - 1) - (r.versetzt ? 0.03 : 0))
    if (!best || wert > best.wert) best = { r, w, wert }
  }
  if (!best) return { w: 0, punkte: [], breite, hoehe }
  const { r, w } = best
  const radius = w / W3
  const gesamt = (1.5 * r.laengen.length + 0.5) * radius
  const oben = (hoehe - gesamt) / 2 + radius
  const laengste = Math.max(...r.laengen)
  const punkte: { x: number; y: number }[] = []
  r.laengen.forEach((k, zeile) => {
    const halb = r.laengen.length > 1 ? 0.5 : 0
    const versatz = (zeile % 2) * 0.5
    const einzug = Math.max(0, Math.min(laengste - k, Math.round((laengste + halb - k) / 2 - versatz)))
    const start = r.versetzt
      ? (breite - (laengste + halb) * w) / 2 + (0.5 + versatz + einzug) * w
      : breite / 2 - ((k - 1) * w) / 2
    for (let i = 0; i < k; i++) punkte.push({ x: start + i * w, y: oben + zeile * 1.5 * radius })
  })
  return { w, punkte, breite, hoehe }
}
