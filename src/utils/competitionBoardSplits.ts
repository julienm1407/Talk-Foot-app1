import type { LeagueStandingRow } from '../data/leagueStandings'
import type { Match } from '../types/match'
import { hubTeamLabel } from './teamCardLabel'

export type FormDot = {
  result: 'V' | 'N' | 'D'
  label: string
}

export type FormBoardRow = LeagueStandingRow & {
  formDots: FormDot[]
  formPoints: number
}

function sideOf(m: Match, teamId: string, smId?: number): 'home' | 'away' | null {
  if (m.home.id === teamId || (smId != null && m.home.sportMonksTeamId === smId)) return 'home'
  if (m.away.id === teamId || (smId != null && m.away.sportMonksTeamId === smId)) return 'away'
  return null
}

function letter(home: number, away: number, side: 'home' | 'away'): 'V' | 'N' | 'D' {
  if (home === away) return 'N'
  const homeWin = home > away
  return side === 'home' ? (homeWin ? 'V' : 'D') : homeWin ? 'D' : 'V'
}

function finishedPool(matches: Match[], competitionId: string): Match[] {
  return matches
    .filter(
      (m) =>
        m.competition.id === competitionId &&
        m.status === 'finished' &&
        m.score != null,
    )
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
}

function stubRow(teamId: string, displayName: string): LeagueStandingRow {
  return {
    rank: 0,
    teamId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
    attackIndex: 50,
    defenseIndex: 50,
    momentumIndex: 50,
    displayName,
  }
}

function teamsFromMatches(matches: Match[]): LeagueStandingRow[] {
  const byId = new Map<string, LeagueStandingRow>()
  for (const m of matches) {
    if (!byId.has(m.home.id)) {
      byId.set(m.home.id, stubRow(m.home.id, hubTeamLabel(m.home)))
    }
    if (!byId.has(m.away.id)) {
      byId.set(m.away.id, stubRow(m.away.id, hubTeamLabel(m.away)))
    }
  }
  return [...byId.values()]
}

export function formBoardFromMatches(
  standings: LeagueStandingRow[],
  matches: Match[],
  competitionId: string,
): FormBoardRow[] {
  const finished = finishedPool(matches, competitionId)
  const base = standings.length ? standings : teamsFromMatches(finished)
  const rows: FormBoardRow[] = base.map((row) => {
    const games = finished.filter((m) => sideOf(m, row.teamId, row.sportMonksParticipantId))
    const last = games.slice(-5)
    const formDots: FormDot[] = last.map((m) => {
      const side = sideOf(m, row.teamId, row.sportMonksParticipantId)!
      const hs = m.score!.home
      const as = m.score!.away
      return {
        result: letter(hs, as, side),
        label: `${hubTeamLabel(m.home)} ${hs}-${as} ${hubTeamLabel(m.away)}`,
      }
    })
    if (formDots.length < 5 && row.form.length) {
      const smDots: FormDot[] = row.form.map((f) => ({
        result: (f === 'W' ? 'V' : f === 'L' ? 'D' : 'N') as FormDot['result'],
        label: '',
      }))
      const need = 5 - formDots.length
      const older = smDots.slice(0, Math.max(0, smDots.length - formDots.length)).slice(-need)
      formDots.unshift(...older)
    }
    const formPoints = formDots.reduce(
      (p, d) => p + (d.result === 'V' ? 3 : d.result === 'N' ? 1 : 0),
      0,
    )
    const gd = formDots.reduce((n, d) => {
      const m = d.label.match(/(\d+)-(\d+)/)
      if (!m) return n
      const a = Number(m[1])
      const b = Number(m[2])
      if (d.result === 'V') return n + Math.abs(a - b)
      if (d.result === 'D') return n - Math.abs(a - b)
      return n
    }, 0)
    return { ...row, formDots, formPoints, gf: gd, ga: 0 }
  })
  rows.sort(
    (a, b) =>
      b.formPoints - a.formPoints ||
      b.gf - a.gf ||
      (a.displayName ?? a.teamId).localeCompare(b.displayName ?? b.teamId, 'fr'),
  )
  return rows.map((r, i) => ({ ...r, rank: i + 1, points: r.formPoints }))
}

export function venueStandingsFromMatches(
  standings: LeagueStandingRow[],
  matches: Match[],
  competitionId: string,
  venue: 'home' | 'away',
): LeagueStandingRow[] {
  const finished = finishedPool(matches, competitionId)
  const base = standings.length ? standings : teamsFromMatches(finished)
  const rows = base.map((row) => {
    const games = finished.filter((m) => sideOf(m, row.teamId, row.sportMonksParticipantId) === venue)
    let won = 0
    let drawn = 0
    let lost = 0
    let gf = 0
    let ga = 0
    for (const m of games) {
      const hs = m.score!.home
      const as = m.score!.away
      if (venue === 'home') {
        gf += hs
        ga += as
        if (hs > as) won += 1
        else if (hs === as) drawn += 1
        else lost += 1
      } else {
        gf += as
        ga += hs
        if (as > hs) won += 1
        else if (as === hs) drawn += 1
        else lost += 1
      }
    }
    const fromMatches = {
      played: games.length,
      won,
      drawn,
      lost,
      gf,
      ga,
      points: won * 3 + drawn,
    }
    const sm = row.venueSplits?.[venue]
    const useSm = sm != null && sm.played > fromMatches.played
    const stats = useSm ? sm : fromMatches
    return {
      ...row,
      played: stats.played,
      won: stats.won,
      drawn: stats.drawn,
      lost: stats.lost,
      gf: stats.gf,
      ga: stats.ga,
      points: stats.points,
      form: [],
    }
  })
  rows.sort(
    (a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf,
  )
  return rows.map((r, i) => ({ ...r, rank: i + 1 }))
}
