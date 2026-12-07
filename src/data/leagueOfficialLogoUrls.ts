import ligue1Logo from '../assets/logos/Ligue1.svg'
import laligaLogo from '../assets/logos/LaLiga_logo_2023.svg'
import serieALogo from '../assets/logos/Serie_A.svg'
import bundesligaLogo from '../assets/logos/Bundesliga_logo.svg'
import uclLogo from '../assets/logos/ucl.svg'
import uelLogo from '../assets/logos/uel.svg'
import ueclLogo from '../assets/logos/uecl.svg'
import eplLogo from '../assets/logos/epl.svg'
import cdfLogo from '../assets/logos/cdf.svg'

/** Logos ligue : assets Vite locaux uniquement (fond sombre → pastille blanche côté UI). */
export const LEAGUE_OFFICIAL_LOGO_BY_ID: Record<string, string> = {
  'ligue-1': ligue1Logo,
  epl: eplLogo,
  laliga: laligaLogo,
  'serie-a': serieALogo,
  bund: bundesligaLogo,
  ucl: uclLogo,
  uel: uelLogo,
  uecl: ueclLogo,
  cdf: cdfLogo,
}

export function resolveLeagueLogoUrl(leagueId: string, _smLeagueId?: number): string | null {
  const id = leagueId.trim().toLowerCase()
  return LEAGUE_OFFICIAL_LOGO_BY_ID[id] ?? null
}
