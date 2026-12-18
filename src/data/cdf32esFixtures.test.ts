import assert from 'node:assert/strict'
import test from 'node:test'
import type { Match } from '../types/match'
import {
  CDF_MANUAL_CHANNEL_ALIASES,
  cdfFixturesCorrespond,
  coupeDeFrance32esMatches,
  mergeCoupeDeFrance32es,
} from './cdf32esFixtures'
import { formatCompetitionRoundLabel } from '../utils/competitionRoundLabel'
import { translateSportMonksPhaseLabel } from '../utils/sportMonksRoundFr'
import { hubTeamLabel, shortNameFromApiTeamName } from '../utils/teamCardLabel'
import { SPORTMONKS_TEAM_LOGO_OVERRIDE_BY_ID } from './sportMonksTeamLogoOverrides'

const CDF = { id: 'cdf', name: 'Coupe de France', shortName: 'CDF' }

function sm(id: number, home: string, away: string, kickoffAt: string): Match {
  const team = (name: string) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12),
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    colors: { primary: '#111', secondary: '#eee' },
  })
  return {
    id: `m-sm-${id}`,
    competition: CDF,
    home: team(home),
    away: team(away),
    kickoffAt,
    status: 'upcoming',
    provider: 'sportmonks',
    roundName: '32nd Finals',
    stageName: '32nd Finals',
  }
}

const SPORTMONKS_32ES: Match[] = [
  sm(19912729, 'Reims', 'Rouen', '2026-12-18T17:00:00Z'),
  sm(19912734, 'Nîmes', 'Cannes', '2026-12-18T17:00:00Z'),
  sm(19912744, 'Nice', 'Toulouse', '2026-12-18T17:00:00Z'),
  sm(19912727, 'Aviron Bayonnais', 'Angers SCO', '2026-12-18T19:45:00Z'),
  sm(19912733, 'Clermont', 'Red Star', '2026-12-18T19:45:00Z'),
  sm(19912745, 'Oberlauterbach', 'Strasbourg', '2026-12-18T19:45:00Z'),
  sm(19912749, 'Stade Bordelais', 'Lorient', '2026-12-18T19:45:00Z'),
  sm(19912752, 'Versailles', 'Nantes', '2026-12-18T19:45:00Z'),
  sm(19912736, 'Pontarlier', 'Saint-Étienne', '2026-12-18T20:00:00Z'),
  sm(19912753, "Les Ulis", "St Ouen l'Aumône", '2026-12-19T12:00:00Z'),
  sm(19912725, 'Montpellier', 'Stade Tamponnaise', '2026-12-19T14:30:00Z'),
  sm(19912732, 'Limonest', 'Annecy', '2026-12-19T14:30:00Z'),
  sm(19912738, 'Thaon', 'Quevilly Rouen', '2026-12-19T14:30:00Z'),
  sm(19912739, 'Chambly', 'Épinal', '2026-12-19T14:30:00Z'),
  sm(19912751, 'St-Pryvé St-Hilaire', 'Orléans', '2026-12-19T14:30:00Z'),
  sm(19912722, 'St Paul en Jarez', 'Troyes', '2026-12-19T17:00:00Z'),
  sm(19912723, 'Racing Colombes 92', 'Le Havre', '2026-12-19T17:00:00Z'),
  sm(19912737, 'Lannion', 'Le Mans', '2026-12-19T17:00:00Z'),
  sm(19912740, 'Union Cosnoise', 'Auxerre', '2026-12-19T17:00:00Z'),
  sm(19912742, 'Chateaubriant Voltigeurs', 'Brest', '2026-12-19T17:00:00Z'),
  sm(19912743, 'Saint-Pierre Milizac', 'Paris Saint Germain', '2026-12-19T20:00:00Z'),
  sm(19912724, 'Sablé', 'Rennes', '2026-12-20T13:45:00Z'),
  sm(19912726, 'Olympique Lyonnais', 'Nancy', '2026-12-20T13:45:00Z'),
  sm(19912741, 'Paris', 'Sochaux', '2026-12-20T13:45:00Z'),
  sm(19912747, 'Castanet', 'Olympique Marseille', '2026-12-20T13:45:00Z'),
  sm(19912748, 'Valenciennes', 'LOSC Lille', '2026-12-20T13:45:00Z'),
  sm(19912728, 'Riviera', 'Monaco', '2026-12-20T16:30:00Z'),
  sm(19912730, 'Marseille Endoume Catalans', 'Bourg-en-Bresse', '2026-12-20T16:30:00Z'),
  sm(19912731, 'Bressuire', 'Anglet Genets', '2026-12-20T16:30:00Z'),
  sm(19912735, 'Saint-Omer', 'Racing Besançon', '2026-12-20T16:30:00Z'),
  sm(19912746, 'Fleury 91', 'Concarneau', '2026-12-20T16:30:00Z'),
  sm(19912750, 'Lens', 'Reipertswiller', '2026-12-20T20:00:00Z'),
]

