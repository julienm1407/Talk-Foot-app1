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

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|')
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

export function mergeCoupeDeFrance32es(existing: Match[], now = new Date()): Match[] {
  const manual = coupeDeFrance32esMatches(now)
  const keys = new Set(
    existing
      .filter((m) => m.competition.id === 'cdf')
      .map((m) => pairKey(m.home.id, m.away.id)),
  )
  const extra = manual.filter((m) => !keys.has(pairKey(m.home.id, m.away.id)))
  if (!extra.length) return existing
  return [...existing, ...extra].sort(
    (a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt),
  )
}
