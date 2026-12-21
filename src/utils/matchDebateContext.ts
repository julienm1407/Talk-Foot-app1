import type { ClubScheduleListItem } from '../api/sportMonks'
import { extractCoachesFromSmFixture } from '../api/sportMonks/extractCoachesFromSmFixture'
import { extractSidelinedPlayersFromSmFixture, type SidelinedPlayer } from '../api/sportMonks/extractSidelinedFromSm'
import type { SmFixture } from '../api/sportMonks/types'
import type { LeagueStandingRow } from '../data/leagueStandings'
import type { Match } from '../types/match'
import type { FormResult } from '../types/standings'
import type { HeadToHeadRow } from '../hooks/useMatchHeadToHead'

export type MatchDebateAbsence = {
  name: string
  shortName: string
  reason: string
  kind: SidelinedPlayer['kind']
}

export type MatchDebateRecent = {
  opponent: string
  scoreLine: string
  result: 'V' | 'N' | 'D'
}

export type MatchDebateStanding = {
  rank: number
  points: number
  played: number
}

export type MatchDebateContext = {
  absencesHome: MatchDebateAbsence[]
  absencesAway: MatchDebateAbsence[]
  coachHome?: string
  coachAway?: string
  recentHome: MatchDebateRecent[]
  recentAway: MatchDebateRecent[]
  formHome: FormResult[]
  formAway: FormResult[]
  standingHome?: MatchDebateStanding
  standingAway?: MatchDebateStanding
  lastH2h?: { homeName: string; awayName: string; scoreLine: string }
}

const contextCache = new Map<string, MatchDebateContext>()

export function rememberMatchDebateContext(matchId: string, context: MatchDebateContext): void {
  contextCache.set(matchId, context)
}

export function readCachedMatchDebateContext(matchId: string): MatchDebateContext | null {
  return contextCache.get(matchId) ?? null
}

function toAbsence(row: SidelinedPlayer): MatchDebateAbsence {
  return {
    name: row.name,
    shortName: row.shortName || row.name,
    reason: row.reason,
    kind: row.kind,
  }
}

function toRecent(row: ClubScheduleListItem): MatchDebateRecent | null {
  if (!row.scoreLine || !row.result) return null
  return { opponent: row.opponent, scoreLine: row.scoreLine, result: row.result }
}

function standingFor(rows: LeagueStandingRow[], team: Match['home']): MatchDebateStanding | undefined {
  const smId = team.sportMonksTeamId
  const row =
    rows.find((r) => r.teamId === team.id) ??
    (smId != null ? rows.find((r) => r.sportMonksParticipantId === smId || r.teamId === `sm-${smId}`) : undefined)
  if (!row || row.played <= 0) return undefined
  return { rank: row.rank, points: row.points, played: row.played }
}

function formFromRecent(rows: MatchDebateRecent[]): FormResult[] {
  return rows
    .slice(0, 5)
    .map((r) => (r.result === 'V' ? 'W' : r.result === 'D' ? 'D' : 'L'))
    .reverse()
}

export function buildMatchDebateContext(opts: {
  match: Match
  fixture?: SmFixture | null
  recentHome?: ClubScheduleListItem[]
  recentAway?: ClubScheduleListItem[]
  standings?: LeagueStandingRow[]
  h2h?: HeadToHeadRow[]
  formHome?: FormResult[] | null
  formAway?: FormResult[] | null
}): MatchDebateContext {
  const absences = extractSidelinedPlayersFromSmFixture(opts.fixture)
  const coaches = extractCoachesFromSmFixture(opts.fixture)
  const recentHome = (opts.recentHome ?? []).map(toRecent).filter((x): x is MatchDebateRecent => Boolean(x))
  const recentAway = (opts.recentAway ?? []).map(toRecent).filter((x): x is MatchDebateRecent => Boolean(x))
  const last = opts.h2h?.[0]
  return {
    absencesHome: absences.home.map(toAbsence),
    absencesAway: absences.away.map(toAbsence),
    coachHome: coaches.home?.name,
    coachAway: coaches.away?.name,
    recentHome,
    recentAway,
    formHome: opts.formHome?.length ? opts.formHome : formFromRecent(recentHome),
    formAway: opts.formAway?.length ? opts.formAway : formFromRecent(recentAway),
    standingHome: opts.standings ? standingFor(opts.standings, opts.match.home) : undefined,
    standingAway: opts.standings ? standingFor(opts.standings, opts.match.away) : undefined,
    lastH2h: last
      ? { homeName: last.homeName, awayName: last.awayName, scoreLine: last.scoreLine }
      : undefined,
  }
}
