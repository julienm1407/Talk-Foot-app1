import { describe, expect, it } from 'vitest'
import { extractPlayerMatchOverlaysFromSmFixture } from './extractPlayerMatchOverlaysFromSmFixture'
import type { SmFixture } from './types'

describe('extractPlayerMatchOverlaysFromSmFixture', () => {
  it('note + breakdown depuis data.value (Wirtz)', () => {
    const fx = {
      lineups: [
        {
          player_id: 37429246,
          player: { display_name: 'Florian Wirtz' },
          details: [
            {
              type_id: 118,
              type: { developer_name: 'RATING' },
              data: { value: 9.22 },
            },
            {
              type_id: 172863,
              type: { developer_name: 'RATING_BREAKDOWN' },
              data: {
                value: {
                  attacking: 1,
                  passing: 1.14,
                  defending: 0.08,
                  duels: 0.59,
                  possession: -0.04,
                  goalkeeping: 0,
                  discipline: -0.05,
                },
              },
            },
          ],
        },
      ],
    } as SmFixture
    const o = extractPlayerMatchOverlaysFromSmFixture(fx).byPlayerId.get(37429246)
    expect(o?.rating).toBe(9.22)
    expect(o?.ratingBreakdown?.[0]).toEqual({ id: 'passing', label: 'Passes', value: 1.14 })
  })
})
