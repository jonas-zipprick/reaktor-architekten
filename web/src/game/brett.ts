import type { Balken, Brett } from './types.ts'

export const plaetzeZahl = (b: { breite: number; hoehe: number }): number => b.breite * b.hoehe

export const kante = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`)

export function nachbarn(b: { breite: number; hoehe: number }, p: number): number[] {
  const r = Math.floor(p / b.breite)
  const c = p % b.breite
  const out: number[] = []
  if (r > 0) out.push(p - b.breite)
  if (c + 1 < b.breite) out.push(p + 1)
  if (r + 1 < b.hoehe) out.push(p + b.breite)
  if (c > 0) out.push(p - 1)
  return out
}

export const balkenZwischen = (b: Brett, p: number, q: number): Balken | undefined => b.balken[kante(p, q)]

export const offeneNachbarn = (b: Brett, p: number): number[] => nachbarn(b, p).filter((q) => balkenZwischen(b, p, q) !== 'dicht')

export const wasserNachbarn = (b: Brett, p: number): number[] => offeneNachbarn(b, p)

/** Ohne Wände ist das ganze Brett eine Zone. */
export function zonen(b: Brett): number[] {
  return Array.from({ length: plaetzeZahl(b) }, () => 0)
}

export function baueBrett(breite: number, hoehe: number, opt: { kern?: number[]; turbinen?: number[]; endlager?: number[]; lagerhof?: number[] } = {}): Brett {
  const n = breite * hoehe
  const mark = (xs: number[] | undefined) => Array.from({ length: n }, (_, p) => Boolean(xs?.includes(p)))
  return {
    breite,
    hoehe,
    kern: mark(opt.kern),
    ufer: Array.from({ length: n }, (_, p) => Math.floor(p / breite) === hoehe - 1),
    balken: {},
    loecher: [],
    endlager: mark(opt.endlager),
    lagerhof: mark(opt.lagerhof),
    turbinen: [...(opt.turbinen ?? [])],
  }
}
