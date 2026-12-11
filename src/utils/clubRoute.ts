import { ALL_CLUBS_BY_ID, ALL_CLUBS_CATALOG } from '../data/allClubsCatalog'
import { findTeamById } from '../data/teamLookup'

/**
 * Slugs d’URL → id catalogue (noms génériques, pas de licence officielle).
 * Ex. `paris-fc` en démo pointe vers le hub « Paris » type capital club.
 */
const SLUG_ALIASES: Record<string, string> = {
  'paris-fc': 'parisfc',
  'paris-sg': 'psg',
  'manchester-city': 'mci',
  'real-madrid': 'rma',
  'barca': 'fcb',
  liverpool: 'liv',
}

const ID_PREFERRED_SLUG: Partial<Record<string, string>> = {
  parisfc: 'paris-fc',
  psg: 'paris-sg',
  mci: 'manchester-city',
  rma: 'real-madrid',
  fcb: 'barca',
  liv: 'liverpool',
}

export function resolveClubIdFromSlug(slug: string): string | null {
  const s = slug.trim().toLowerCase()
  if (!s) return null
  if (ALL_CLUBS_BY_ID[s]) return s
  const viaAlias = SLUG_ALIASES[s]
  if (viaAlias && ALL_CLUBS_BY_ID[viaAlias]) return viaAlias
  return null
}

export function clubPathForId(clubId: string): string {
  const slug = ID_PREFERRED_SLUG[clubId] ?? clubId
  return `/club/${slug}`
}

/** Résout un nom de club SM / affichage vers un id catalogue Talk Foot (sinon null). */
export function resolveClubIdFromTeamName(teamName?: string, hintId?: string): string | null {
  if (hintId && ALL_CLUBS_BY_ID[hintId]) return hintId
  if (!teamName) return null
  const n = teamName.trim().toLowerCase()
  if (!n) return null
  const hit = ALL_CLUBS_CATALOG.find(
    (c) =>
      c.name.toLowerCase() === n ||
      c.shortName.toLowerCase() === n ||
      c.name.toLowerCase().includes(n) ||
      n.includes(c.shortName.toLowerCase()),
  )
  return hit?.id ?? null
}

/** URL tribune pour un fixture SportMonks (`m-sm-{id}`). */
export function channelPathForSmFixtureId(fixtureId: number): string {
  return `/channel/m-sm-${fixtureId}`
}

export { findTeamById }
