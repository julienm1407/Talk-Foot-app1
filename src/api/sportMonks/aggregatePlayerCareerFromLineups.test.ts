import { describe, expect, it } from 'vitest'
import { aggregatePlayerCareerFromLineups } from './aggregatePlayerCareerFromLineups'
import { extractPlayerProfileFromSmPayload } from './extractPlayerProfileFromSm'

describe('aggregatePlayerCareerFromLineups', () => {
  it('additionne matchs/buts par club sans doubler un même fixture', () => {
    const payload = {
      data: {
        id: 1,
        lineups: [
          {
            id: 1,
            fixture_id: 100,
            team_id: 591,
            type_id: 11,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 90 },
              { type: { developer_name: 'GOALS' }, value: 1 },
              { type: { developer_name: 'ASSISTS' }, value: 1 },
            ],
          },
          {
            id: 2,
            fixture_id: 100,
            team_id: 591,
            type_id: 11,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 90 },
              { type: { developer_name: 'GOALS' }, value: 1 },
            ],
          },
          {
            id: 3,
            fixture_id: 101,
            team_id: 591,
            type_id: 12,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 20 },
              { type: { developer_name: 'GOALS' }, value: 1 },
            ],
          },
          {
            id: 4,
            fixture_id: 102,
            team_id: 591,
            type_id: 12,
            details: [{ type: { developer_name: 'MINUTES_PLAYED' }, value: 0 }],
          },
          {
            id: 5,
            fixture_id: 103,
            team_id: 591,
            type_id: 11,
            details: [{ type: { developer_name: 'GOALS' }, value: 2 }],
          },
        ],
      },
    }
    const byTeam = aggregatePlayerCareerFromLineups(payload)
    const psg = byTeam.get(591)
    // fixture 100 once + 101 sub ; 102 unused ; 103 starter sans minutes → ignoré
    expect(psg?.matches).toBe(2)
    expect(psg?.starts).toBe(1)
    expect(psg?.goals).toBe(2)
    expect(psg?.assists).toBe(1)
    expect(psg?.minutes).toBe(110)
    expect(psg?.incompleteLineups).toBe(2)
  })

  it('compte les remplaçants dès que minutes > 0', () => {
    const payload = {
      data: {
        lineups: [
          {
            fixture_id: 1,
            team_id: 591,
            type_id: 12,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 27 },
              { type: { developer_name: 'GOALS' }, value: 1 },
              { type: { developer_name: 'ASSISTS' }, value: 1 },
            ],
          },
        ],
      },
    }
    const psg = aggregatePlayerCareerFromLineups(payload).get(591)
    expect(psg?.matches).toBe(1)
    expect(psg?.starts).toBe(0)
    expect(psg?.goals).toBe(1)
    expect(psg?.assists).toBe(1)
  })

  it('préfère les lineups aux statistics saison incomplètes pour la carrière club', () => {
    const payload = {
      data: {
        id: 32403,
        display_name: 'Ousmane Dembélé',
        teams: [{ start: '2023-07-01', end: null, team: { id: 591, name: 'Paris Saint Germain' } }],
        statistics: [
          {
            season_id: 23643,
            season: { name: '2024/2025', league: { id: 301, name: 'Ligue 1' } },
            team: { id: 591, name: 'Paris Saint Germain' },
            details: [
              { type: { developer_name: 'APPEARANCES' }, value: 29 },
              { type: { developer_name: 'GOALS' }, value: 21 },
            ],
          },
        ],
        lineups: [
          ...Array.from({ length: 40 }, (_, i) => ({
            id: i + 1,
            fixture_id: 1000 + i,
            team_id: 591,
            type_id: 11,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 80 },
              { type: { developer_name: 'GOALS' }, value: i % 5 === 0 ? 1 : 0 },
            ],
          })),
        ],
      },
    }
    const p = extractPlayerProfileFromSmPayload(payload)
    const psg = p?.career.find((c) => /paris/i.test(c.team))
    expect(psg?.statsSource).toBe('lineups')
    expect(psg?.matches).toBe(40)
    expect(psg?.goals).toBe(8)
  })
})
