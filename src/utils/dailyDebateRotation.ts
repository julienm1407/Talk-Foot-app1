import type { Debate } from '../data/debates'
import type { Match } from '../types/match'
import { hubTeamLabel } from './teamCardLabel'
import { parisWallClock, toParisDayKey } from './dailyTokenBonus'
import { matchCalendarDayKeyParis } from './time'
import { readHomeDebateOverride } from './debateEditorialStore'

function dailySeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function pickDailyDebateOfTheDay(
  ranked: Debate[],
  dayKey = toParisDayKey(),
): Debate | null {
  if (!ranked.length) return null
  const idx = dailySeed(`debate-day:${dayKey}`) % ranked.length
  return ranked[idx] ?? null
}

function debateTokens(d: Debate): string {
  return `${d.title} ${d.excerpt}`.toLowerCase()
}

function sideKeys(team: Match['home']): string[] {
  return [team.name, team.shortName, team.id]
    .map((s) => s.replace(/\s+/g, ' ').trim().toLowerCase())
    .filter((s) => s.length >= 3)
}

export function debateIsAboutMatch(d: Debate, match: Match): boolean {
  const blob = debateTokens(d)
  return sideKeys(match.home).some((k) => blob.includes(k)) && sideKeys(match.away).some((k) => blob.includes(k))
}

function parisDayOffset(match: Match, now: Date): number {
  const today = matchCalendarDayKeyParis(now)
  const day = matchCalendarDayKeyParis(match.kickoffAt)
  const a = Date.parse(`${today}T12:00:00+01:00`)
  const b = Date.parse(`${day}T12:00:00+01:00`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 99
  return Math.round((b - a) / 86_400_000)
}

function weekdayFr(iso: string): string {
  const w = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }).format(
    new Date(iso),
  )
  return w
}

function whenForMatch(match: Match, now: Date): { when: string; whenCap: string } {
  if (match.status === 'live') return { when: 'là', whenCap: 'Là' }
  const offset = parisDayOffset(match, now)
  if (offset <= 0) {
    const hour = parisWallClock(new Date(match.kickoffAt)).hour
    if (hour < 12) return { when: 'ce matin', whenCap: 'Ce matin' }
    if (hour < 17) return { when: 'cet après-midi', whenCap: 'Cet après-midi' }
    if (hour < 19) return { when: 'en fin d’après-midi', whenCap: 'En fin d’après-midi' }
    return { when: 'ce soir', whenCap: 'Ce soir' }
  }
  if (offset === 1) return { when: 'demain', whenCap: 'Demain' }
  const day = weekdayFr(match.kickoffAt)
  if (offset <= 6 && (day === 'samedi' || day === 'dimanche')) {
    return { when: 'ce week-end', whenCap: 'Ce week-end' }
  }
  return { when: day, whenCap: day.charAt(0).toUpperCase() + day.slice(1) }
}

function competitionHint(match: Match): string {
  const n = match.competition.name || match.competition.shortName
  return n
}

/** Débat calé sur l’affiche — moment réel, types variés, sans fait inventé. */
export function featuredMatchNightDebate(match: Match, now: Date = new Date()): Debate {
  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const { when, whenCap } = whenForMatch(match, now)
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const comp = competitionHint(match)
  const angles = live
    ? [
        `${home} – ${away} : qui tient le match ?`,
        `En ce moment : ${home} ou ${away} ?`,
        `L’homme du match côté ${home} ou ${away} ?`,
      ]
    : finished
      ? [
          `${home} – ${away} : l’homme du match ?`,
          `Le coach a-t-il eu raison sur ${home} – ${away} ?`,
          `${home} – ${away} : le tournant du match ?`,
        ]
      : [
          `${home} – ${away} : qui gagne ${when} ?`,
          `${home} peut-il gagner face à ${away} ${when} ?`,
          `Quel onze pour ${home} face à ${away} ?`,
          `${home} ou ${away} : qui a le plus d’arguments en ${comp} ?`,
          `${whenCap}, ${home} reçoit ${away} : ton vainqueur ?`,
          `Ton onze de légende pour ${home} ?`,
        ]
  const title = angles[dailySeed(`motd-debate:${match.id}:${matchCalendarDayKeyParis(now)}`) % angles.length] ?? angles[0]!
  return {
    id: `d-motd-${match.id}`,
    title,
    excerpt: `${comp} · ${home} – ${away}. ${whenCap}.`,
    accent: match.home.colors.primary || '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
  }
}

function adminPinnedDebate(): Debate | null {
  const o = typeof window === 'undefined' ? null : readHomeDebateOverride()
  if (!o?.pinned || !o.title) return null
  return {
    id: 'd-admin-pin',
    title: o.title,
    excerpt: o.excerpt || 'Débat du jour',
    accent: '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
  }
}

export function pickHomeDebatesOfTheDay(
  ranked: Debate[],
  board: { featured?: Match | null; clubMatch?: Match | null; weekChocs?: Match[] },
  dayKey = toParisDayKey(),
  now: Date = new Date(),
): Debate[] {
  const out: Debate[] = []
  const pinned = adminPinnedDebate()
  if (pinned) out.push(pinned)
  const matches: Match[] = []
  if (board.featured && (board.featured.status === 'upcoming' || board.featured.status === 'live')) {
    matches.push(board.featured)
  }
  if (board.clubMatch && board.clubMatch.id !== board.featured?.id) matches.push(board.clubMatch)
  for (const m of board.weekChocs ?? []) {
    if (m.id === board.featured?.id || m.id === board.clubMatch?.id) continue
    matches.push(m)
  }
  for (const m of matches) {
    if (out.length >= 3) break
    const d = featuredMatchNightDebate(m, now)
    if (out.some((x) => x.id === d.id)) continue
    out.push(d)
  }
  if (!out.length) {
    const fallback = pickDailyDebateOfTheDay(ranked, dayKey)
    if (fallback) out.push(fallback)
  }
  return out.slice(0, 3)
}

/** Match du jour : débat généré sur cette affiche, sinon rotation du catalogue. */
export function pickHomeDebateOfTheDay(
  ranked: Debate[],
  featuredMatch: Match | null | undefined,
  dayKey = toParisDayKey(),
): Debate | null {
  return pickHomeDebatesOfTheDay(ranked, { featured: featuredMatch ?? null }, dayKey)[0] ?? null
}

export function pickDailyTrendingDebates(
  ranked: Debate[],
  debateOfTheDay: Debate | null,
  topN: number,
  dayKey = toParisDayKey(),
): Debate[] {
  const pool = debateOfTheDay ? ranked.filter((d) => d.id !== debateOfTheDay.id) : [...ranked]
  if (!pool.length) return []
  const start = dailySeed(`debate-trend:${dayKey}`) % pool.length
  const limit = Math.min(topN, pool.length)
  const out: Debate[] = []
  for (let i = 0; i < limit; i++) {
    out.push(pool[(start + i) % pool.length]!)
  }
  return out
}
