import { describe, expect, it } from 'vitest'
import { darfWechseln, standAus, standText } from './aktualitaet.ts'

describe('Aktualität', () => {
  it('erkennt den Stand nur in der eigenen Seite', () => {
    expect(standAus('<head><meta name="reaktor-stand" content="2026-12-26T01:00:00.000Z abc1234"></head>')).toBe('2026-12-26T01:00:00.000Z abc1234')
    expect(standAus('<title>An app made with Grok Build</title><p><a href="/__cursor/sign-in?return_to=%2F">Open this app</a></p>')).toBeNull()
    expect(standAus('')).toBeNull()
  })

  it('unterbricht niemanden mitten im Spiel', () => {
    const x = { jetzt: 1_000_000, versteckt: false, sichtbarSeit: 500_000, letzteEingabe: 990_000 }
    expect(darfWechseln(x)).toBe(false)
    expect(darfWechseln({ ...x, versteckt: true })).toBe(true)
    expect(darfWechseln({ ...x, sichtbarSeit: 995_000 })).toBe(true)
    expect(darfWechseln({ ...x, letzteEingabe: 800_000 })).toBe(true)
  })

  it('zeigt den Commit nur, wenn er bekannt ist', () => {
    expect(standText('2026-12-26T01:00:00.000Z abc1234')).toMatch(/^Stand abc1234, gebaut \d/)
    expect(standText('2026-12-26T01:00:00.000Z')).toMatch(/^Gebaut \d/)
  })
})
