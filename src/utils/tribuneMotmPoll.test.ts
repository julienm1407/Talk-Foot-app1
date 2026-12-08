import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { collectTribunePollPlayerNames, rankMotmPollNames } from './tribuneMotmPoll'

describe('rankMotmPollNames', () => {
  it('trie par note et ignore un remplaçant non entré', () => {
    const names = rankMotmPollNames({
      homeStarters: ['Gardien A', 'Milieu B', 'Attaquant C'],
      awayStarters: ['Gardien D', 'Attaquant E'],
      highlights: [
        { id: '1', matchId: 'm', minute: 10, type: 'But', title: 'C', detail: '', scorerName: 'Attaquant C' },
        { id: '2', matchId: 'm', minute: 40, type: 'But', title: 'C', detail: '', scorerName: 'Attaquant C', assistName: 'Milieu B' },
      ],
      fixture: {
        lineups: [
          {
            player: { display_name: 'Gardien A' },
            formation_position: 1,
            details: [
              { type: { developer_name: 'SAVES' }, value: 6 },
              { type: { developer_name: 'RATING' }, value: 7.2 },
            ],
          },
          {
            player: { display_name: 'Attaquant C' },
            formation_position: 9,
            details: [{ type: { developer_name: 'RATING' }, value: 8.9 }],
          },
          {
            player: { display_name: 'Banc Z' },
            formation_position: 12,
            details: [{ type: { developer_name: 'MINUTES_PLAYED' }, value: 0 }],
          },
          {
            player: { display_name: 'Entré Y' },
            formation_position: 14,
            details: [
              { type: { developer_name: 'MINUTES_PLAYED' }, value: 20 },
              { type: { developer_name: 'RATING' }, value: 7.8 },
            ],
          },
        ],
      },
      max: 6,
    })
    assert.equal(names[0], 'Attaquant C')
    assert.ok(names.includes('Entré Y'))
    assert.equal(names.includes('Banc Z'), false)
    assert.ok(names.length <= 6)
  })

  it('ignore un commentaire de but à la place d’un joueur', () => {
    const names = rankMotmPollNames({
      homeStarters: ['Vinicius Junior', 'Rodrygo'],
      awayStarters: ['Lamine Yamal'],
      highlights: [
        {
          id: '1',
          matchId: 'm',
          minute: 12,
          type: 'But',
          title: 'left-footed shot from the center of the box',
          detail: '',
          scorerName: 'footed shot from the center of the box',
        },
        {
          id: '2',
          matchId: 'm',
          minute: 40,
          type: 'But',
          title: 'Vinicius Junior',
          detail: '',
          scorerName: 'Vinicius Junior',
        },
      ],
      max: 6,
    })
    assert.equal(
      names.some((n) => /shot|box|footed/i.test(n)),
      false,
    )
    assert.equal(names[0], 'Vinicius Junior')
  })

  it('plafonne à 6 même avec deux onze', () => {
    const home = Array.from({ length: 11 }, (_, i) => `Dupont${i}`)
    const away = Array.from({ length: 11 }, (_, i) => `Martin${i}`)
    const names = rankMotmPollNames({
      homeStarters: home,
      awayStarters: away,
      max: 6,
    })
    assert.equal(names.length, 6)
  })

  it('collecte les deux onze sans les couper à six', () => {
    const home = Array.from({ length: 11 }, (_, i) => `Dupont${i}`)
    const away = Array.from({ length: 11 }, (_, i) => `Martin${i}`)
    const names = collectTribunePollPlayerNames({
      homeStarters: home,
      awayStarters: away,
    })
    assert.equal(names.length, 22)
  })
})
