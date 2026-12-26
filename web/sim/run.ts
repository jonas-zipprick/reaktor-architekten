import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { mergeBalance, mergeMechanics } from '../src/game/config.ts'
import { fasseZusammen, quantil, schnitt, spielePartie, type PartieErgebnis } from '../src/game/report.ts'
import type { BotArt } from '../src/game/bots.ts'
import type { TileKind } from '../src/game/types.ts'

/*
 * node sim/run.ts [Partien] [--b schluessel=wert,...] [--nur lehre|zufall] [--art vorsichtig,...] [--hotseat] [--felder a,b,c]
 */
const args = process.argv.slice(2)
const wert = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

interface Auftrag {
  seed: string
  szenario: 'lehre' | 'zufall'
  arten: BotArt[]
}

function balancePatch(text: string | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const teil of (text ?? '').split(',').filter(Boolean)) {
    const [k, v] = teil.split('=')
    if (k.includes('.')) {
      const [a, b] = k.split('.')
      out[a] = { ...(out[a] as object), [b]: Number(v) }
    } else if (v.includes('/')) out[k] = v.split('/').map(Number)
    else out[k] = v === 'true' ? true : v === 'false' ? false : Number(v)
  }
  return out
}

if (!isMainThread) {
  const { auftraege, patch, felder } = workerData as { auftraege: Auftrag[]; patch: Record<string, unknown>; felder?: TileKind[] }
  const balance = mergeBalance(patch)
  const mechanics = mergeMechanics(patch)
  for (const a of auftraege) {
    const p = spielePartie({ ...a, balance, mechanics, felder })
    p.ende.log = p.ende.log.slice(-6)
    parentPort?.postMessage(p)
  }
} else {
  const partien = Number(args.find((a) => /^\d+$/.test(a)) ?? 60)
  const nur = wert('--nur')
  const arten = (wert('--art')?.split(',') ?? ['vorsichtig', 'gierig', 'wechselnd', 'planlos', 'repariert']) as BotArt[]
  const patch = balancePatch(wert('--b'))
  const felder = wert('--felder')?.split(',') as TileKind[] | undefined
  const auftraege: Auftrag[] = []
  for (const szenario of ['lehre', 'zufall'] as const) {
    if (nur && nur !== szenario) continue
    for (let i = 0; i < partien; i++) {
      if (args.includes('--hotseat')) {
        const basis: BotArt[] = ['vorsichtig', 'gierig', 'wechselnd']
        auftraege.push({ seed: `h${i}`, szenario, arten: basis.map((_, k) => basis[(k + i) % 3]) })
      } else for (const art of arten) auftraege.push({ seed: `s${i}`, szenario, arten: [art] })
    }
  }
  const start = Date.now()
  const ergebnisse: (PartieErgebnis & { szenario: string })[] = []
  const kerne = Math.max(1, availableParallelism())
  await Promise.all(
    Array.from({ length: kerne }, (_, w) => {
      const teil = auftraege.filter((_, i) => i % kerne === w)
      return new Promise<void>((fertig, fehler) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { auftraege: teil, patch, felder } })
        worker.on('message', (p: PartieErgebnis) => ergebnisse.push({ ...p, szenario: p.ende.szenario }))
        worker.on('error', fehler)
        worker.on('exit', () => fertig())
      })
    }),
  )
  const zeile = (name: string, ps: PartieErgebnis[]) => {
    const z = fasseZusammen(ps)
    console.log(
      `${name.padEnd(22)} n=${z.partien} Runden ${z.runden10}/${z.rundenMedian}/${z.runden90} max ${z.rundenMax} lebt ${(z.ueberleben * 100).toFixed(0)}% nie am Netz ${(z.nichtAngefahren * 100).toFixed(0)}% an R${z.anfahrMedian} Rubel ~${z.rubelMedian} (${z.rubelSchnitt.toFixed(0)}) Wassili ${(z.wassili * 100).toFixed(0)}% Schicht ${z.schichtlaenge.toFixed(1)} Blackout ${z.blackout.toFixed(1)} Übersp. ${z.ueberspannung.toFixed(1)} Strom ${z.strom.toFixed(0)} Rep ${z.reparaturen.toFixed(0)}`,
    )
    console.log(`${''.padEnd(22)} ${Object.entries(z.ursachen).map(([k, v]) => `${k}: ${v}`).join(' · ')}`)
  }
  if (args.includes('--hotseat')) {
    for (const sz of ['lehre', 'zufall']) {
      const ps = ergebnisse.filter((e) => e.szenario === sz)
      if (ps.length === 0) continue
      zeile(`${sz} Hotseat`, ps)
      for (const art of ['vorsichtig', 'gierig', 'wechselnd'] as const) {
        const r = ps.map((p) => p.rubel[p.arten.indexOf(art)])
        const siege = ps.filter((p) => p.rubel[p.arten.indexOf(art)] === Math.max(...p.rubel)).length
        const taeter = ps.filter((p) => !p.abgebrochen && p.arten[p.taeter] === art).length
        console.log(`   ${art.padEnd(12)} Rubel ${schnitt(r).toFixed(0)} (Median ${quantil(r, 0.5)}) Siege ${((siege / ps.length) * 100).toFixed(0)}% Schmelzen ${((taeter / ps.length) * 100).toFixed(0)}%`)
      }
    }
  } else {
    for (const sz of ['lehre', 'zufall']) for (const art of arten) {
      const ps = ergebnisse.filter((e) => e.szenario === sz && e.arten[0] === art)
      if (ps.length) zeile(`${sz} ${art}`, ps)
    }
  }
  if (args.includes('--felder-wert')) {
    const ps = ergebnisse.filter((e) => e.szenario === 'zufall' && e.arten[0] !== 'planlos')
    const arten2 = new Set(ps.flatMap((p) => Object.keys(p.felder)))
    const alleR = schnitt(ps.map((p) => p.runden))
    const alleG = schnitt(ps.map((p) => p.rubel[0]))
    console.log(`Felder: Differenz zu Partien ohne dieses Feld (Schnitt ${alleR.toFixed(1)} Runden, ${alleG.toFixed(0)} Rubel)`)
    const reihen = [...arten2].map((k) => {
      const mit = ps.filter((p) => (p.felder[k as TileKind] ?? 0) > (k === 'kammer' ? 1 : 0))
      const ohne = ps.filter((p) => !((p.felder[k as TileKind] ?? 0) > (k === 'kammer' ? 1 : 0)))
      const nutzung = schnitt(mit.map((p) => (p.ende.stats.nutzung[k as TileKind] ?? 0) / Math.max(1, p.runden)))
      return { k, mit: mit.length, dr: schnitt(mit.map((p) => p.runden)) - schnitt(ohne.map((p) => p.runden)), dg: schnitt(mit.map((p) => p.rubel[0])) - schnitt(ohne.map((p) => p.rubel[0])), nutzung, ohne: ohne.length }
    })
    for (const r of reihen.filter((r) => r.ohne > 0).sort((a, b) => b.dr - a.dr)) {
      console.log(`   ${r.k.padEnd(12)} n=${String(r.mit).padEnd(4)} Runden ${r.dr >= 0 ? '+' : ''}${r.dr.toFixed(1)}  Rubel ${r.dg >= 0 ? '+' : ''}${r.dg.toFixed(0)}  Nutzung/Runde ${r.nutzung.toFixed(2)}`)
    }
    const karten = fasseZusammen(ps).karten
    console.log('Karten je Partie:', Object.entries(karten).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([k, v]) => `${k} ${((v ?? 0) / ps.length).toFixed(2)}`).join(', '))
  }
  console.log(`${auftraege.length} Partien in ${((Date.now() - start) / 1000).toFixed(0)} s`)
}
