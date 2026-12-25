import { CARD_INFO, KIND_LABEL } from './config'
import { scenarioById } from './setup'
import type { GameState } from './types'

export function playtestReport(state: GameState): string {
  const scenario = scenarioById(state.scenarioId)
  const minutes = Math.max(1, Math.round((Date.now() - state.stats.startedAt) / 60000))
  const lines: string[] = []
  lines.push('Playtest-Bericht – Reaktor-Architekten')
  lines.push(`Szenario: ${scenario.name}`)
  lines.push(`Seed: ${state.seed}`)
  lines.push(`Betriebsrunden: ${state.stats.rounds}`)
  lines.push(`Schichten: ${state.stats.shifts}`)
  lines.push(`Dauer: etwa ${minutes} Minuten`)
  lines.push(`Störfälle: ${state.stats.incidents}`)
  lines.push(`Reparaturen: ${state.stats.repairs}`)
  lines.push(`Entstandene Verschleißchips: ${state.stats.wearCreated}`)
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
    lines.push(`- ${key}: ${value ? 'an' : 'aus'}`)
  }
  lines.push('')
  lines.push('Letzte Protokollzeilen')
  for (const entry of state.log.slice(-12)) lines.push(`- ${entry.text}`)
  return lines.join('\n')
}
