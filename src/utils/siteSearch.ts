import type { Match } from '../types/match'
import type { SupporterGroup } from '../types/group'
import type { Debate } from '../data/debates'
import type { NewsItem } from '../data/news'
import { ALL_CLUBS_CATALOG } from '../data/allClubsCatalog'
import { clubSearchAliases } from '../data/clubPublicLabels'
import {
  COMPETITION_SEARCH_ALIAS_TO_ID,
  COMPETITION_SEARCH_ENTRIES,
} from '../data/competitionSearchCatalog'
import { clubPathForId } from './clubRoute'
import {
  normalizeSearchText,
  readPlayerSearchIndex,
  scorePlayerAgainstQuery,
  type PlayerSearchEntry,
} from '../data/playerSearchIndex'
import { playerPathForId } from './playerRoute'

export type SiteSearchResultKind =
  | 'player'
  | 'match'
  | 'group'
  | 'debate'
  | 'article'
  | 'page'
  | 'club'
  | 'competition'

export type SiteSearchResult = {
  kind: SiteSearchResultKind
  id: string
  title: string
  subtitle?: string
  href: string
  score: number
  /** Métadonnées optionnelles (ex. photo joueur). */
  meta?: {
    photoUrl?: string
    teamLogoUrl?: string
    teamName?: string
    positionShort?: string
  }
}

function normalize(s: string) {
  return normalizeSearchText(s)
}

function scoreBlob(blob: string, queryNorm: string, words: string[]): number {
  if (!queryNorm || words.length === 0) return 0
  let s = 0
  if (blob.includes(queryNorm)) s += 12
  for (const w of words) {
    if (w.length >= 2 && blob.includes(w)) s += 4
  }
  return s
}

function scoreCompetition(
  entry: (typeof COMPETITION_SEARCH_ENTRIES)[number],
  queryNorm: string,
  words: string[],
): number {
  const blob = normalize(`${entry.name} ${entry.shortName} ${entry.keywords}`)
  let sc = scoreBlob(blob, queryNorm, words)
  const short = normalize(entry.shortName)
  const name = normalize(entry.name)
  if (queryNorm === short || queryNorm === normalize(entry.id)) sc += 48
  if (queryNorm === name) sc += 44
  if (COMPETITION_SEARCH_ALIAS_TO_ID[queryNorm] === entry.id) sc += 52
  for (const w of words) {
    if (COMPETITION_SEARCH_ALIAS_TO_ID[w] === entry.id) sc += 28
  }
  return sc
}

const STATIC_PAGES: { title: string; subtitle: string; href: string; kw: string }[] = [
  { title: 'Match', subtitle: 'Live, planning & tribunes', href: '/match', kw: 'match agenda matchs live direct programme ligue coupe calendrier prochain prochain match' },
  { title: 'Match', subtitle: 'Matchs par jour et par ligue', href: '/match', kw: 'match calendrier planning date programme agenda prochains matchs' },
  { title: 'Groupes & tribunes', subtitle: 'Tribunes de supporters', href: '/groups', kw: 'groupe tribune communauté' },
  { title: 'Débats', subtitle: 'Discussions tendance', href: '/debates', kw: 'débat discussion topic' },
  { title: 'Classement pronostiqueurs', subtitle: 'Top pronos & points', href: '/pronostic?vue=classement', kw: 'classement pronostiqueur paris pronostic leaderboard' },
  { title: 'Classements CDM', subtitle: 'Poules Mondial 2026', href: '/rankings', kw: 'classement ranking poule coupe du monde cdm wc 2026' },
  { title: 'Profil', subtitle: 'Favoris & réglages', href: '/profile', kw: 'profil compte favoris paramètres' },
  { title: 'Boutique', subtitle: 'Maillots & goodies', href: '/boutique', kw: 'boutique shop maillot' },
  { title: 'Vidéos', subtitle: 'Extraits & replays', href: '/videos', kw: 'vidéo video replay highlight' },
]

/**
 * Recherche locale sur matchs, groupes, débats, actus (articles avec slug) et pages clés.
 * Seuil minimal : 2 caractères (après trim).
 */
