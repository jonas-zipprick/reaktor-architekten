import { CARD_INFO, KIND_LABEL } from './config'
import { scenarioById } from './setup'
import type { GameState } from './types'

export function playtestReport(state: GameState): string {
  const scenario = scenarioById(state.scenarioId)
  const minutes = Math.max(1, Math.round((Date.now() - state.stats.startedAt) / 60000))
  const mechanicNames: Record<string, string> = {
    aging: 'Alterung',
    contamination: 'Verunreinigungen',
    fuel: 'Brennstoffverbrauch',
    manualSync: 'Manuelle Netzsynchronisation',
    cards: 'Regierungskontakte',
    overspeed: 'Turbinenüberdrehzahl',
    localDamage: 'Lokale Maschinenschäden',
    randomPlant: 'Zufällige Kraftwerkskonfiguration',
    apLimit: 'Aktionspunktelimit',
    neighbors: 'Nachbarschaftsregeln',
    demand: 'Netzspannung und Energiebedarf',
    radiation: 'Radioaktive Kontamination',
  }
  const lines: string[] = []
  lines.push('Playtest-Bericht – Reaktor-Architekten')
  lines.push(`Szenario: ${scenario.name}`)
  lines.push(`Seed: ${state.seed}`)
  lines.push(`Betriebsrunden: ${state.stats.rounds}`)
  lines.push(`Schichten: ${state.stats.shifts}`)
  lines.push(`Dauer: etwa ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}`)
  lines.push(`Störfälle: ${state.stats.incidents}`)
  lines.push(`Reparaturen: ${state.stats.repairs}`)
  lines.push(`Entstandene Verschleißchips: ${state.stats.wearCreated}`)
  lines.push(`Gesamter Energiebedarf: ${state.stats.demandTotal}`)
  lines.push(`Netzeinspeisung: ${state.stats.feedTotal}`)
  const rounds = Math.max(1, state.stats.rounds)
  lines.push(`Durchschnittliche Netzabweichung: ${(state.stats.deviationSum / rounds).toFixed(1).replace('.', ',')}`)
  lines.push(`Stärkste Überversorgung: ${state.stats.maxOver}`)
  lines.push(`Stärkste Unterversorgung: ${state.stats.maxUnder}`)
  lines.push(`Netzzusammenbrüche: ${state.stats.collapses}`)
  for (const item of state.stats.collapseBlame) lines.push(`- ${item}`)
  lines.push(`Radioaktiv belastetes Wasser gesehen: ${state.stats.radioactiveWaterSeen}`)
  lines.push(`Kontaminierte Maschinen: ${state.stats.contaminatedMachines}`)
  lines.push(`Umweltstrafen: ${state.stats.envFines} (${state.stats.envFineTotal} Rubel)`)
  lines.push(`Dekontaminationen: ${state.stats.deconUses}`)
  lines.push(`Fluss radioaktiv: ${state.river.hot + state.river.hotDirty}`)
  for (const [shift, hot] of Object.entries(state.stats.envByShift)) lines.push(`- Schicht ${shift}: ${hot} belastete Flusssteine`)
  lines.push('')
  lines.push('Spieler')
  for (const player of state.players) {
    lines.push(
      `- ${player.name}: ${player.money} Rubel, Einkommen ${player.income}, Energie ${player.energyProduced}, Reparaturen ${player.repairs}`,
    )
  }
  lines.push('')
  lines.push('Komponentennutzung')
  const uses = Object.entries(state.stats.componentUses).sort((a, b) => b[1] - a[1])
  if (uses.length === 0) lines.push('- noch keine')
  for (const [kind, count] of uses) {
    lines.push(`- ${KIND_LABEL[kind as keyof typeof KIND_LABEL] ?? kind}: ${count}`)
  }
  lines.push('')
  lines.push('Regierungskontakte')
  const cards = Object.entries(state.stats.cardsUsed)
  if (cards.length === 0) lines.push('- keine')
  for (const [card, count] of cards) {
    const name = CARD_INFO[card as keyof typeof CARD_INFO]?.name ?? card
    lines.push(`- ${name}: ${count}`)
  }
  lines.push('')
  lines.push(`Ursache der Kernschmelze: ${state.stats.meltdownCause ?? 'keine'}`)
  if (state.stats.eventChain.length > 0) {
    lines.push('Ereigniskette:')
    for (const item of state.stats.eventChain) lines.push(`- ${item}`)
  }
  lines.push('')
  lines.push('Mechaniken')
  for (const [key, value] of Object.entries(state.mechanics)) {
    lines.push(`- ${mechanicNames[key] ?? key}: ${value ? 'an' : 'aus'}`)
  }
  lines.push('')
  lines.push('Letzte Protokollzeilen')
  for (const entry of state.log.slice(-12)) lines.push(`- ${entry.text}`)
  return lines.join('\n')
}
