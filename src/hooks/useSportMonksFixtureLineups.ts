import { useEffect, useState } from 'react'
import {
  extractMatchLineupBundleFromFixture,
  extractSmRecentFormFromFixture,
  fetchSportMonksFixtureLineups,
  type SmFixture,
  type SmMatchLineupBundle,
  type SmStartingXIs,
} from '../api/sportMonks'
import type { FormResult } from '../types/standings'
import { getSportMonksToken } from '../utils/apiTokens'
import { useTalkFootLiveBundle } from './useTalkFootLiveBundle'

function starterCount(fixture: SmFixture | null): number {
  const bundle = extractMatchLineupBundleFromFixture(fixture)
  return (bundle?.starters?.home?.length ?? 0) + (bundle?.starters?.away?.length ?? 0)
}

function fixtureHasCompleteLineup(fixture: SmFixture | null): boolean {
  const bundle = extractMatchLineupBundleFromFixture(fixture)
  return (bundle?.starters?.home?.length ?? 0) >= 11 && (bundle?.starters?.away?.length ?? 0) >= 11
}

function fixtureHasLineupData(fixture: SmFixture | null): boolean {
  const bundle = extractMatchLineupBundleFromFixture(fixture)
  if (!bundle) return false
  return Boolean(
    (bundle.starters?.home?.length ?? 0) > 0 ||
      (bundle.starters?.away?.length ?? 0) > 0 ||
      (bundle.bench?.home?.length ?? 0) > 0 ||
      (bundle.bench?.away?.length ?? 0) > 0 ||
      bundle.formations.home ||
      bundle.formations.away,
  )
}

export function useSportMonksFixtureLineups(
  sportMonksFixtureId: number | undefined,
  matchStatus: 'upcoming' | 'live' | 'finished' = 'upcoming',
) {
  const { liveBundleFixture, liveBundleSettled } = useTalkFootLiveBundle(
    sportMonksFixtureId,
    matchStatus,
  )
  const [bundle, setBundle] = useState<SmMatchLineupBundle | null>(null)
  const [lineupFixture, setLineupFixture] = useState<SmFixture | null>(null)
  const [recentForm, setRecentForm] = useState<{ home: FormResult[]; away: FormResult[] } | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!liveBundleFixture || !fixtureHasLineupData(liveBundleFixture)) return
    setLineupFixture((prev) => (starterCount(prev) > starterCount(liveBundleFixture) ? prev : liveBundleFixture))
    setBundle((prev) => {
      const next = extractMatchLineupBundleFromFixture(liveBundleFixture)
      const prevN = (prev?.starters?.home?.length ?? 0) + (prev?.starters?.away?.length ?? 0)
      const nextN = (next?.starters?.home?.length ?? 0) + (next?.starters?.away?.length ?? 0)
      return prevN > nextN ? prev : next
    })
    setRecentForm(extractSmRecentFormFromFixture(liveBundleFixture))
    if (fixtureHasCompleteLineup(liveBundleFixture)) setLoading(false)
  }, [liveBundleFixture])

  useEffect(() => {
    if (!sportMonksFixtureId) {
      setBundle(null)
      setLineupFixture(null)
      setRecentForm(null)
      setLoading(false)
      return
    }
    const token = getSportMonksToken()
    if (!token) {
      setBundle(null)
      setLineupFixture(null)
      setRecentForm(null)
      setLoading(false)
      return
    }

    if (liveBundleFixture && fixtureHasCompleteLineup(liveBundleFixture)) return

    if (!liveBundleSettled) {
      setLoading(true)
      return
    }

    let cancelled = false
    setLoading(true)
    fetchSportMonksFixtureLineups(token, sportMonksFixtureId)
      .then((fx) => {
        if (cancelled) return
        setLineupFixture((prev) => (starterCount(fx) >= starterCount(prev) ? fx : prev))
        setBundle((prev) => {
          const next = extractMatchLineupBundleFromFixture(fx)
          const prevN = (prev?.starters?.home?.length ?? 0) + (prev?.starters?.away?.length ?? 0)
          const nextN = (next?.starters?.home?.length ?? 0) + (next?.starters?.away?.length ?? 0)
          return nextN >= prevN ? next : prev
        })
        setRecentForm(extractSmRecentFormFromFixture(fx) ?? extractSmRecentFormFromFixture(liveBundleFixture))
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.warn('[Talk Foot] fetch lineups:', err)
        }
        if (!cancelled && !fixtureHasLineupData(liveBundleFixture)) {
          setBundle(null)
          setLineupFixture(null)
          setRecentForm(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sportMonksFixtureId, liveBundleFixture, liveBundleSettled])

  const starters: SmStartingXIs | null = bundle?.starters ?? null
  const bench: SmStartingXIs | null = bundle?.bench ?? null
  const formations = bundle?.formations ?? {}
  const lineupSource = bundle?.source ?? 'unknown'

  return {
    starters,
    bench,
    formations,
    lineupSource,
    recentForm,
    bundle,
    lineupFixture,
    lineupsLoading: loading,
  }
}
