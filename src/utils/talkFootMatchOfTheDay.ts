import type { Match } from '../types/match'
import { teams } from '../data/teams'
import { teamIsClub } from './clubIdentity'
import {
  EUROPE_MULTIPLEX_TITLES,
  HEADLINE_PAIRS,
  PRESTIGE_TIER_1_IDS,
  PRESTIGE_TIER_2_IDS,
  PRESTIGE_TIER_3_IDS,
  type EuropeCompetitionId,
} from '../data/talkFootEditorial'
import { readTalkFootEditorial, type TalkFootEditorialResolved } from './talkFootEditorialStore'
import { addParisCalendarDays, MATCH_DISPLAY_TIME_ZONE, matchCalendarDayKeyParis } from './time'
import { competitionFullName } from './competitionRoundLabel'

const LIGUE1_IDS = new Set((teams['ligue-1'] ?? []).map((t) => t.id))
const TOP_LEAGUE_IDS = new Set(['ligue-1', 'epl', 'laliga', 'serie-a', 'bund'])
const PRESTIGE_1 = new Set<string>(PRESTIGE_TIER_1_IDS)
const PRESTIGE_2 = new Set<string>(PRESTIGE_TIER_2_IDS)
const PRESTIGE_3 = new Set<string>(PRESTIGE_TIER_3_IDS)
const PRESTIGE_NAME_1 =
  /\b(real madrid|barcelona|barça|manchester city|man city|arsenal|liverpool|bayern|paris saint|\bpsg\b|inter milan|internazionale)\b/i
const PRESTIGE_NAME_2 =
  /\b(chelsea|manchester united|man united|atl[eé]tico|dortmund|juventus|ac milan|\bmilan\b|napoli|tottenham|leverkusen)\b/i
const PRESTIGE_NAME_3 =
  /\b(marseille|\bom\b|benfica|porto|sporting|roma|lazio|aston villa|newcastle|lyon|\bol\b|lens|monaco|lille|everton)\b/i

function kickoffMs(iso: string): number {
  const n = Date.parse(iso)
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|')
}

function hasClub(match: Match, clubId: string): boolean {
  return teamIsClub(match.home, clubId) || teamIsClub(match.away, clubId)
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

function isHeadlinePair(match: Match, editorial: TalkFootEditorialResolved): boolean {
  const key = pairKey(match.home.id, match.away.id)
  if (editorial.chocPairs.some(([x, y]) => pairKey(x, y) === key)) return true
  return HEADLINE_PAIRS.some(([x, y]) => pairKey(x, y) === key)
}

function involvesFavorite(match: Match, favoriteClubIds: string[]): boolean {
  if (!favoriteClubIds.length) return false
  return favoriteClubIds.some((id) => hasClub(match, id))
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
    (teamIsClub(match.home, a) && teamIsClub(match.away, b)) ||
    (teamIsClub(match.home, b) && teamIsClub(match.away, a))
  )
}

function prestigePoints(team: Match['home']): number {
  if (PRESTIGE_1.has(team.id) || PRESTIGE_NAME_1.test(`${team.name} ${team.shortName}`)) return 40
  if (PRESTIGE_2.has(team.id) || PRESTIGE_NAME_2.test(`${team.name} ${team.shortName}`)) return 25
  if (PRESTIGE_3.has(team.id) || PRESTIGE_NAME_3.test(`${team.name} ${team.shortName}`)) return 10
  return 0
}

function isKnownClub(team: Match['home']): boolean {
  return prestigePoints(team) > 0
}

function chocCompetitionBonus(competitionId: string): number {
  if (competitionId === 'ucl') return 20
  if (TOP_LEAGUE_IDS.has(competitionId)) return 10
  if (competitionId === 'uel') return 0
  if (competitionId === 'uecl') return -10
  return 0
}

const FRENCH_EUROPE_NAME =
  /\b(psg|paris saint|marseille|\bom\b|lyon|\bol\b|lille|lens|monaco|nice|rennes|strasbourg|nantes|toulouse|brest|auxerre|angers)\b/i

