import { ambiancePercents } from './liveTribuneCamp'

export const TRIBUNE_AMBIANCE_WINDOW_MS = 120_000
export const TRIBUNE_AMBIANCE_USER_CAP = 5
export const TRIBUNE_AMBIANCE_MIN_ACTIVE = 3

export type TribuneAmbianceState = {
  liveHome: number
  liveAway: number
  liveHomeActive: number
  liveAwayActive: number
  matchHome: number
  matchAway: number
  matchHomeActive: number
  matchAwayActive: number
  liveButHome: number
  liveButAway: number
  displayHomePct: number | null
  displayAwayPct: number | null
  matchHomePct: number | null
  matchAwayPct: number | null
  crowdTooSmall: boolean
}

export const EMPTY_TRIBUNE_AMBIANCE: TribuneAmbianceState = {
  liveHome: 0,
  liveAway: 0,
  liveHomeActive: 0,
  liveAwayActive: 0,
  matchHome: 0,
  matchAway: 0,
  matchHomeActive: 0,
  matchAwayActive: 0,
  liveButHome: 0,
  liveButAway: 0,
  displayHomePct: null,
  displayAwayPct: null,
  matchHomePct: null,
  matchAwayPct: null,
  crowdTooSmall: true,
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function pctOrNull(v: unknown): number | null {
  if (v == null) return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

function percentsIfEnough(home: number, away: number, unique: number): { home: number; away: number } | null {
  if (unique < TRIBUNE_AMBIANCE_MIN_ACTIVE) return null
  if (home + away <= 0) return null
  return ambiancePercents(home, away)
}

/** Jauge affichée : live (si assez de monde) sinon dernière valeur, jamais 50-50 par défaut. */
export function displayAmbianceFromSnapshot(input: {
  liveHome: number
  liveAway: number
  liveHomeActive: number
  liveAwayActive: number
  matchHome: number
  matchAway: number
  matchHomeActive: number
  matchAwayActive: number
  liveButHome?: number
  liveButAway?: number
  lastLiveHomePct: number | null
  lastLiveAwayPct: number | null
  matchHomePct?: number | null
  matchAwayPct?: number | null
}): TribuneAmbianceState {
  const liveUnique = input.liveHomeActive + input.liveAwayActive
  const livePct = percentsIfEnough(input.liveHome, input.liveAway, liveUnique)
  const lastOk =
    input.lastLiveHomePct != null &&
    input.lastLiveAwayPct != null &&
    Number.isFinite(input.lastLiveHomePct) &&
    Number.isFinite(input.lastLiveAwayPct)
  const display = livePct ?? (lastOk ? { home: input.lastLiveHomePct!, away: input.lastLiveAwayPct! } : null)
  const matchUnique = input.matchHomeActive + input.matchAwayActive
  const matchPct =
    input.matchHomePct != null && input.matchAwayPct != null
      ? { home: input.matchHomePct, away: input.matchAwayPct }
      : percentsIfEnough(input.matchHome, input.matchAway, matchUnique)

  return {
    liveHome: input.liveHome,
    liveAway: input.liveAway,
    liveHomeActive: input.liveHomeActive,
    liveAwayActive: input.liveAwayActive,
    matchHome: input.matchHome,
    matchAway: input.matchAway,
    matchHomeActive: input.matchHomeActive,
    matchAwayActive: input.matchAwayActive,
    liveButHome: input.liveButHome ?? 0,
    liveButAway: input.liveButAway ?? 0,
    displayHomePct: display?.home ?? null,
    displayAwayPct: display?.away ?? null,
    matchHomePct: matchPct?.home ?? null,
    matchAwayPct: matchPct?.away ?? null,
    crowdTooSmall: display == null,
  }
}

export function snapshotFromRow(row: Record<string, unknown> | null | undefined): TribuneAmbianceState {
  if (!row) return EMPTY_TRIBUNE_AMBIANCE
  return displayAmbianceFromSnapshot({
    liveHome: num(row.live_home_score),
    liveAway: num(row.live_away_score),
    liveHomeActive: num(row.live_home_active),
    liveAwayActive: num(row.live_away_active),
    matchHome: num(row.match_home_score),
    matchAway: num(row.match_away_score),
    matchHomeActive: num(row.match_home_active),
    matchAwayActive: num(row.match_away_active),
    liveButHome: num(row.live_but_home),
    liveButAway: num(row.live_but_away),
    lastLiveHomePct: pctOrNull(row.last_live_home_pct),
    lastLiveAwayPct: pctOrNull(row.last_live_away_pct),
    matchHomePct: pctOrNull(row.match_home_pct),
    matchAwayPct: pctOrNull(row.match_away_pct),
  })
}

export type TribuneFxScoreEvent = {
  userId: string
  camp: 'home' | 'away'
  at: number
}

/** Plafond 5 effets / utilisateur / fenêtre — un camp par personne (celui le plus tapé). */
export function cappedCampScores(
  events: TribuneFxScoreEvent[],
  now: number,
  windowMs = TRIBUNE_AMBIANCE_WINDOW_MS,
  cap = TRIBUNE_AMBIANCE_USER_CAP,
): { home: number; away: number; homeActive: number; awayActive: number } {
  const byUser = new Map<string, { home: number; away: number }>()
  for (const e of events) {
    if (now - e.at >= windowMs) continue
    const cur = byUser.get(e.userId) ?? { home: 0, away: 0 }
    cur[e.camp] += 1
    byUser.set(e.userId, cur)
  }
  let home = 0
  let away = 0
  let homeActive = 0
  let awayActive = 0
  for (const cur of byUser.values()) {
    const camp: 'home' | 'away' = cur.home >= cur.away ? 'home' : 'away'
    const pts = Math.min(cap, cur[camp])
    if (camp === 'home') {
      home += pts
      homeActive += 1
    } else {
      away += pts
      awayActive += 1
    }
  }
  return { home, away, homeActive, awayActive }
}
