import { describe, expect, it } from 'vitest'
import {
  extractRatingBreakdownFromLineupDetails,
  formatRatingBreakdownDelta,
  SM_RATING_BREAKDOWN_TYPE_ID,
} from './extractRatingBreakdownFromSm'

describe('extractRatingBreakdownFromLineupDetails', () => {
  it('lit data.value type 172863 (Wirtz Liverpool–United)', () => {
    const rows = extractRatingBreakdownFromLineupDetails([
      {
        type_id: SM_RATING_BREAKDOWN_TYPE_ID,
        type: { id: SM_RATING_BREAKDOWN_TYPE_ID, developer_name: 'RATING_BREAKDOWN' },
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
    ])
    expect(rows[0]).toEqual({ id: 'passing', label: 'Passes', value: 1.14 })
    expect(rows.map((r) => r.id)).toEqual([
      'passing',
      'attacking',
      'duels',
      'defense',
      'discipline',
      'possession',
      'goalkeeper',
    ])
  })

  it('format français signé', () => {
    expect(formatRatingBreakdownDelta(1.14)).toBe('+1,14')
    expect(formatRatingBreakdownDelta(-0.05)).toBe('−0,05')
    expect(formatRatingBreakdownDelta(0)).toBe('0,00')
  })
})
