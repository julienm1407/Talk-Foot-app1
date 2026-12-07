import type { Match } from '../types/match'
import { teams } from '../data/teams'
import {
  EUROPE_MULTIPLEX_TITLES,
  HEADLINE_CLUB_IDS,
  HEADLINE_PAIRS,
  type EuropeCompetitionId,
} from '../data/talkFootEditorial'
import { readTalkFootEditorial, type TalkFootEditorialResolved } from './talkFootEditorialStore'
import { addParisCalendarDays, matchCalendarDayKeyParis } from './time'

const LIGUE1_IDS = new Set((teams['ligue-1'] ?? []).map((t) => t.id))
const TOP_LEAGUE_IDS = new Set(['ligue-1', 'epl', 'laliga', 'serie-a', 'bund'])
const FAME_CLUB_IDS = new Set<string>(HEADLINE_CLUB_IDS)
const FAME_NAME =
  /\b(psg|paris saint|marseille|\bom\b|\bol\b|lyon|lens|lille|monaco|real madrid|barcelona|barça|atl[eé]tico|manchester city|man city|arsenal|liverpool|chelsea|manchester united|man united|tottenham|bayern|dortmund|leverkusen|inter|milan|juventus|napoli|roma|benfica|porto|sporting)\b/i

function kickoffMs(iso: string): number {
  const n = Date.parse(iso)
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|')
}

function hasClub(match: Match, clubId: string): boolean {
  return match.home.id === clubId || match.away.id === clubId
}

function isLigue1Club(id: string): boolean {
  return LIGUE1_IDS.has(id)
}

function isLigue1Choc(match: Match, editorial: TalkFootEditorialResolved): boolean {
  if (match.competition.id !== 'ligue-1') return false
  const a = match.home.id
  const b = match.away.id
  const top = new Set(editorial.top5Ids)
  if (top.has(a) && top.has(b)) return true
  const key = pairKey(a, b)
  return editorial.chocPairs.some(([x, y]) => pairKey(x, y) === key)
}

function isLigue1InUclUel(match: Match): boolean {
  if (match.competition.id !== 'ucl' && match.competition.id !== 'uel') return false
  return isLigue1Club(match.home.id) || isLigue1Club(match.away.id)
}

function isHeadlinePair(match: Match, editorial: TalkFootEditorialResolved): boolean {
  const key = pairKey(match.home.id, match.away.id)
  if (editorial.chocPairs.some(([x, y]) => pairKey(x, y) === key)) return true
  return HEADLINE_PAIRS.some(([x, y]) => pairKey(x, y) === key)
}

function involvesFavorite(match: Match, favoriteClubIds: string[]): boolean {
  if (!favoriteClubIds.length) return false
  return favoriteClubIds.some((id) => hasClub(match, id))
}

function competitionInterest(competitionId: string): number {
  if (competitionId === 'ucl') return 30
  if (competitionId === 'ligue-1') return 20
  if (competitionId === 'epl' || competitionId === 'laliga') return 18
  if (competitionId === 'serie-a' || competitionId === 'bund') return 15
  if (competitionId === 'cdf') return 15
  if (competitionId === 'uel') return 10
  if (competitionId === 'uecl') return 4
  if (TOP_LEAGUE_IDS.has(competitionId)) return 12
  return 0
}

