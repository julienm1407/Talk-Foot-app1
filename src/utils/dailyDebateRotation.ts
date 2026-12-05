import type { Debate } from '../data/debates'
import type { Match } from '../types/match'
import { hubTeamLabel } from './teamCardLabel'
import { parisWallClock, toParisDayKey } from './dailyTokenBonus'

/** Hash déterministe (FNV-1a) — même entrée → même index pour la journée. */
function dailySeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Débat mis en avant — rotation parmi le classement activité, renouvelé chaque jour (Paris). */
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

type KickoffSlot = 'live' | 'morning' | 'afternoon' | 'lateAfternoon' | 'evening'

function kickoffSlot(match: Match): KickoffSlot {
  if (match.status === 'live') return 'live'
  const hour = parisWallClock(new Date(match.kickoffAt)).hour
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  if (hour < 19) return 'lateAfternoon'
  return 'evening'
}

function kickoffCopy(slot: KickoffSlot): { when: string; whenCap: string; choc: string } {
  if (slot === 'live') {
    return { when: 'là', whenCap: 'Là', choc: 'Le match en cours' }
  }
  if (slot === 'morning') {
    return { when: 'ce matin', whenCap: 'Ce matin', choc: 'L’affiche de ce matin' }
  }
  if (slot === 'afternoon') {
    return { when: 'cet après-midi', whenCap: 'Cet après-midi', choc: 'Le choc de cet après-midi' }
  }
  if (slot === 'lateAfternoon') {
    return {
      when: 'en fin d’après-midi',
      whenCap: 'En fin d’après-midi',
      choc: 'L’affiche de fin d’après-midi',
    }
  }
  return { when: 'ce soir', whenCap: 'Ce soir', choc: 'Le choc du soir' }
}

/** Débat calé sur le match mis en avant — horaire réel, sans outsider inventé. */
export function featuredMatchNightDebate(match: Match): Debate {
  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const { when, whenCap, choc } = kickoffCopy(kickoffSlot(match))
  const live = match.status === 'live'
  const angles = live
    ? [`${home} – ${away} : qui tient le match ?`, `En ce moment : ${home} ou ${away} ?`]
    : [
        `${home} – ${away} : qui gagne ${when} ?`,
        `${home} à domicile face à ${away} : qui l’emporte ${when} ?`,
        `Affiche ${home} – ${away} ${when} : ton vainqueur ?`,
        `${whenCap}, c’est ${home} ou ${away} ?`,
      ]
  const title = angles[dailySeed(`motd-debate:${match.id}`) % angles.length] ?? angles[0]!
  return {
    id: `d-motd-${match.id}`,
    title,
    excerpt: `${choc} : ${home} reçoit ${away}. Qui l’emporte ?`,
    accent: match.home.colors.primary || '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
  }
}

/** Match du jour : débat généré sur cette affiche, sinon rotation du catalogue. */
export function pickHomeDebateOfTheDay(
  ranked: Debate[],
  featuredMatch: Match | null | undefined,
  dayKey = toParisDayKey(),
): Debate | null {
  if (featuredMatch && (featuredMatch.status === 'upcoming' || featuredMatch.status === 'live')) {
    return featuredMatchNightDebate(featuredMatch)
  }
  return pickDailyDebateOfTheDay(ranked, dayKey)
}

/** Top débats affichés sur l’accueil — fenêtre glissante décalée chaque jour. */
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
