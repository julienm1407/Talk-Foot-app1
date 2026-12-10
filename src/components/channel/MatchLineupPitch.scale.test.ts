import { describe, expect, it } from 'vitest'
import { computePitchScale } from './MatchLineupPitch'

describe('computePitchScale', () => {
  it('scales card to ~13% of pitch width within 28–72px', () => {
    expect(computePitchScale(450, 4).card).toBeCloseTo(58.5, 0)
    expect(computePitchScale(450, 4).dense).toBe(false)
    expect(computePitchScale(700, 4).card).toBe(72)
    expect(computePitchScale(200, 4).card).toBeLessThanOrEqual(32)
  })

  it('enables dense mode under 300px (no photo target size)', () => {
    const s = computePitchScale(230, 4)
    expect(s.dense).toBe(true)
    expect(s.card).toBeLessThanOrEqual(32)
    expect(s.card).toBeGreaterThanOrEqual(14)
  })

  it('shrinks cards so a 5-back line never overlaps (incl. badge overhang)', () => {
    for (const w of [230, 350, 450, 700]) {
      const s = computePitchScale(w, 5)
      const gapMin = s.dense ? 4 : 8
      const overhang = s.dense ? 10 : 12
      const usable = w * 0.9
      const needed = (s.card + overhang) * 5 + gapMin * 4
      expect(needed).toBeLessThanOrEqual(usable + 0.5)
    }
  })

  it('shrinks below the 13% floor when a dense 5-back would collide', () => {
    const s = computePitchScale(160, 5)
    expect(s.dense).toBe(true)
    expect(s.card).toBeLessThan(28)
    const needed = (s.card + 10) * 5 + 4 * 4
    expect(needed).toBeLessThanOrEqual(160 * 0.9 + 0.5)
  })
})