function parisDayOffset(match: Match, now: Date): number {
  const today = matchCalendarDayKeyParis(now)
  const day = matchCalendarDayKeyParis(match.kickoffAt)
  const a = Date.parse(`${today}T12:00:00+01:00`)
  const b = Date.parse(`${day}T12:00:00+01:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 99
  return Math.round((b - a) / 86_400_000)
}

function proximityFactor(offset: number): number {
  if (offset <= 0) return 1.5
  if (offset === 1) return 1
  if (offset === 2) return 0.6
  return 0
}

function matchHasClubPair(match: Match, a: string, b: string): boolean {
  return (
    (match.home.id === a && match.away.id === b) || (match.home.id === b && match.away.id === a)
  )
}

function bothTopSix(match: Match, editorial: TalkFootEditorialResolved): boolean {
  const top = new Set(editorial.top5Ids)
  return top.has(match.home.id) && top.has(match.away.id)
}

function isFamousClub(team: Match['home']): boolean {
  if (FAME_CLUB_IDS.has(team.id)) return true
  return FAME_NAME.test(`${team.name} ${team.shortName}`)
}

function fameBonus(match: Match): number {
  return (isFamousClub(match.home) ? 20 : 0) + (isFamousClub(match.away) ? 20 : 0)
}

function frenchInEurope(match: Match): boolean {
  return (
    isLigue1InUclUel(match) ||
    (match.competition.id === 'uecl' && (isLigue1Club(match.home.id) || isLigue1Club(match.away.id)))
  )
}

/** Score d’affiche sans proximité — classer les chocs de la semaine. */
export function weekInterestScore(
  match: Match,
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[] = [],
): number {
  if (match.status === 'live') return 8_000
  let s = competitionInterest(match.competition.id)
  if (isHeadlinePair(match, editorial) || isLigue1Choc(match, editorial)) s += 30
  if (bothTopSix(match, editorial)) s += 15
  if (frenchInEurope(match)) s += 15
  if (hasClub(match, 'psg')) s += 25
  if (involvesFavorite(match, favoriteClubIds)) s += 40
  s += fameBonus(match)
  return s
}

/** Score d’intérêt (48 h) — compétition, derby, PSG, favori, proximité. */
export function posterScore(
  match: Match,
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[] = [],
  now: Date = new Date(),
): number {
  const s = weekInterestScore(match, editorial, favoriteClubIds)
  if (match.status === 'live') return s
  const factor = proximityFactor(parisDayOffset(match, now))
  if (factor <= 0) return s
  return s * factor
}

function bestByPoster(
  pool: Match[],
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[],
  now: Date,
): Match | null {
  if (!pool.length) return null
  return [...pool].sort((a, b) => {
    const ds = posterScore(b, editorial, favoriteClubIds, now) - posterScore(a, editorial, favoriteClubIds, now)
    if (ds !== 0) return ds
    return rankLiveFirst(a, b)
  })[0] ?? null
}

function onParisDay(match: Match, dayKey: string): boolean {
  return matchCalendarDayKeyParis(match.kickoffAt) === dayKey
}

function rankLiveFirst(a: Match, b: Match): number {
  const live = Number(b.status === 'live') - Number(a.status === 'live')
  if (live !== 0) return live
  return kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt)
}

export type TalkFootMultiplex = {
  id: string
  competitionId: EuropeCompetitionId
  title: string
  dayKey: string
  matches: Match[]
}

export type TalkFootHomeBoard = {
  featured: Match | null
  /** Prochain match PSG / club de cœur (même dans plusieurs jours). */
  clubMatch: Match | null
  /** Meilleure affiche / club de cœur dans les 7 prochains jours — salon ouvert hors jour J. */
  weekMatch: Match | null
  /** 3–5 chocs des 7 prochains jours (hors gros bloc). */
  weekChocs: Match[]
  alsoTonight: Match[]
  multiplex: TalkFootMultiplex | null
}

export function talkFootMultiplexId(competitionId: EuropeCompetitionId, dayKey: string): string {
  return `m-mux-${competitionId}-${dayKey}`
}

export function parseTalkFootMultiplexId(
  matchId: string,
): { competitionId: EuropeCompetitionId; dayKey: string } | null {
  const m = /^m-mux-(ucl|uel|uecl)-(\d{4}-\d{2}-\d{2})$/.exec(matchId)
  if (!m) return null
  return { competitionId: m[1] as EuropeCompetitionId, dayKey: m[2] }
}

export function isTalkFootMultiplexId(matchId: string | undefined): boolean {
  return Boolean(matchId && parseTalkFootMultiplexId(matchId))
}

export function buildEuropeMultiplex(
  dayMatches: Match[],
  dayKey: string,
  competitionId: EuropeCompetitionId,
): TalkFootMultiplex | null {
  const matches = dayMatches
    .filter((m) => m.competition.id === competitionId)
    .sort(rankLiveFirst)
  if (!matches.length) return null
  return {
    id: talkFootMultiplexId(competitionId, dayKey),
    competitionId,
    title: EUROPE_MULTIPLEX_TITLES[competitionId],
    dayKey,
    matches,
  }
}

function pickEuropeMultiplex(dayMatches: Match[], dayKey: string): TalkFootMultiplex | null {
  return (
    buildEuropeMultiplex(dayMatches, dayKey, 'ucl') ??
    buildEuropeMultiplex(dayMatches, dayKey, 'uel') ??
    buildEuropeMultiplex(dayMatches, dayKey, 'uecl')
  )
}

export function resolveTalkFootMultiplex(matches: Match[], muxId: string): TalkFootMultiplex | null {
  const parsed = parseTalkFootMultiplexId(muxId)
  if (!parsed) return null
  const dayMatches = matches.filter((m) => onParisDay(m, parsed.dayKey))
  return buildEuropeMultiplex(dayMatches, parsed.dayKey, parsed.competitionId)
}

/** Salon multiplex même si le calendrier n’a pas encore chargé les matchs. */
export function emptyTalkFootMultiplex(muxId: string): TalkFootMultiplex | null {
  const parsed = parseTalkFootMultiplexId(muxId)
  if (!parsed) return null
  return {
    id: muxId,
    competitionId: parsed.competitionId,
    title: EUROPE_MULTIPLEX_TITLES[parsed.competitionId],
    dayKey: parsed.dayKey,
    matches: [],
  }
}

function multiplexSalonStatus(mux: TalkFootMultiplex, now: Date): Match['status'] {
  if (mux.matches.some((m) => m.status === 'live')) return 'live'
  if (mux.matches.some((m) => m.status === 'upcoming')) return 'upcoming'
  const today = matchCalendarDayKeyParis(now)
  if (mux.dayKey > today) return 'upcoming'
  if (mux.dayKey === today) {
    if (mux.matches.length === 0) return 'upcoming'
    if (mux.matches.every((m) => m.status === 'finished')) return 'finished'
    return 'upcoming'
  }
  return 'finished'
}

export function multiplexSyntheticMatch(mux: TalkFootMultiplex, now: Date = new Date()): Match {
  const status = multiplexSalonStatus(mux, now)
  const kickoffAt = mux.matches[0]?.kickoffAt ?? `${mux.dayKey}T20:00:00+01:00`
  return {
    id: mux.id,
    competition: {
      id: mux.competitionId,
      name: mux.title,
      shortName: mux.competitionId === 'ucl' ? 'LDC' : mux.competitionId === 'uel' ? 'EL' : 'UECL',
    },
    home: {
      id: 'mux-home',
      name: mux.title,
      shortName: mux.competitionId === 'ucl' ? 'C1' : mux.competitionId === 'uel' ? 'C3' : 'C4',
      colors: { primary: '#1d4ed8', secondary: '#fbbf24' },
    },
    away: {
      id: 'mux-away',
      name: 'Tribune commune',
      shortName: 'Salon',
      colors: { primary: '#0f172a', secondary: '#e2e8f0' },
    },
    kickoffAt,
    status,
  }
}

function pickWeekChocs(
  weekPool: Match[],
  featuredId: string | undefined,
  clubMatchId: string | undefined,
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[],
): Match[] {
  const rest = weekPool.filter((m) => m.id !== featuredId && m.id !== clubMatchId)
  const byScore = (a: Match, b: Match) => {
    const ds = weekInterestScore(b, editorial, favoriteClubIds) - weekInterestScore(a, editorial, favoriteClubIds)
    if (ds !== 0) return ds
    return kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt)
  }
  const uclWeek = weekPool.some((m) => m.competition.id === 'ucl')
  if (!uclWeek) return [...rest].sort(byScore).slice(0, 5)

  const frenchEurope = rest
    .filter(
      (m) =>
        (m.competition.id === 'ucl' || m.competition.id === 'uel') &&
        (isLigue1Club(m.home.id) || isLigue1Club(m.away.id)),
    )
    .sort(byScore)
  const otherUcl = rest
    .filter(
      (m) =>
        m.competition.id === 'ucl' &&
        !isLigue1Club(m.home.id) &&
        !isLigue1Club(m.away.id),
    )
    .sort(byScore)

  const picked: Match[] = []
  const seen = new Set<string>()
  const push = (m: Match) => {
    if (seen.has(m.id) || picked.length >= 5) return
    seen.add(m.id)
    picked.push(m)
  }
  for (const m of frenchEurope) push(m)
  for (const m of otherUcl) push(m)
  if (picked.filter((m) => m.competition.id === 'ucl').length < 3) {
    for (const m of otherUcl) push(m)
  }
  if (picked.length < 5) {
    for (const m of [...rest].sort(byScore)) push(m)
  }
  return [...picked].sort(byScore).slice(0, 5)
}

export function pickTalkFootHomeBoard(
  matches: Match[],
  now: Date = new Date(),
  editorial: TalkFootEditorialResolved | undefined = undefined,
  favoriteClubIds: string[] = [],
): TalkFootHomeBoard {
  const ed = editorial ?? readTalkFootEditorial()
  const today = matchCalendarDayKeyParis(now)
  const weekEnd = addParisCalendarDays(today, 6)
  const dayMatches = matches.filter((m) => onParisDay(m, today))
  const multiplex = pickEuropeMultiplex(dayMatches, today)

  const forcedId = ed.forceByDay[today]
  const forced = forcedId ? matches.find((m) => m.id === forcedId) ?? null : null
  const forcePair = ed.forcePairByDay[today]
  const forcedPair = forcePair
    ? matches.find((m) => m.status !== 'finished' && matchHasClubPair(m, forcePair[0], forcePair[1])) ??
      null
    : null

  const weekPool = matches.filter((m) => {
    if (m.status === 'finished') return false
    const k = matchCalendarDayKeyParis(m.kickoffAt)
    return k >= today && k <= weekEnd
  })
  const soonPool = weekPool.filter((m) => parisDayOffset(m, now) <= 2)
  const favToday = dayMatches.filter(
    (m) => m.status !== 'finished' && (hasClub(m, 'psg') || involvesFavorite(m, favoriteClubIds)),
  )

  const weekMatch =
    bestByPoster(weekPool.filter((m) => involvesFavorite(m, favoriteClubIds)), ed, favoriteClubIds, now) ??
    bestByPoster(weekPool, ed, favoriteClubIds, now)

  /**
   * Gros bloc = meilleur score dans les ~48 h (après-demain ×0,6).
   * Le jour J d’un PSG / club de cœur, il prend le hero.
   * Pas de compte à rebours à 6 jours (OL–OM dimanche ne passe pas le lundi).
   */
  let featured: Match | null = forced ?? forcedPair
  if (!featured) featured = bestByPoster(favToday, ed, favoriteClubIds, now)
  if (!featured) featured = bestByPoster(soonPool, ed, favoriteClubIds, now)

  const clubAnchorIds = favoriteClubIds.length ? [...new Set(favoriteClubIds)] : ['psg']
  const clubPool = [...weekPool]
    .filter((m) => clubAnchorIds.some((id) => hasClub(m, id)))
    .sort((a, b) => kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt))
  const clubMatch =
    clubPool.find((m) => m.id !== featured?.id) ?? clubPool[0] ?? null

  const weekChocs = pickWeekChocs(weekPool, featured?.id, clubMatch?.id, ed, favoriteClubIds)

  const alsoTonight = weekChocs.slice(0, 2)

  return { featured, clubMatch, weekMatch, weekChocs, alsoTonight, multiplex }
}

/** Un seul match épinglé (compat accueil / salon). */
export function pickTalkFootMatchOfTheDay(
  matches: Match[],
  favoriteClubIds: string[] = [],
  now: Date = new Date(),
): Match | null {
  return pickTalkFootHomeBoard(matches, now, readTalkFootEditorial(), favoriteClubIds).featured
}

const FEATURED_MATCH_STORAGE_KEY = 'talkfoot.featuredMatchId.v1'
const FEATURED_MATCH_IDS_KEY = 'talkfoot.featuredMatchIds.v1'

export function rememberTalkFootFeaturedIds(ids: Array<string | null | undefined>): void {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))]
  try {
    if (unique.length) {
      sessionStorage.setItem(FEATURED_MATCH_IDS_KEY, JSON.stringify(unique))
      sessionStorage.setItem(FEATURED_MATCH_STORAGE_KEY, unique[0]!)
    } else {
      sessionStorage.removeItem(FEATURED_MATCH_IDS_KEY)
      sessionStorage.removeItem(FEATURED_MATCH_STORAGE_KEY)
    }
  } catch {
    /* private mode */
  }
}

export function rememberFeaturedTalkFootMatchId(id: string | null): void {
  rememberTalkFootFeaturedIds(id ? [id] : [])
}

export function readRememberedFeaturedTalkFootMatchId(): string | null {
  try {
    const raw = sessionStorage.getItem(FEATURED_MATCH_IDS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed) && typeof parsed[0] === 'string') return parsed[0]
    }
    return sessionStorage.getItem(FEATURED_MATCH_STORAGE_KEY)
  } catch {
    return null
  }
}

function rememberedFeaturedIds(): string[] {
  try {
    const raw = sessionStorage.getItem(FEATURED_MATCH_IDS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string')
    }
    const one = sessionStorage.getItem(FEATURED_MATCH_STORAGE_KEY)
    return one ? [one] : []
  } catch {
    return []
  }
}

/** Live, ou coup d’envoi aujourd’hui (calendrier Paris). */
export function isTalkFootMatchToday(match: Pick<Match, 'kickoffAt' | 'status'>, now: Date = new Date()): boolean {
  if (match.status === 'live') return true
  return matchCalendarDayKeyParis(match.kickoffAt) === matchCalendarDayKeyParis(now)
}

export function isTalkFootFeaturedMatch(
  matchId: string,
  matches: Match[],
  favoriteClubIds: string[] = [],
  now: Date = new Date(),
): boolean {
  const board = pickTalkFootHomeBoard(matches, now, readTalkFootEditorial(), favoriteClubIds)
  if (board.featured?.id === matchId) return true
  if (board.clubMatch?.id === matchId) return true
  if (board.weekChocs.some((m) => m.id === matchId)) return true
  if (board.weekMatch?.id === matchId) return true
  if (board.multiplex?.id === matchId) return true
  return rememberedFeaturedIds().includes(matchId)
}
