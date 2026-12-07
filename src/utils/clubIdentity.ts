import { SPORTMONKS_TEAM_ID_BY_CLUB_ID } from '../data/sportMonksKnownTeamIds'
import { teamColors } from '../data/teams'

const SM_TO_CLUB: Record<number, string> = {}
for (const [clubId, smId] of Object.entries(SPORTMONKS_TEAM_ID_BY_CLUB_ID)) {
  SM_TO_CLUB[smId] = clubId
}

export function catalogClubId(team: {
  id: string
  sportMonksTeamId?: number
}): string {
  if (SPORTMONKS_TEAM_ID_BY_CLUB_ID[team.id]) return team.id
  if (team.sportMonksTeamId != null && SM_TO_CLUB[team.sportMonksTeamId]) {
    return SM_TO_CLUB[team.sportMonksTeamId]
  }
  const asNum = Number(team.id)
  if (Number.isFinite(asNum) && SM_TO_CLUB[asNum]) return SM_TO_CLUB[asNum]
  return team.id
}

export function teamIsClub(
  team: { id: string; sportMonksTeamId?: number },
  clubId: string,
): boolean {
  if (!clubId) return false
  if (team.id === clubId) return true
  const cat = catalogClubId(team)
  if (cat === clubId) return true
  const sm = SPORTMONKS_TEAM_ID_BY_CLUB_ID[clubId]
  if (sm != null && team.sportMonksTeamId === sm) return true
  if (sm != null && Number(team.id) === sm) return true
  return false
}

export function officialTeamColors(team: {
  id: string
  sportMonksTeamId?: number
  colors: { primary: string; secondary: string }
}): { primary: string; secondary: string } {
  const cat = catalogClubId(team)
  const pair = teamColors[cat]
  if (pair) return { primary: pair[0], secondary: pair[1] }
  return team.colors
}
