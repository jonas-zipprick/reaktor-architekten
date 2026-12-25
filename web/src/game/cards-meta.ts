import { ALL_CARDS, CARD_INFO, CORE_KINDS } from './config'
import type { ComponentKind } from './types'

export { ALL_CARDS, CARD_INFO }

export function isCoreKind(kind: ComponentKind): boolean {
  return CORE_KINDS.includes(kind)
}
