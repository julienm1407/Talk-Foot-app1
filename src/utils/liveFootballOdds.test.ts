import { describe, expect, it } from 'vitest'
import {
  compactScorerDisplayName,
  groupGoalRowsForHeader,
  isPlausibleGoalScorerName,
  parseGoalScorerName,
  resolveUniqueLineupSlugForGoal,
  scorerLineupMatchesScoredGoal,
  toAnytimeScorerSettleEvent,
} from './liveFootballOdds'

describe('compactScorerDisplayName / parseGoalScorerName', () => {
  it('affiche Vinicius Jr et pas Junior seul', () => {
    expect(compactScorerDisplayName('Vinicius Junior')).toBe('Vinicius Jr')
    expect(compactScorerDisplayName('Kylian Mbappé')).toBe('Mbappé')
  })

  it('ne prend pas un commentaire SM pour un buteur', () => {
    expect(parseGoalScorerName('left-footed shot from the center of the box')).toBeNull()
    expect(isPlausibleGoalScorerName('footed shot from the center of the box')).toBe(false)
    expect(isPlausibleGoalScorerName('Vinicius Junior')).toBe(true)
  })

  it('prend le buteur, pas le passeur, dans un commentaire SportMonks', () => {
    expect(parseGoalScorerName('Goal! Mamadou Kone scores to make it 0-2, assisted by Theo Le Bris.')).toBe(
      'Mamadou Kone',
    )
    expect(parseGoalScorerName('Goal! Isak Jensen scores to make it 0-1, assisted by Mamadou Kone.')).toBe(
      'Isak Jensen',
    )
    expect(parseGoalScorerName('But de Mamadou Koné. Passe de Théo Le Bris.')).toBe('Mamadou Koné')
  })
})

describe('scorerLineupMatchesScoredGoal', () => {
  it('matche le bon Neves après un but de João', () => {
    const goal = { slug: 'neves', name: 'Joao Neves' }
    expect(scorerLineupMatchesScoredGoal('joao-neves', goal)).toBe(true)
    expect(scorerLineupMatchesScoredGoal('ruben-neves', goal)).toBe(false)
  })

  it('matche avec slug complet du buteur', () => {
    const goal = { slug: 'joao-neves', name: 'Joao Neves' }
    expect(scorerLineupMatchesScoredGoal('joao-neves', goal)).toBe(true)
    expect(scorerLineupMatchesScoredGoal('ruben-neves', goal)).toBe(false)
  })

  it('ne confond pas deux homonymes sans prénom côté but', () => {
    const goal = { slug: 'neves', name: 'Neves' }
    expect(scorerLineupMatchesScoredGoal('joao-neves', goal)).toBe(false)
    expect(scorerLineupMatchesScoredGoal('ruben-neves', goal)).toBe(false)
    expect(scorerLineupMatchesScoredGoal('neves', goal)).toBe(true)
  })

  it('matche Dembélé / Ferran Torres (nom complet vs slug compo)', () => {
    expect(
      scorerLineupMatchesScoredGoal('ousmane-dembele', {
        slug: 'ousmane-dembele',
        name: 'Ousmane Dembélé',
      }),
    ).toBe(true)
    expect(
      scorerLineupMatchesScoredGoal('ferran-torres', {
        slug: 'ferran-torres',
        name: 'Ferran Torres',
      }),
    ).toBe(true)
  })
})

describe('resolveUniqueLineupSlugForGoal / toAnytimeScorerSettleEvent', () => {
  it('résout dembele → ousmane-dembele quand unique dans la compo', () => {
    const lineup = ['gianluigi-donnarumma', 'ousmane-dembele', 'vitinha']
    expect(resolveUniqueLineupSlugForGoal({ slug: 'dembele', name: 'Dembélé' }, lineup)).toBe(
      'ousmane-dembele',
    )
    const ev = toAnytimeScorerSettleEvent(
      { side: 'home', name: 'Dembélé', fullName: 'Ousmane Dembélé' },
      lineup,
    )
    expect(ev?.slug).toBe('ousmane-dembele')
  })

  it('ne résout pas Neves si deux homonymes', () => {
    const lineup = ['joao-neves', 'ruben-neves', 'marquinhos']
    expect(resolveUniqueLineupSlugForGoal({ slug: 'neves', name: 'Neves' }, lineup)).toBeNull()
  })

  it('ignore les CSC pour le règlement buteur', () => {
    expect(
      toAnytimeScorerSettleEvent(
        { side: 'home', name: 'Silva', fullName: 'Thiago Silva', ownGoal: true },
        ['thiago-silva'],
      ),
    ).toBeNull()
  })
})

describe('groupGoalRowsForHeader', () => {
  it('regroupe les buts du même joueur avec minutes triées', () => {
    const grouped = groupGoalRowsForHeader([
      { name: 'Neves', minute: 67, inSecondHalf: true },
      { name: 'Neves', minute: 23 },
      { name: 'Mbappé', minute: 45, inSecondHalf: true },
    ])
    expect(grouped).toEqual([
      { name: 'Neves', minutes: [{ minute: 23, inSecondHalf: undefined }, { minute: 67, inSecondHalf: true }], ownGoal: undefined },
      { name: 'Mbappé', minutes: [{ minute: 45, inSecondHalf: true }], ownGoal: undefined },
    ])
  })

  it('sépare CSC et but normal du même joueur', () => {
    const grouped = groupGoalRowsForHeader([
      { name: 'Silva', minute: 12, ownGoal: true },
      { name: 'Silva', minute: 55 },
    ])
    expect(grouped).toHaveLength(2)
    expect(grouped[0]).toMatchObject({ name: 'Silva', ownGoal: true, minutes: [{ minute: 12 }] })
    expect(grouped[1]).toMatchObject({ name: 'Silva', ownGoal: undefined, minutes: [{ minute: 55 }] })
  })

  it('garde le passeur et sépare deux buts avec des passes D différentes', () => {
    const grouped = groupGoalRowsForHeader([
      { name: 'Salah', minute: 12, assistName: 'Arnold' },
      { name: 'Salah', minute: 67, assistName: 'Mané' },
    ])
    expect(grouped).toHaveLength(2)
    expect(grouped[0]).toMatchObject({ name: 'Salah', assistName: 'Arnold' })
    expect(grouped[1]).toMatchObject({ name: 'Salah', assistName: 'Mané' })
  })
})
