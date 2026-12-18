import type { Match, Team } from '../types/match'
import { teams } from './teams'

const CDF = { id: 'cdf', name: 'Coupe de France', shortName: 'CDF' } as const

const byId = new Map<string, Team>()
for (const list of Object.values(teams)) {
  for (const t of list) byId.set(t.id, t)
}

function t(id: string, name: string, shortName: string): Team {
  return (
    byId.get(id) ?? {
      id,
      name,
      shortName,
      colors: { primary: '#1e3a5f', secondary: '#38bdf8' },
    }
  )
}

/** 32es 2026-27 — saisie manuelle (le fournisseur n’a souvent pas les amateurs). */
const ROWS: Array<[string, string, string, string, string, string, string]> = [
  // kickoff Paris ISO, homeId, homeName, homeShort, awayId, awayName, awayShort
  ['2026-12-18T20:45:00+01:00', 'oberlauterbach', 'US Oberlauterbach', 'Oberlauterbach', 'strasbourg', 'RC Strasbourg', 'Strasbourg'],
  ['2026-12-18T20:45:00+01:00', 'versailles', 'FC Versailles', 'Versailles', 'nantes', 'FC Nantes', 'Nantes'],
  ['2026-12-18T20:45:00+01:00', 'bayonne', 'Aviron Bayonnais', 'Bayonne', 'angers', 'Angers SCO', 'Angers'],
  ['2026-12-18T20:45:00+01:00', 'stadbordelais', 'Stade Bordelais', 'St. Bordelais', 'lorient', 'FC Lorient', 'Lorient'],
  ['2026-12-18T20:45:00+01:00', 'clermont', 'Clermont Foot', 'Clermont', 'redstar', 'Red Star FC', 'Red Star'],
  ['2026-12-18T20:45:00+01:00', 'nice', 'OGC Nice', 'Nice', 'toulouse', 'Toulouse FC', 'Toulouse'],
  ['2026-12-18T21:00:00+01:00', 'pontarlier', 'CA Pontarlier', 'Pontarlier', 'stetienne', 'AS Saint-Étienne', 'Saint-Étienne'],
  ['2026-12-19T13:00:00+01:00', 'ulis', 'ULIS CO', 'Ulis', 'stouen', "Saint-Ouen-l'Aumône", "St-Ouen"],
  ['2026-12-19T15:30:00+01:00', 'chambly', 'Chambly Oise FC', 'Chambly', 'epinal', 'SAS Épinal', 'Épinal'],
  ['2026-12-19T15:30:00+01:00', 'reims', 'Stade de Reims', 'Reims', 'rouen', 'FC Rouen', 'Rouen'],
  ['2026-12-19T15:30:00+01:00', 'montpellier', 'Montpellier HSC', 'Montpellier', 'tamponnaise', 'La Tamponnaise', 'Tamponnaise'],
  ['2026-12-19T15:30:00+01:00', 'nimes', 'Nîmes Olympique', 'Nîmes', 'cannes', 'AS Cannes', 'Cannes'],
  ['2026-12-19T15:30:00+01:00', 'limonest', 'FC Limonest', 'Limonest', 'annecy', 'FC Annecy', 'Annecy'],
  ['2026-12-19T15:30:00+01:00', 'stpryve', 'St-Pryvé St-Hilaire', 'St-Pryvé', 'orleans', 'US Orléans', 'Orléans'],
  ['2026-12-19T18:00:00+01:00', 'lannion', 'Lannion FC', 'Lannion', 'lemans', 'Le Mans FC', 'Le Mans'],
  ['2026-12-19T18:00:00+01:00', 'cosne', 'Cosne UCS', 'Cosne', 'auxerre', 'AJ Auxerre', 'Auxerre'],
  ['2026-12-19T18:00:00+01:00', 'stpauljarez', 'FC Saint-Paul-en-Jarez', 'St-Paul-Jarez', 'troyes', 'ES Troyes AC', 'Troyes'],
  ['2026-12-19T18:00:00+01:00', 'chateaubriant', 'Voltigeurs Châteaubriant', 'Châteaubriant', 'brest', 'Stade Brestois', 'Brest'],
  ['2026-12-19T18:00:00+01:00', 'racingclubfrance', 'Racing Club France', 'Racing', 'lehavre', 'Le Havre AC', 'Le Havre'],
  ['2026-12-19T21:00:00+01:00', 'milizac', 'La Saint-Pierre de Milizac', 'Milizac', 'psg', 'Paris Saint-Germain', 'PSG'],
  ['2026-12-20T14:45:00+01:00', 'castanet', 'US Castanet', 'Castanet', 'om', 'Olympique de Marseille', 'OM'],
  ['2026-12-20T14:45:00+01:00', 'sable', 'Sablé-sur-Sarthe FC', 'Sablé', 'rennes', 'Stade Rennais', 'Rennes'],
  ['2026-12-20T14:45:00+01:00', 'lyon', 'Olympique Lyonnais', 'OL', 'nancy', 'AS Nancy-Lorraine', 'Nancy'],
  ['2026-12-20T14:45:00+01:00', 'valenciennes', 'Valenciennes FC', 'VAFC', 'lille', 'Lille OSC', 'Lille'],
  ['2026-12-20T14:45:00+01:00', 'parisfc', 'Paris FC', 'Paris FC', 'sochaux', 'FC Sochaux', 'Sochaux'],
  ['2026-12-20T17:30:00+01:00', 'riviera', 'Riviera FC', 'Riviera', 'monaco', 'AS Monaco', 'Monaco'],
  ['2026-12-20T17:30:00+01:00', 'fleury', 'FC Fleury 91', 'Fleury', 'concarneau', 'US Concarneau', 'Concarneau'],
  ['2026-12-20T17:30:00+01:00', 'thaon', 'ES Thaon', 'Thaon', 'quevilly', 'Quevilly Rouen', 'QRM'],
  ['2026-12-20T17:30:00+01:00', 'endoume', 'USM Endoume', 'Endoume', 'bourg', 'Bourg-en-Bresse', 'FBBP'],
  ['2026-12-20T17:30:00+01:00', 'saintomer', 'US Pays de Saint-Omer', 'St-Omer', 'besancon', 'Racing Besançon', 'Besançon'],
  ['2026-12-20T17:30:00+01:00', 'bressuire', 'FC Bressuire', 'Bressuire', 'anglet', "Les Genêts d'Anglet", 'Anglet'],
  ['2026-12-20T17:30:00+01:00', 'lens', 'RC Lens', 'Lens', 'reipertswiller', 'US Reipertswiller', 'Reipertswiller'],
]

