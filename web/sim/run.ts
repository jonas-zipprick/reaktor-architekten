import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { fasseZusammen, quantil, schnitt, spielePartie, type PartieErgebnis } from '../src/game/report.ts'
import type { BotArt } from '../src/game/bots.ts'
import type { Balance, Szenario } from '../src/game/types.ts'
import { SZENARIO_NAME } from '../src/game/partie.ts'

/*
 * node sim/run.ts [Partien] [--b schluessel=wert,...] [--nur lehre|zweite|zufall] [--art vorsichtig,...] [--hotseat]
 */
const args = process.argv.slice(2)
const wert = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

interface Auftrag {
  seed: string
  szenario: Szenario
  arten: BotArt[]
}

function balancePatch(text: string | undefined): Partial<Balance> {
  const out: Record<string, number> = {}
  for (const teil of (text ?? '').split(',').filter(Boolean)) {
    const [k, v] = teil.split('=')
    out[k] = Number(v)
  }
  return out as Partial<Balance>
}

if (!isMainThread) {
  const { auftraege, patch } = workerData as { auftraege: Auftrag[]; patch: Partial<Balance> }
  for (const a of auftraege) {
    const p = spielePartie({ ...a, balance: patch })
    p.ende.log = p.ende.log.slice(-6)
    parentPort?.postMessage(p)
  }
} else {
  const partien = Number(args.find((a) => /^\d+$/.test(a)) ?? 60)
  const nur = wert('--nur')
  const arten = (wert('--art')?.split(',') ?? ['vorsichtig', 'gierig', 'wechselnd', 'planlos']) as BotArt[]
  const patch = balancePatch(wert('--b'))
  const auftraege: Auftrag[] = []
  for (const szenario of ['lehre', 'zweite', 'zufall'] as const) {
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
        const worker = new Worker(new URL(import.meta.url), { workerData: { auftraege: teil, patch } })
        worker.on('message', (p: PartieErgebnis) => ergebnisse.push({ ...p, szenario: p.ende.szenario }))
        worker.on('error', fehler)
        worker.on('exit', () => fertig())
      })
    }),
  )
  const zeile = (name: string, ps: PartieErgebnis[]) => {
    const z = fasseZusammen(ps)
    console.log(
      `${name.padEnd(22)} n=${z.partien} Runden ${z.runden10}/${z.rundenMedian}/${z.runden90} max ${z.rundenMax} lebt ${(z.ueberleben * 100).toFixed(0)}% nie am Netz ${(z.nichtAngefahren * 100).toFixed(0)}% an R${z.anfahrMedian} Rubel ~${z.rubelMedian} (${z.rubelSchnitt.toFixed(0)}) Wassili ${(z.wassili * 100).toFixed(0)}% Schicht ${z.schichtlaenge.toFixed(1)} Blackout ${z.blackout.toFixed(1)} Übersp. ${z.ueberspannung.toFixed(1)} Strom ${z.strom.toFixed(0)} Spaltpr. ${z.spaltprodukte.toFixed(1)} verseucht ${z.verseucht.toFixed(1)} Natur warf in ${(z.naturGeworfen * 100).toFixed(0)}% (${z.naturWuerfe.toFixed(1)}×) Fluss grün max ~${z.flussMax}`,
    )
    console.log(`${''.padEnd(22)} ${Object.entries(z.ursachen).map(([k, v]) => `${k}: ${v}`).join(' · ')}`)
  }
  if (args.includes('--hotseat')) {
    for (const sz of ['lehre', 'zweite', 'zufall'] as const) {
      const ps = ergebnisse.filter((e) => e.szenario === sz)
      if (ps.length === 0) continue
      zeile(`${SZENARIO_NAME[sz]} Hotseat`, ps)
      for (const art of ['vorsichtig', 'gierig', 'wechselnd'] as const) {
        const r = ps.map((p) => p.rubel[p.arten.indexOf(art)])
        const siege = ps.filter((p) => p.rubel[p.arten.indexOf(art)] === Math.max(...p.rubel)).length
        const taeter = ps.filter((p) => (p.ende.ende?.art === 'schmelze' || p.ende.ende?.art === 'verseucht') && p.arten[p.taeter] === art).length
        console.log(`   ${art.padEnd(12)} Rubel ${schnitt(r).toFixed(0)} (Median ${quantil(r, 0.5)}) Siege ${((siege / ps.length) * 100).toFixed(0)}% Schmelzen ${((taeter / ps.length) * 100).toFixed(0)}%`)
      }
    }
  } else {
    for (const sz of ['lehre', 'zweite', 'zufall'] as const) {
      for (const art of arten) {
        const ps = ergebnisse.filter((e) => e.szenario === sz && e.arten[0] === art)
        if (ps.length) zeile(`${SZENARIO_NAME[sz]} ${art}`, ps)
      }
      const ps = ergebnisse.filter((e) => e.szenario === sz)
      if (ps.length > 1) zeile(`${SZENARIO_NAME[sz]} alle`, ps)
    }
  }
  console.log(`${auftraege.length} Partien in ${((Date.now() - start) / 1000).toFixed(0)} s`)
}
