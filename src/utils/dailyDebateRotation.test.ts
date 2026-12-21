import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Match } from '../types/match'
import { featuredMatchNightDebate, pickHomeDebateOfTheDay } from './dailyDebateRotation'

function matchAt(kickoffAt: string, status: Match['status'] = 'upcoming'): Match {
  return {
    id: 'che-liv',
    competition: { id: 'epl', name: 'Premier League', shortName: 'PL' },
    home: {
      id: 'chelsea',
      name: 'Chelsea',
      shortName: 'Chelsea',
      colors: { primary: '#034694', secondary: '#ffffff' },
    },
    away: {
      id: 'liverpool',
      name: 'Liverpool',
      shortName: 'Liverpool',
      colors: { primary: '#c8102e', secondary: '#ffffff' },
    },
    kickoffAt,
    status,
  }
}

describe('featuredMatchNightDebate', () => {
  it('éditorial Villa–PSG : Doué / Kvara, pas un prono vainqueur générique', () => {
    const d = featuredMatchNightDebate(
      {
        id: 'avl-psg',
        competition: { id: 'ucl', name: 'Ligue des champions', shortName: 'C1' },
        home: {
          id: 'avl',
          name: 'Aston Villa',
          shortName: 'Villa',
          colors: { primary: '#670E36', secondary: '#95BFE5' },
        },
        away: {
          id: 'psg',
          name: 'Paris Saint-Germain',
          shortName: 'PSG',
          colors: { primary: '#004170', secondary: '#e30613' },
        },
        kickoffAt: '2026-12-10T20:00:00.000Z',
        status: 'upcoming',
      },
      new Date('2026-12-07T12:00:00+01:00'),
    )
    assert.match(d.title, /Sans Doué ni Kvara/)
    assert.deepEqual(d.choices, ['Oui facile', 'Ça va être dur', 'Non'])
    assert.equal(d.excerpt, '')
  })

  it('ne traite pas le domicile comme outsider et suit l’horaire d’après-midi', () => {
    const d = featuredMatchNightDebate(
      matchAt('2026-12-05T12:30:00.000Z'),
      new Date('2026-12-05T10:00:00.000Z'),
    )
    assert.match(d.title, /Chelsea/)
    assert.match(d.title, /Liverpool/)
    assert.equal(/peut-il battre/i.test(d.title), false)
    assert.equal(/qui gagne/i.test(d.title), false)
    assert.equal(/ce soir/i.test(`${d.title} ${d.excerpt}`), false)
    assert.match(`${d.title} ${d.excerpt}`.toLowerCase(), /après-midi|reçoit/)
    assert.equal(/quel onze|4-3-3|4-4-2|3-5-2/i.test(`${d.title} ${(d.choices ?? []).join(' ')}`), false)
  })

  it('préfère une absence réelle à un quiz de formation', () => {
    const d = featuredMatchNightDebate(
      matchAt('2026-12-21T20:00:00.000Z'),
      new Date('2026-12-21T10:00:00.000Z'),
      {
        absencesHome: [{ name: 'Reece James', shortName: 'James', reason: 'Genou', kind: 'injury' }],
        absencesAway: [{ name: 'Amadou Onana', shortName: 'Onana', reason: 'Ligament croisé', kind: 'injury' }],
        coachHome: 'Xabi Alonso',
        coachAway: 'Unai Emery',
        recentHome: [{ opponent: 'Manchester City', scoreLine: '3-3', result: 'N' }],
        recentAway: [{ opponent: 'Coventry City', scoreLine: '0-6', result: 'V' }],
        formHome: ['W', 'L', 'W', 'D'],
        formAway: ['D', 'W', 'D', 'W'],
      },
    )
    assert.match(d.title, /Reece James/)
    assert.match(d.title, /Onana/)
    assert.equal(/quel onze|4-3-3/i.test(d.title), false)
    assert.equal(/qui gagne/i.test(d.title), false)
  })

  it('garde ce soir pour un coup d’envoi tardif le jour J', () => {
    const d = featuredMatchNightDebate(matchAt('2026-12-05T20:00:00.000Z'), new Date('2026-12-05T12:00:00.000Z'))
    assert.match(`${d.title} ${d.excerpt}`.toLowerCase(), /soir/)
  })

  it('dit demain, pas ce soir, si le match est le lendemain', () => {
    const d = featuredMatchNightDebate(
      matchAt('2026-12-08T20:00:00.000Z'),
      new Date('2026-12-07T12:00:00+01:00'),
    )
    assert.match(`${d.title} ${d.excerpt}`.toLowerCase(), /demain/)
    assert.equal(/ce soir/i.test(`${d.title} ${d.excerpt}`), false)
  })
})

describe('pickHomeDebateOfTheDay', () => {
  it('colle le débat du jour au match mis en avant, pas à un vieux titre catalogue', () => {
    const featured = matchAt('2026-12-05T12:30:00.000Z')
    const picked = pickHomeDebateOfTheDay(
      [
        {
          id: 'old',
          title: 'Chelsea peut-il battre Liverpool ce soir ?',
          excerpt: 'Le choc du soir',
          accent: '#000',
          messagesCount: 99,
          participantsCount: 99,
          previewMessages: [],
        },
      ],
      featured,
    )
    assert.equal(picked?.id, `d-motd-${featured.id}`)
    assert.equal(/peut-il battre/i.test(picked?.title ?? ''), false)
    assert.equal(/qui gagne/i.test(picked?.title ?? ''), false)
    assert.equal(/quel onze|4-3-3/i.test(picked?.title ?? ''), false)
    assert.ok((picked?.choices?.length ?? 0) >= 2)
  })

  it('sans gros match, prend la banque d’opinion', () => {
    const picked = pickHomeDebateOfTheDay([], null, '2026-12-07')
    assert.ok(picked)
    assert.match(picked!.id, /^d-bank-/)
    assert.equal(/qui gagne/i.test(picked!.title), false)
  })
})
