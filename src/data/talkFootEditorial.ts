/** Éditorial Match Talk Foot — listes modifiables à la main. */

/** Clubs Ligue 1 considérés « top 5 » : un match entre deux d’entre eux est un choc. */
export const LIGUE1_TOP5_IDS = ['psg', 'om', 'monaco', 'lille', 'lyon'] as const

/** Prestige pour « Les chocs » — +40 / +25 / +10. Deux clubs listés = choc. */
export const PRESTIGE_TIER_1_IDS = ['rma', 'fcb', 'mci', 'ars', 'liv', 'bayern', 'psg', 'inter'] as const
export const PRESTIGE_TIER_2_IDS = [
  'che',
  'mun',
  'atleti',
  'bvb',
  'dortmund',
  'juve',
  'milan',
  'napoli',
  'tot',
  'leverkusen',
] as const
export const PRESTIGE_TIER_3_IDS = [
  'om',
  'benfica',
  'porto',
  'sporting',
  'roma',
  'lazio',
  'avl',
  'new',
  'lyon',
  'lens',
  'monaco',
  'lille',
  'everton',
] as const

/** Gros clubs Europe — une affiche entre deux d’entre eux passe devant un PSG–Toulouse hors jour J. */
export const HEADLINE_CLUB_IDS = [
  'psg',
  'om',
  'monaco',
  'lille',
  'lyon',
  'lens',
  'mci',
  'liv',
  'ars',
  'che',
  'mun',
  'tot',
  'new',
  'avl',
  'everton',
  'palace',
  'rma',
  'fcb',
  'atleti',
  'inter',
  'juve',
  'milan',
  'napoli',
  'roma',
  'bayern',
  'dortmund',
  'bvb',
  'leverkusen',
  'porto',
  'benfica',
  'sporting',
] as const

export const HEADLINE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['fcb', 'atleti'],
  ['rma', 'fcb'],
  ['rma', 'atleti'],
  ['che', 'liv'],
  ['mun', 'liv'],
  ['ars', 'mci'],
  ['mun', 'mci'],
  ['liv', 'mci'],
  ['new', 'mun'],
  ['avl', 'everton'],
  ['che', 'palace'],
  ['ars', 'tot'],
  ['ars', 'che'],
  ['liv', 'everton'],
  ['inter', 'juve'],
  ['milan', 'inter'],
  ['roma', 'lazio'],
  ['bayern', 'bvb'],
  ['psg', 'om'],
  ['om', 'lyon'],
  ['lille', 'lens'],
  ['nice', 'monaco'],
]

/** Derbys / Classique — ordre indifférent. */
export const LIGUE1_CHOC_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['psg', 'om'],
  ['psg', 'lyon'],
  ['psg', 'monaco'],
  ['psg', 'lille'],
  ['om', 'lyon'],
  ['om', 'nice'],
  ['lille', 'lens'],
  ['lyon', 'stetienne'],
  ['monaco', 'nice'],
  ['lens', 'lille'],
]

export const EUROPE_COMPETITION_IDS = ['ucl', 'uel', 'uecl'] as const
export type EuropeCompetitionId = (typeof EUROPE_COMPETITION_IDS)[number]

/**
 * Forcer le Match Talk Foot d’un jour (clé calendrier Paris `YYYY-MM-DD` → id match).
 * Ex. `{ '2026-11-25': 'm-sm-19715542' }`
 */
export const TALKFOOT_FORCE_BY_DAY: Record<string, string> = {}

/** Forcer une affiche par clubs (ids internes) si l’id SM n’est pas encore connu. */
export const TALKFOOT_FORCE_PAIR_BY_DAY: Record<string, readonly [string, string]> = {
  '2026-12-07': ['avl', 'psg'],
  '2026-12-08': ['avl', 'psg'],
}

export const EUROPE_MULTIPLEX_TITLES: Record<EuropeCompetitionId, string> = {
  ucl: 'Ce soir en Ligue des champions',
  uel: 'Ce soir en Ligue Europa',
  uecl: 'Ce soir en Ligue Europa Conférence',
}
