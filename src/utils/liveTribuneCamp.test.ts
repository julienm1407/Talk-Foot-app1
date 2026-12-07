import { describe, expect, it } from 'vitest'
import { ambiancePercents, autoTribuneCamp, tifoRichnessTier } from './liveTribuneCamp'

describe('autoTribuneCamp', () => {
  it('prend le club favori unique', () => {
    expect(autoTribuneCamp('psg', 'avl', ['psg'])).toBe('home')
    expect(autoTribuneCamp('psg', 'avl', ['avl'])).toBe('away')
  })

  it('ne choisit pas si aucun favori ou les deux', () => {
    expect(autoTribuneCamp('psg', 'avl', [])).toBeNull()
    expect(autoTribuneCamp('psg', 'avl', ['psg', 'avl'])).toBeNull()
  })
})

describe('tifoRichnessTier', () => {
  it('suit les paliers 5 / 20 / 50 / 100 / 500', () => {
    expect(tifoRichnessTier(0)).toBe(0)
    expect(tifoRichnessTier(4)).toBe(0)
    expect(tifoRichnessTier(5)).toBe(1)
    expect(tifoRichnessTier(20)).toBe(2)
    expect(tifoRichnessTier(50)).toBe(3)
    expect(tifoRichnessTier(100)).toBe(4)
    expect(tifoRichnessTier(500)).toBe(5)
  })
})

describe('ambiancePercents', () => {
  it('répartit 72 / 28', () => {
    expect(ambiancePercents(72, 28)).toEqual({ home: 72, away: 28 })
  })
})
