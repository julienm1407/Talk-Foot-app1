import type { LeagueStandingRow } from '../data/leagueStandings'
import { ALL_CLUBS_BY_ID } from '../data/allClubsCatalog'
import { SPORTMONKS_TEAM_ID_BY_CLUB_ID } from '../data/sportMonksKnownTeamIds'
import { teams } from '../data/teams'
import { apiNameToOurId } from '../api/footballApi'
import { shortNameFromApiTeamName } from './teamCardLabel'

function catalogShortName(teamId: string): string | null {
  const fromAll = ALL_CLUBS_BY_ID[teamId]?.shortName?.trim()
  if (fromAll) return fromAll
  for (const list of Object.values(teams)) {
    const t = list.find((x) => x.id === teamId)
    if (t?.shortName) return t.shortName
  }
  return null
}

function shortNameFromSportMonksId(smId: number | undefined): string | null {
  if (smId == null || !Number.isFinite(smId)) return null
  for (const [clubId, id] of Object.entries(SPORTMONKS_TEAM_ID_BY_CLUB_ID)) {
    if (id === smId) return READABLE_BY_ID[clubId] ?? catalogShortName(clubId)
  }
  return null
}

/** Noms courts lisibles (jamais BRE / MAN / LEH). */
const READABLE_BY_ID: Record<string, string> = {
  psg: 'PSG',
  om: 'OM',
  parisfc: 'Paris FC',
  lyon: 'OL',
  monaco: 'Monaco',
  lille: 'Lille',
  brest: 'Brest',
  nice: 'Nice',
  rennes: 'Rennes',
  lorient: 'Lorient',
  lens: 'Lens',
  toulouse: 'Toulouse',
  lemans: 'Le Mans',
  strasbourg: 'Strasbourg',
  auxerre: 'Auxerre',
  troyes: 'Troyes',
  angers: 'Angers',
  lehavre: 'Le Havre',
  mci: 'Man City',
  mun: 'Man United',
  ars: 'Arsenal',
  liv: 'Liverpool',
  che: 'Chelsea',
  tot: 'Tottenham',
  rma: 'Real',
  fcb: 'Barça',
  atleti: 'Atlético',
  bayern: 'Bayern',
  bvb: 'Dortmund',
}

/**
 * Sigle lisible pour le classement (PSG, OM, Paris FC…).
 * Priorité catalogue Talk Foot — évite les troncatures SM du type « PARGE » / « REAMA ».
 */
export function rankingsTeamShort(leagueId: string, row: LeagueStandingRow): string {
  if (READABLE_BY_ID[row.teamId]) return READABLE_BY_ID[row.teamId]
  const fromId = catalogShortName(row.teamId)
  if (fromId && (fromId.length > 3 || fromId === 'PSG' || fromId === 'OM' || fromId === 'OL')) return fromId
  const club = ALL_CLUBS_BY_ID[row.teamId]
  if (club?.name) {
    const loc = club.name.replace(/^(1\.\s*)?(fc|afc|cf|ac|as|sc|ogc|rc|aj|es)\s+/i, '').trim()
    if (loc.length <= 14) return loc
  }
  if (fromId) return fromId

  const fromSm = shortNameFromSportMonksId(row.sportMonksParticipantId)
  if (fromSm) return fromSm

  const dn = row.displayName?.trim()
  if (dn) {
    const guessed = apiNameToOurId(dn)
    if (READABLE_BY_ID[guessed]) return READABLE_BY_ID[guessed]
    const fromGuess = catalogShortName(guessed)
    if (fromGuess && (fromGuess.length > 3 || fromGuess === 'PSG' || fromGuess === 'OM' || fromGuess === 'OL')) {
      return fromGuess
    }

    const fromApi = shortNameFromApiTeamName(dn)
    if (fromApi && fromApi !== '?') return fromApi
    // Sigle SM déjà court et propre.
    if (dn.length <= 4 && /^[A-Za-zÀ-ÿ0-9]+$/.test(dn)) return dn.toUpperCase()
  }

  const list = teams[leagueId as keyof typeof teams]
  const t = list?.find((x) => x.id === row.teamId)
  if (t?.shortName) return t.shortName

  if (row.teamId.startsWith('sm-')) return row.teamId.slice(3)
  return row.teamId.toUpperCase()
}