const STOP = new Set([
  'fc', 'us', 'usm', 'as', 'sc', 'rc', 'ac', 'ogc', 'co', 'de', 'du', 'des', 'la', 'le', 'les',
  'club', 'foot', 'football', 'stade', 'sporting', 'olympique', 'olympic', 'the', 'and', 'et',
])

/** Écart max entre une saisie manuelle et la fixture SportMonks du même match. */
const KICKOFF_WINDOW_MS = 48 * 60 * 60 * 1000

function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function nameTokens(s: string): string[] {
  return fold(s)
    .replace(/['’]/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOP.has(token))
}

function namesClose(a: string, b: string): boolean {
  const left = nameTokens(a)
  const right = nameTokens(b)
  if (!left.length || !right.length) return false
  for (const x of left) {
    for (const y of right) {
      if (x === y) return true
      let shared = 0
      const n = Math.min(x.length, y.length)
      while (shared < n && x[shared] === y[shared]) shared += 1
      if (shared >= 4) return true
    }
  }
  return false
}

function teamText(team: { name: string; shortName?: string }): string {
  return `${team.name} ${team.shortName ?? ''}`
}

function isManualCdf(match: Match): boolean {
  return match.id.startsWith('m-cdf-') || (match.competition.id === 'cdf' && match.provider !== 'sportmonks')
}

/** Même coupe, coup d’envoi proche, et les deux équipes (noms proches, dans un sens ou l’autre). */
export function cdfFixturesCorrespond(a: Match, b: Match): boolean {
  if (a.competition.id !== 'cdf' || b.competition.id !== 'cdf') return false
  const da = Date.parse(a.kickoffAt)
  const db = Date.parse(b.kickoffAt)
  if (!Number.isFinite(da) || !Number.isFinite(db)) return false
  if (Math.abs(da - db) > KICKOFF_WINDOW_MS) return false
  const direct = namesClose(teamText(a.home), teamText(b.home)) && namesClose(teamText(a.away), teamText(b.away))
  const swap = namesClose(teamText(a.home), teamText(b.away)) && namesClose(teamText(a.away), teamText(b.home))
  return direct || swap
}

export function coupeDeFrance32esMatches(now = new Date()): Match[] {
  return ROWS.map(([kickoffAt, hid, hname, hshort, aid, aname, ashort]) => {
    const kick = Date.parse(kickoffAt)
    const status: Match['status'] =
      Number.isFinite(kick) && now.getTime() > kick + 2 * 60 * 60 * 1000 ? 'finished' : 'upcoming'
    return {
      id: `m-cdf-${hid}-${aid}`,
      competition: { ...CDF },
      home: t(hid, hname, hshort),
      away: t(aid, aname, ashort),
      kickoffAt,
      status,
      provider: 'demo' as const,
      roundName: '32es de finale',
      stageName: 'Coupe de France',
    }
  })
}

/**
 * Tribune manuelle → tribune SportMonks déjà partagée.
 * À garder aligné avec supabase/migrations/20261218120000_cdf_manual_tribune_aliases.sql
 */
export const CDF_MANUAL_CHANNEL_ALIASES: Readonly<Record<string, string>> = {
  'm-cdf-oberlauterbach-strasbourg': 'm-sm-19912745',
  'm-cdf-versailles-nantes': 'm-sm-19912752',
  'm-cdf-bayonne-angers': 'm-sm-19912727',
  'm-cdf-stadbordelais-lorient': 'm-sm-19912749',
  'm-cdf-clermont-redstar': 'm-sm-19912733',
  'm-cdf-nice-toulouse': 'm-sm-19912744',
  'm-cdf-pontarlier-stetienne': 'm-sm-19912736',
  'm-cdf-ulis-stouen': 'm-sm-19912753',
  'm-cdf-chambly-epinal': 'm-sm-19912739',
  'm-cdf-reims-rouen': 'm-sm-19912729',
  'm-cdf-montpellier-tamponnaise': 'm-sm-19912725',
  'm-cdf-nimes-cannes': 'm-sm-19912734',
  'm-cdf-limonest-annecy': 'm-sm-19912732',
  'm-cdf-stpryve-orleans': 'm-sm-19912751',
  'm-cdf-lannion-lemans': 'm-sm-19912737',
  'm-cdf-cosne-auxerre': 'm-sm-19912740',
  'm-cdf-stpauljarez-troyes': 'm-sm-19912722',
  'm-cdf-chateaubriant-brest': 'm-sm-19912742',
  'm-cdf-racingclubfrance-lehavre': 'm-sm-19912723',
  'm-cdf-milizac-psg': 'm-sm-19912743',
  'm-cdf-castanet-om': 'm-sm-19912747',
  'm-cdf-sable-rennes': 'm-sm-19912724',
  'm-cdf-lyon-nancy': 'm-sm-19912726',
  'm-cdf-valenciennes-lille': 'm-sm-19912748',
  'm-cdf-parisfc-sochaux': 'm-sm-19912741',
  'm-cdf-riviera-monaco': 'm-sm-19912728',
  'm-cdf-fleury-concarneau': 'm-sm-19912746',
  'm-cdf-thaon-quevilly': 'm-sm-19912738',
  'm-cdf-endoume-bourg': 'm-sm-19912730',
  'm-cdf-saintomer-besancon': 'm-sm-19912735',
  'm-cdf-bressuire-anglet': 'm-sm-19912731',
  'm-cdf-lens-reipertswiller': 'm-sm-19912750',
}

export function cdfManualChannelTarget(matchId: string | undefined | null): string | null {
  const id = matchId?.trim()
  if (!id) return null
  return CDF_MANUAL_CHANNEL_ALIASES[id] ?? null
}

export function mergeCoupeDeFrance32es(existing: Match[], now = new Date()): Match[] {
  const sportMonks = existing.filter((m) => m.competition.id === 'cdf' && !isManualCdf(m))
  const kept = existing.filter((m) => {
    if (!isManualCdf(m)) return true
    return !sportMonks.some((sm) => cdfFixturesCorrespond(m, sm))
  })
  const manual = coupeDeFrance32esMatches(now)
  const extra = manual.filter(
    (m) => !kept.some((k) => k.id === m.id || (k.competition.id === 'cdf' && cdfFixturesCorrespond(m, k))),
  )
  const merged = extra.length ? [...kept, ...extra] : kept
  return merged.sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
}