function isFrenchClubInEurope(team: Match['home']): boolean {
  if (isLigue1Club(team.id)) return true
  return FRENCH_EUROPE_NAME.test(`${team.name} ${team.shortName}`)
}

function isFrenchInEurope(match: Match): boolean {
  if (match.competition.id !== 'ucl' && match.competition.id !== 'uel' && match.competition.id !== 'uecl') {
    return false
  }
  return isFrenchClubInEurope(match.home) || isFrenchClubInEurope(match.away)
}

/** Choc = prestige des 2 clubs + compétition + derby. Pas de bonus club français / favori. */
export function chocScore(match: Match, editorial: TalkFootEditorialResolved): number {
  if (match.status === 'live') return 8_000
  let s = prestigePoints(match.home) + prestigePoints(match.away)
  s += chocCompetitionBonus(match.competition.id)
  if (isHeadlinePair(match, editorial) || isLigue1Choc(match, editorial)) s += 30
  return s
}

export function isChocPoster(match: Match, editorial: TalkFootEditorialResolved): boolean {
  if (isHeadlinePair(match, editorial) || isLigue1Choc(match, editorial)) {
    return isKnownClub(match.home) && isKnownClub(match.away)
  }
  return isKnownClub(match.home) && isKnownClub(match.away)
}

/** Score d’intérêt (48 h) pour le gros bloc. */
export function posterScore(
  match: Match,
  editorial: TalkFootEditorialResolved,
  favoriteClubIds: string[] = [],
  now: Date = new Date(),
): number {
  if (match.status === 'live') return 8_000
  let s = chocScore(match, editorial)
  if (hasClub(match, 'psg')) s += 25
  if (involvesFavorite(match, favoriteClubIds)) s += 40
  const factor = proximityFactor(parisDayOffset(match, now))
  if (factor <= 0) return s
  return s * factor
}

export function weekInterestScore(
  match: Match,
  editorial: TalkFootEditorialResolved,
  _favoriteClubIds: string[] = [],
): number {
  return chocScore(match, editorial)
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
  /** Clubs français en C1 / EL / C4, triés par date — semaines européennes seulement. */
  frenchInEurope: Match[]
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

function parisWeekdayShort(now: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: MATCH_DISPLAY_TIME_ZONE,
  }).format(now)
}

function pickEuropeMultiplex(dayMatches: Match[], dayKey: string, now: Date): TalkFootMultiplex | null {
  const wd = parisWeekdayShort(now)
  if (wd === 'Tue' || wd === 'Wed') return buildEuropeMultiplex(dayMatches, dayKey, 'ucl')
  if (wd === 'Thu') {
    return buildEuropeMultiplex(dayMatches, dayKey, 'uel') ?? buildEuropeMultiplex(dayMatches, dayKey, 'uecl')
  }
  return null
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
      name: competitionFullName(mux.competitionId, mux.title),
      shortName: competitionFullName(mux.competitionId, mux.title),
    },
    home: {
      id: mux.competitionId,
      name: competitionFullName(mux.competitionId, mux.title),
      shortName: competitionFullName(mux.competitionId, mux.title),
      colors: { primary: '#1d4ed8', secondary: '#fbbf24' },
    },
    away: {
      id: `${mux.competitionId}-soir`,
      name: 'Soirée',
      shortName: 'Soirée',
      colors: { primary: '#0f172a', secondary: '#e2e8f0' },
    },
    kickoffAt,
    status,
  }
}

function pickWeekChocs(
  weekPool: Match[],
  featuredId: string | undefined,
  editorial: TalkFootEditorialResolved,
  clubMatchId?: string,
): Match[] {
  return weekPool
    .filter((m) => m.id !== featuredId && m.id !== clubMatchId && isChocPoster(m, editorial))
    .sort((a, b) => {
      const ds = chocScore(b, editorial) - chocScore(a, editorial)
      if (ds !== 0) return ds
      return kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt)
    })
    .slice(0, 5)
}

