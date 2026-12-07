import type { Debate } from '../data/debates'
import { DEBATE_QUESTION_BANK } from '../data/debateQuestionBank'
import type { Match } from '../types/match'
import { teamIsClub } from './clubIdentity'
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

const WINNER_STYLE_RE =
  /qui gagne|peut-il (gagner|battre)|ton vainqueur|qui a le plus d[’']arguments|qui tient le match|en ce moment\s*:/i

export function debateLooksLikeProno(title: string, excerpt = ''): boolean {
  return WINNER_STYLE_RE.test(`${title} ${excerpt}`)
}

export function debateIsArchived(d: Debate, now = Date.now()): boolean {
  const blob = `${d.title} ${d.excerpt}`.toLowerCase()
  if (/\b(mondial|coupe du monde|cdm 2026|transfert)\b/.test(blob)) return true
  if (d.createdAt) {
    const t = Date.parse(d.createdAt)
    if (Number.isFinite(t) && now - t > 30 * 86_400_000 && (d.messagesCount ?? 0) === 0) return true
  }
  return false
}

export function listBankDebates(): Debate[] {
  return DEBATE_QUESTION_BANK.map((_, i) => bankDebate(i))
}

function bankDebate(index: number): Debate {
  const item = DEBATE_QUESTION_BANK[index % DEBATE_QUESTION_BANK.length]!
  return {
    id: `d-${item.id}`,
    title: item.title,
    excerpt: item.excerpt,
    accent: item.category === 'fun' ? '#f59e0b' : item.category === 'actu' ? '#0ea5e9' : '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: false,
    choices: [...item.choices],
  }
}

export function pickDailyDebateOfTheDay(
  ranked: Debate[],
  dayKey = toParisDayKey(),
): Debate | null {
  const pool = ranked.filter((d) => !debateLooksLikeProno(d.title, d.excerpt))
  if (pool.length) {
    const idx = dailySeed(`debate-day:${dayKey}`) % pool.length
    return pool[idx] ?? null
  }
  return bankDebate(dailySeed(`debate-bank:${dayKey}`))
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

type MatchAngle = { title: string; choices: [string, string] | [string, string, string] }

/** Débat calé sur l’affiche — opinion (compo, joueur, tactique, enjeu), jamais le vainqueur. */
export function featuredMatchNightDebate(match: Match, now: Date = new Date()): Debate {
  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const { whenCap } = whenForMatch(match, now)
  const live = match.status === 'live'
  const finished = match.status === 'finished'
  const villaPsg =
    (teamIsClub(match.home, 'avl') && teamIsClub(match.away, 'psg')) ||
    (teamIsClub(match.home, 'psg') && teamIsClub(match.away, 'avl'))
  if (villaPsg && !finished) {
    return {
      id: `d-motd-${match.id}`,
      title: 'Sans Doué ni Kvara, le PSG peut-il faire mal à Villa Park ?',
      excerpt: '',
      accent: match.home.colors.primary || '#e11d48',
      messagesCount: 0,
      participantsCount: 0,
      previewMessages: [],
      featured: true,
      choices: ['Oui facile', 'Ça va être dur', 'Non'],
      matchId: match.id,
    }
  }
  const angles: MatchAngle[] = live
    ? [
        {
          title: `${home} – ${away} : le match se joue où ?`,
          choices: ['Milieu', 'Ailes', 'Surface'],
        },
        {
          title: `Là, qui impressionne le plus dans le onze ?`,
          choices: [`Bloc ${home}`, `Bloc ${away}`, 'Les rentrants'],
        },
        {
          title: `${home} – ${away} : le coach doit-il accélérer ou calmer ?`,
          choices: ['Accélérer', 'Tenir', 'Changer le système'],
        },
      ]
    : finished
      ? [
          {
            title: `${home} – ${away} : le tournant, c’était quoi ?`,
            choices: ['Un changement', 'Un duel', 'L’intensité'],
          },
          {
            title: `Le coach a-t-il eu raison sur ${home} – ${away} ?`,
            choices: ['Oui', 'Non', 'À moitié'],
          },
          {
            title: `${home} – ${away} : l’homme du match, quel secteur ?`,
            choices: ['Gardien / défense', 'Milieu', 'Attaque'],
          },
        ]
      : [
          {
            title: `Quel onze pour ${home} face à ${away} ?`,
            choices: ['4-3-3', '4-4-2', '3-5-2'],
          },
          {
            title: `${whenCap}, ${home}–${away} : le plus gros levier ?`,
            choices: ['Les ailes', 'Le milieu', 'Les duels'],
          },
          {
            title: `${home} face à ${away} : on aligne qui à gauche ?`,
            choices: ['Le titulaire', 'Le jeune', 'Un milieu décalé'],
          },
        ]
  const pick = angles[dailySeed(`motd-debate:${match.id}:${matchCalendarDayKeyParis(now)}`) % angles.length] ?? angles[0]!
  return {
    id: `d-motd-${match.id}`,
    title: pick.title,
    excerpt: `${home} reçoit ${away} ${whenForMatch(match, now).when}.`,
    accent: match.home.colors.primary || '#e11d48',
    messagesCount: 0,
    participantsCount: 0,
    previewMessages: [],
    featured: true,
    choices: [...pick.choices],
    matchId: match.id,
  }
}

function adminPinnedDebate(dayKey: string): Debate | null {
  const o = typeof window === 'undefined' ? null : readHomeDebateOverride(dayKey)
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
    choices: o.choices && o.choices.length >= 2 ? o.choices : undefined,
  }
}

function fillFromBank(out: Debate[], dayKey: string, need: number): void {
  if (need <= 0) return
  const start = dailySeed(`debate-bank:${dayKey}`) % DEBATE_QUESTION_BANK.length
  for (let i = 0; i < DEBATE_QUESTION_BANK.length && out.length < need; i++) {
    const d = bankDebate(start + i)
    if (out.some((x) => x.id === d.id || x.title === d.title)) continue
    out.push({ ...d, featured: out.length === 0 })
  }
}

export function pickHomeDebatesOfTheDay(
  ranked: Debate[],
  board: { featured?: Match | null; clubMatch?: Match | null; weekChocs?: Match[] },
  dayKey = toParisDayKey(),
  now: Date = new Date(),
): Debate[] {
  const out: Debate[] = []
  const pinned = adminPinnedDebate(dayKey)
  if (pinned) out.push(pinned)
  const featured = board.featured
  const bigNight = featured && (featured.status === 'upcoming' || featured.status === 'live')
  if (bigNight && !out.length) {
    out.push(featuredMatchNightDebate(featured, now))
  }
  fillFromBank(out, dayKey, 3)
  if (!out.length) {
    const fallback = pickDailyDebateOfTheDay(ranked, dayKey)
    if (fallback) out.push(fallback)
  }
  return out.slice(0, 3).map((d, i) => ({ ...d, featured: i === 0 }))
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
  const pool = (debateOfTheDay ? ranked.filter((d) => d.id !== debateOfTheDay.id) : [...ranked]).filter(
    (d) => !debateLooksLikeProno(d.title, d.excerpt),
  )
  if (!pool.length) return []
  const start = dailySeed(`debate-trend:${dayKey}`) % pool.length
  const limit = Math.min(topN, pool.length)
  const out: Debate[] = []
  for (let i = 0; i < limit; i++) {
    out.push(pool[(start + i) % pool.length]!)
  }
  return out
}