export function runSiteSearch(
  rawQuery: string,
  ctx: {
    matches: Match[]
    groups: SupporterGroup[]
    debates: Debate[]
    news: NewsItem[]
    players?: PlayerSearchEntry[]
  },
  limit = 14,
): SiteSearchResult[] {
  const q = rawQuery.trim().replace(/^#+/, '').trim()
  if (q.length < 2) return []

  const queryNorm = normalize(q)
  const words = queryNorm.split(/\s+/).filter((w) => w.length > 0)
  const out: SiteSearchResult[] = []

  const playerPool = ctx.players?.length ? ctx.players : readPlayerSearchIndex()
  for (const pl of playerPool) {
    const sc = scorePlayerAgainstQuery(pl, queryNorm, words)
    if (sc <= 0) continue
    const bits = [pl.teamName, pl.positionShort].filter(Boolean).join(' · ')
    out.push({
      kind: 'player',
      id: String(pl.playerId),
      title: pl.name,
      subtitle: bits || undefined,
      href: playerPathForId(pl.playerId),
      score: sc + 8,
      meta: {
        photoUrl: pl.photoUrl,
        teamLogoUrl: pl.teamLogoUrl,
        teamName: pl.teamName,
        positionShort: pl.positionShort,
      },
    })
  }

  for (const p of STATIC_PAGES) {
    const blob = normalize(`${p.title} ${p.subtitle} ${p.kw}`)
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      out.push({
        kind: 'page',
        id: `page:${p.href}`,
        title: p.title,
        subtitle: p.subtitle,
        href: p.href,
        score: sc,
      })
    }
  }

  for (const comp of COMPETITION_SEARCH_ENTRIES) {
    const sc = scoreCompetition(comp, queryNorm, words)
    if (sc > 0) {
      out.push({
        kind: 'competition',
        id: comp.id,
        title: comp.name,
        subtitle: `${comp.shortName} · ${comp.subtitle}`,
        href: comp.href,
        score: sc + 6,
      })
    }
  }

  for (const c of ALL_CLUBS_CATALOG) {
    const aliases = clubSearchAliases(c.id).join(' ')
    const blob = normalize(
      [c.name, c.shortName, c.id, c.leagueName, aliases, `#${c.shortName}`, `#${c.id}`, 'club hub tribune supporters historique palmares page club calendrier prochains matchs'].join(' '),
    )
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      const short = normalize(c.shortName)
      const idNorm = normalize(c.id)
      const name = normalize(c.name)
      const aliasNorm = clubSearchAliases(c.id).map(normalize)
      let score = sc + 1
      if (queryNorm === short || queryNorm === idNorm || aliasNorm.includes(queryNorm)) score += 48
      if (queryNorm === name) score += 44
      out.push({
        kind: 'club',
        id: c.id,
        title: c.name,
        subtitle: `${c.shortName} · ${c.leagueName} · historique & prochains matchs`,
        href: clubPathForId(c.id),
        score,
      })
    }
  }

  for (const m of ctx.matches) {
    const blob = normalize(
      [
        m.home.name,
        m.home.shortName,
        m.away.name,
        m.away.shortName,
        clubSearchAliases(m.home.id).join(' '),
        clubSearchAliases(m.away.id).join(' '),
        m.competition.name,
        m.competition.shortName,
        m.status === 'live' ? 'direct live' : '',
        m.status === 'upcoming' ? 'à venir prochain' : '',
      ].join(' '),
    )
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      const subtitle = `${m.home.shortName} – ${m.away.shortName} · ${m.competition.shortName}`
      out.push({
        kind: 'match',
        id: m.id,
        title:
          m.status === 'live'
            ? `En direct : ${m.home.shortName} – ${m.away.shortName}`
            : `${m.home.shortName} – ${m.away.shortName}`,
        subtitle,
        href: `/channel/${m.id}`,
        score: sc + (m.status === 'live' ? 2 : 0),
      })
    }
  }

  for (const g of ctx.groups) {
    const blob = normalize(
      [g.name, g.motto, g.emoji, g.location, ...(g.hashtags ?? []), g.lastMessagePreview ?? ''].join(' '),
    )
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      out.push({
        kind: 'group',
        id: g.id,
        title: `${g.emoji} ${g.name}`,
        subtitle: g.motto,
        href: `/group/${g.id}`,
        score: sc,
      })
    }
  }

  for (const d of ctx.debates) {
    const blob = normalize([d.title, d.excerpt].join(' '))
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      out.push({
        kind: 'debate',
        id: d.id,
        title: d.title,
        subtitle: d.excerpt,
        href: `/debate/${d.id}`,
        score: sc,
      })
    }
  }

  for (const n of ctx.news) {
    if (!n.slug) continue
    const blob = normalize([n.title, n.excerpt, n.tag].join(' '))
    const sc = scoreBlob(blob, queryNorm, words)
    if (sc > 0) {
      out.push({
        kind: 'article',
        id: n.id,
        title: n.title,
        subtitle: n.excerpt,
        href: `/article/${n.slug}`,
        score: sc,
      })
    }
  }

  out.sort((a, b) => b.score - a.score)
  return out.slice(0, limit)
}

export function kindLabel(kind: SiteSearchResultKind): string {
  switch (kind) {
    case 'player':
      return 'Joueur'
    case 'match':
      return 'Match'
    case 'group':
      return 'Tribune'
    case 'debate':
      return 'Débat'
    case 'article':
      return 'Actu'
    case 'page':
      return 'Page'
    case 'club':
      return 'Club'
    case 'competition':
      return 'Compétition'
    default:
      return ''
  }
}

export const SITE_SEARCH_SECTION_ORDER: SiteSearchResultKind[] = [
  'player',
  'club',
  'match',
  'competition',
  'group',
  'debate',
  'article',
  'page',
]

export function sectionTitle(kind: SiteSearchResultKind): string {
  switch (kind) {
    case 'player':
      return 'Joueurs'
    case 'club':
      return 'Clubs'
    case 'match':
      return 'Matchs'
    case 'competition':
      return 'Compétitions'
    case 'group':
    case 'debate':
      return 'Tribunes / Débats'
    case 'article':
      return 'Actus'
    case 'page':
      return 'Pages'
    default:
      return kindLabel(kind)
  }
}

/** Regroupe les résultats pour l’UI (3 max / section, tribunes+débats fusionnés). */
export function groupSiteSearchResults(
  results: SiteSearchResult[],
  perSection = 3,
): { key: string; title: string; items: SiteSearchResult[]; total: number }[] {
  const buckets = new Map<string, SiteSearchResult[]>()
  for (const r of results) {
    const key = r.kind === 'group' || r.kind === 'debate' ? 'tribune-debate' : r.kind
    const list = buckets.get(key) ?? []
    list.push(r)
    buckets.set(key, list)
  }
  const order = ['player', 'club', 'match', 'competition', 'tribune-debate', 'article', 'page']
  const out: { key: string; title: string; items: SiteSearchResult[]; total: number }[] = []
  for (const key of order) {
    const list = buckets.get(key)
    if (!list?.length) continue
    const title =
      key === 'tribune-debate'
        ? 'Tribunes / Débats'
        : sectionTitle(key as SiteSearchResultKind)
    out.push({
      key,
      title,
      items: list.slice(0, perSection),
      total: list.length,
    })
  }
  return out
}
