import { describe, expect, it } from 'vitest'
import {
  cappedCampScores,
  displayAmbianceFromSnapshot,
  snapshotFromRow,
  TRIBUNE_AMBIANCE_USER_CAP,
} from './tribuneAmbiance'

describe('cappedCampScores', () => {
  it('plafonne un seul utilisateur à 5 effets', () => {
    const now = 1_000_000
    const events = Array.from({ length: 40 }, (_, i) => ({
      userId: 'u1',
      camp: 'away' as const,
      at: now - i * 1000,
    }))
    const s = cappedCampScores(events, now)
    expect(s.away).toBe(TRIBUNE_AMBIANCE_USER_CAP)
    expect(s.home).toBe(0)
    expect(s.awayActive).toBe(1)
  })
})

describe('displayAmbianceFromSnapshot', () => {
  it('n affiche pas 50-50 s il n y a pas assez de monde', () => {
    const s = displayAmbianceFromSnapshot({
      liveHome: 5,
      liveAway: 0,
      liveHomeActive: 1,
      liveAwayActive: 0,
      matchHome: 5,
      matchAway: 0,
      matchHomeActive: 1,
      matchAwayActive: 0,
      lastLiveHomePct: null,
      lastLiveAwayPct: null,
    })
    expect(s.crowdTooSmall).toBe(true)
    expect(s.displayHomePct).toBeNull()
    expect(s.displayAwayPct).toBeNull()
  })

  it('garde la dernière jauge si plus d effets depuis 2 min', () => {
    const s = displayAmbianceFromSnapshot({
      liveHome: 0,
      liveAway: 0,
      liveHomeActive: 0,
      liveAwayActive: 0,
      matchHome: 20,
      matchAway: 10,
      matchHomeActive: 4,
      matchAwayActive: 3,
      lastLiveHomePct: 78,
      lastLiveAwayPct: 22,
    })
    expect(s.crowdTooSmall).toBe(false)
    expect(s.displayHomePct).toBe(78)
    expect(s.displayAwayPct).toBe(22)
    expect(s.matchHomePct).toBe(67)
    expect(s.matchAwayPct).toBe(33)
  })

  it('utilise le live dès que 3 supporters actifs', () => {
    const s = displayAmbianceFromSnapshot({
      liveHome: 5,
      liveAway: 10,
      liveHomeActive: 1,
      liveAwayActive: 2,
      matchHome: 5,
      matchAway: 10,
      matchHomeActive: 1,
      matchAwayActive: 2,
      lastLiveHomePct: 50,
      lastLiveAwayPct: 50,
    })
    expect(s.crowdTooSmall).toBe(false)
    expect(s.displayHomePct).toBe(33)
    expect(s.displayAwayPct).toBe(67)
  })
})

describe('snapshotFromRow', () => {
  it('hydrate sans défaut 50-50', () => {
    const s = snapshotFromRow({
      live_home_score: 0,
      live_away_score: 0,
      live_home_active: 0,
      live_away_active: 0,
      last_live_home_pct: 100,
      last_live_away_pct: 0,
      match_home_score: 12,
      match_away_score: 0,
      match_home_active: 4,
      match_away_active: 0,
      match_home_pct: 100,
      match_away_pct: 0,
    })
    expect(s.displayHomePct).toBe(100)
    expect(s.displayAwayPct).toBe(0)
    expect(s.crowdTooSmall).toBe(false)
  })
})
