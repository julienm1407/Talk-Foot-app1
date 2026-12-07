/** Compètes football Talk Foot — pas de sélecteur d’autre sport. */
export const TALKFOOT_DEFAULT_COMP_IDS = [
  'ligue-1',
  'ucl',
  'uel',
  'uecl',
  'epl',
  'laliga',
  'serie-a',
  'bund',
  'cdf',
] as const

/** Page Classements : coupes nationales exclues (pas de tableau). */
export const TALKFOOT_RANKINGS_COMP_IDS = [
  'ligue-1',
  'ucl',
  'uel',
  'uecl',
  'epl',
  'laliga',
  'serie-a',
  'bund',
] as const

export type TalkFootDefaultCompId = (typeof TALKFOOT_DEFAULT_COMP_IDS)[number]

export const TALKFOOT_COMP_COUNTRY: Record<string, string> = {
  'ligue-1': 'France',
  'ligue-2': 'France',
  cdf: 'France',
  ucl: 'Europe',
  uel: 'Europe',
  uecl: 'Europe',
  epl: 'Angleterre',
  laliga: 'Espagne',
  'serie-a': 'Italie',
  bund: 'Allemagne',
  'wc-2026': 'Monde',
}

export const TALKFOOT_COMP_FLAG: Record<string, string> = {
  'ligue-1': '🇫🇷',
  'ligue-2': '🇫🇷',
  cdf: '🇫🇷',
  ucl: '🇪🇺',
  uel: '🇪🇺',
  uecl: '🇪🇺',
  epl: '🇬🇧',
  laliga: '🇪🇸',
  'serie-a': '🇮🇹',
  bund: '🇩🇪',
  'wc-2026': '🌍',
}

export function competitionHubPath(competitionId: string, tab?: string): string {
  const base = `/competition/${encodeURIComponent(competitionId)}`
  if (!tab || tab === 'matchs') return base
  return `${base}?onglet=${encodeURIComponent(tab)}`
}