function pickFrenchInEurope(weekPool: Match[], featuredId: string | undefined): Match[] {
  const europeWeek = weekPool.some(
    (m) => m.competition.id === 'ucl' || m.competition.id === 'uel' || m.competition.id === 'uecl',
  )
  if (!europeWeek) return []
  return weekPool
    .filter((m) => m.id !== featuredId && isFrenchInEurope(m))
    .sort((a, b) => kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt))
    .slice(0, 5)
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
  const multiplex = pickEuropeMultiplex(dayMatches, today, now)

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
    (m) => m.status !== 'finished' && involvesFavorite(m, favoriteClubIds),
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

  const clubAnchorIds = [...new Set(favoriteClubIds)]
  const clubPool = [...weekPool]
    .filter((m) => clubAnchorIds.some((id) => hasClub(m, id)))
    .sort((a, b) => kickoffMs(a.kickoffAt) - kickoffMs(b.kickoffAt))
  const clubMatch =
    clubPool.find((m) => m.id !== featured?.id) ?? clubPool[0] ?? null

  const weekChocs = pickWeekChocs(weekPool, featured?.id, ed, clubMatch?.id)
  const frenchInEurope = pickFrenchInEurope(weekPool, featured?.id)

  const alsoTonight = weekChocs.slice(0, 5)

  return { featured, clubMatch, weekMatch, weekChocs, frenchInEurope, alsoTonight, multiplex }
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
      const payload = JSON.stringify(unique)
      sessionStorage.setItem(FEATURED_MATCH_IDS_KEY, payload)
      sessionStorage.setItem(FEATURED_MATCH_STORAGE_KEY, unique[0]!)
      localStorage.setItem(FEATURED_MATCH_IDS_KEY, payload)
      localStorage.setItem(FEATURED_MATCH_STORAGE_KEY, unique[0]!)
    } else {
      sessionStorage.removeItem(FEATURED_MATCH_IDS_KEY)
      sessionStorage.removeItem(FEATURED_MATCH_STORAGE_KEY)
      localStorage.removeItem(FEATURED_MATCH_IDS_KEY)
      localStorage.removeItem(FEATURED_MATCH_STORAGE_KEY)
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

function parseFeaturedIds(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string')
  } catch {
    /* ignore */
  }
  return []
}

function rememberedFeaturedIds(): string[] {
  try {
    const fromSession = parseFeaturedIds(sessionStorage.getItem(FEATURED_MATCH_IDS_KEY))
    if (fromSession.length) return fromSession
    const fromLocal = parseFeaturedIds(localStorage.getItem(FEATURED_MATCH_IDS_KEY))
    if (fromLocal.length) return fromLocal
    const one =
      sessionStorage.getItem(FEATURED_MATCH_STORAGE_KEY) ?? localStorage.getItem(FEATURED_MATCH_STORAGE_KEY)
    return one ? [one] : []
  } catch {
    return []
  }
}

function isEditorialForcedMatch(match: Match, now: Date): boolean {
  const ed = readTalkFootEditorial()
  const days = [matchCalendarDayKeyParis(now), matchCalendarDayKeyParis(match.kickoffAt)]
  for (const d of [...new Set(days)]) {
    if (ed.forceByDay[d] === match.id) return true
    const pair = ed.forcePairByDay[d]
    if (pair && matchHasClubPair(match, pair[0], pair[1])) return true
  }
  return false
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
  self?: Match | null,
): boolean {
  if (rememberedFeaturedIds().includes(matchId)) return true
  const m = self ?? matches.find((x) => x.id === matchId) ?? null
  if (m && isEditorialForcedMatch(m, now)) {
    if (!rememberedFeaturedIds().includes(matchId)) {
      rememberTalkFootFeaturedIds([matchId, ...rememberedFeaturedIds()])
    }
    return true
  }
  if (!matches.length) return false
  const board = pickTalkFootHomeBoard(matches, now, readTalkFootEditorial(), favoriteClubIds)
  if (board.featured?.id === matchId) return true
  if (board.clubMatch?.id === matchId) return true
  if (board.weekChocs.some((m) => m.id === matchId)) return true
  if (board.frenchInEurope.some((m) => m.id === matchId)) return true
  if (board.weekMatch?.id === matchId) return true
  if (board.multiplex?.id === matchId) return true
  return false
}
