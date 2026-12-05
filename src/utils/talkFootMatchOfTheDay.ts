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
const HEADLINE_SET = new Set<string>(HEADLINE_CLUB_IDS)
const TOP_LEAGUE_IDS = new Set(['ligue-1', 'epl', 'laliga', 'serie-a', 'bund'])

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

function isLigue1Domestic(match: Match): boolean {
  return match.competition.id === 'ligue-1'
}

function isLigue1InUclUel(match: Match): boolean {
  if (match.competition.id !== 'ucl' && match.competition.id !== 'uel') return false
  return isLigue1Club(match.home.id) || isLigue1Club(match.away.id)
}

function isBigEuropeanClash(match: Match): boolean {
  return match.competition.id === 'ucl' || match.competition.id === 'uel'
}

function isHeadlineClub(id: string): boolean {
  return HEADLINE_SET.has(id)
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

function competitionPosterBonus(competitionId: string): number {
  if (competitionId === 'ucl') return 360
  if (competitionId === 'uel') return 220
  if (competitionId === 'uecl') return 40
  if (TOP_LEAGUE_IDS.has(competitionId)) return 120
  return 0
}

/** Affiche : clubs de cœur >> gros choc >> PSG tout seul n’écrase plus la semaine. */
export function posterScore(
  match: Match,
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[] = [],
): number {
  let s = 0
  if (match.status === 'live') s += 8_000
  if (involvesFavorite(match, favoriteClubIds)) s += 5_000
  if (isHeadlinePair(match, editorial)) s += 800
  if (isHeadlineClub(match.home.id)) s += 220
  if (isHeadlineClub(match.away.id)) s += 220
  s += competitionPosterBonus(match.competition.id)
  if (isLigue1Choc(match, editorial)) s += 160
  return s
}

function bestByPoster(
  pool: Match[],
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[],
): Match | null {
  if (!pool.length) return null
  return [...pool].sort((a, b) => {
    const ds = posterScore(b, editorial, favoriteClubIds) - posterScore(a, editorial, favoriteClubIds)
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
  /** Meilleure affiche / club de cœur dans les 7 prochains jours — salon ouvert hors jour J. */
  weekMatch: Match | null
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

  const weekPool = matches.filter((m) => {
    if (m.status === 'finished') return false
    const k = matchCalendarDayKeyParis(m.kickoffAt)
    return k >= today && k <= weekEnd
  })
  const favWeek = weekPool.filter((m) => involvesFavorite(m, favoriteClubIds))
  const weekMatch =
    bestByPoster(favWeek, ed, favoriteClubIds) ??
    bestByPoster(weekPool, ed, favoriteClubIds)

  const favToday = dayMatches.filter((m) => involvesFavorite(m, favoriteClubIds))

  /**
   * Hero = club de cœur (aujourd’hui, sinon dans la semaine), sinon meilleure affiche
   * de la semaine. Un Lille–Auxerre du samedi ne passe plus devant Chelsea–Liverpool
   * ni devant un favori qui joue demain.
   */
  let featured: Match | null = forced
  if (!featured) featured = bestByPoster(favToday, ed, favoriteClubIds)
  if (!featured) featured = bestByPoster(favWeek, ed, favoriteClubIds)
  if (!featured) featured = weekMatch

  const alsoTonight = [...dayMatches]
    .sort((a, b) => posterScore(b, ed, favoriteClubIds) - posterScore(a, ed, favoriteClubIds))
    .filter((m, i, arr) => arr.findIndex((x) => x.id === m.id) === i && m.id !== featured?.id)
    .filter((m) => isLigue1Domestic(m) || isLigue1InUclUel(m) || isBigEuropeanClash(m) || isHeadlinePair(m, ed))
    .slice(0, 2)

  return { featured, weekMatch, alsoTonight, multiplex }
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
  if (board.weekMatch?.id === matchId) return true
  if (board.multiplex?.id === matchId) return true
  return rememberedFeaturedIds().includes(matchId)
}
