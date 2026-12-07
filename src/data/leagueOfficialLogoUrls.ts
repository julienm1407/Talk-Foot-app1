/**
 * Logos officiels SportMonks, copiés une fois dans /public (jamais fetch CDN à l’affichage).
 * Fichiers : public/logos/competitions/*.png
 */
export const LEAGUE_OFFICIAL_LOGO_BY_ID: Record<string, string> = {
  'ligue-1': '/logos/competitions/ligue-1.png',
  ucl: '/logos/competitions/ucl.png',
  uel: '/logos/competitions/uel.png',
  uecl: '/logos/competitions/uecl.png',
  epl: '/logos/competitions/premier-league.png',
  laliga: '/logos/competitions/laliga.png',
  'serie-a': '/logos/competitions/serie-a.png',
  bund: '/logos/competitions/bundesliga.png',
  cdf: '/logos/competitions/coupe-de-france.png',
}

export function resolveLeagueLogoUrl(leagueId: string, _smLeagueId?: number): string | null {
  const id = leagueId.trim().toLowerCase()
  return LEAGUE_OFFICIAL_LOGO_BY_ID[id] ?? null
}