test('chaque saisie manuelle des 32es correspond à une seule tribune SportMonks', () => {
  const manual = coupeDeFrance32esMatches(new Date('2026-12-18T10:00:00Z'))
  const merged = mergeCoupeDeFrance32es([...SPORTMONKS_32ES, ...manual], new Date('2026-12-18T10:00:00Z'))
  const leftover = merged.filter((m) => m.id.startsWith('m-cdf-')).map((m) => m.id)
  assert.deepEqual(leftover, [])
  assert.equal(merged.filter((m) => m.competition.id === 'cdf').length, 32)
  for (const row of manual) {
    const hits = SPORTMONKS_32ES.filter((smMatch) => cdfFixturesCorrespond(row, smMatch))
    assert.equal(hits.length, 1, row.id)
    assert.equal(CDF_MANUAL_CHANNEL_ALIASES[row.id], hits[0]!.id)
  }
})

test('Endoume n’est pas rattaché au match de l’OM, Paris FC n’est pas le PSG', () => {
  const manual = coupeDeFrance32esMatches(new Date('2026-12-18T10:00:00Z'))
  const endoume = manual.find((m) => m.id === 'm-cdf-endoume-bourg')!
  const paris = manual.find((m) => m.id === 'm-cdf-parisfc-sochaux')!
  const om = SPORTMONKS_32ES.find((m) => m.id === 'm-sm-19912747')!
  const psg = SPORTMONKS_32ES.find((m) => m.id === 'm-sm-19912743')!
  assert.equal(cdfFixturesCorrespond(endoume, om), false)
  assert.equal(cdfFixturesCorrespond(paris, psg), false)
  assert.equal(CDF_MANUAL_CHANNEL_ALIASES['m-cdf-milizac-psg'], 'm-sm-19912743')
  assert.equal(CDF_MANUAL_CHANNEL_ALIASES['m-cdf-castanet-om'], 'm-sm-19912747')
  assert.equal(CDF_MANUAL_CHANNEL_ALIASES['m-cdf-endoume-bourg'], 'm-sm-19912730')
})

test('les phases SportMonks s’affichent en français', () => {
  assert.equal(translateSportMonksPhaseLabel('32nd Finals'), '32es de finale')
  assert.equal(translateSportMonksPhaseLabel('64th Finals'), '64es de finale')
  assert.equal(translateSportMonksPhaseLabel('16th Finals'), '16es de finale')
  assert.equal(translateSportMonksPhaseLabel('Round of 16'), '8es de finale')
  assert.equal(translateSportMonksPhaseLabel('Quarter-finals'), 'Quarts de finale')
  assert.equal(translateSportMonksPhaseLabel('Semi-finals'), 'Demi-finales')
  assert.equal(translateSportMonksPhaseLabel('Final'), 'Finale')
  assert.equal(formatCompetitionRoundLabel('cdf', '32nd Finals'), 'Coupe de France · 32es de finale')
})

test('Marseille Endoume ne s’abrège pas OM, Castanet n’utilise pas le logo Bastia', () => {
  assert.equal(shortNameFromApiTeamName('Olympique Marseille'), 'OM')
  assert.equal(shortNameFromApiTeamName('Marseille Endoume Catalans'), 'Endoume')
  assert.equal(hubTeamLabel({ name: 'Marseille Endoume Catalans', shortName: 'MAR' }), 'Endoume')
  assert.equal(SPORTMONKS_TEAM_LOGO_OVERRIDE_BY_ID[9606], '/logos/clubs/us-castanet.png')
})
