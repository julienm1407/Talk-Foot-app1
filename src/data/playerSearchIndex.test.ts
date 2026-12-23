import { beforeEach, describe, expect, it } from 'vitest'
import { clubIdFromSportMonksTeamId } from '../api/footballApi'
import {
  canonicalSearchClubId,
  enrichPlayerSearchEntry,
  readPlayerSearchIndex,
  upsertPlayerSearchEntries,
} from './playerSearchIndex'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v)
      },
      removeItem: (k: string) => {
        mem.delete(k)
      },
    },
  })
})

describe('club des joueurs dans la recherche', () => {
  it('prend l’id catalogue Bayern plutôt que l’alias bay', () => {
    expect(clubIdFromSportMonksTeamId(503)).toBe('bayern')
    expect(canonicalSearchClubId('bay')).toBe('bayern')
  })

  it('retrouve Bayern Munich pour un joueur indexé sous bay', () => {
    const enriched = enrichPlayerSearchEntry({
      playerId: 33186829,
      name: 'Jamal Musiala',
      teamId: 'bay',
      positionShort: 'MIL',
    })
    expect(enriched.teamId).toBe('bayern')
    expect(enriched.teamName).toBe('Bayern Munich')
  })

  it('affiche FC Cologne pour un joueur de Cologne', () => {
    const enriched = enrichPlayerSearchEntry({
      playerId: 1,
      name: 'Said El Mala',
      teamId: 'koln',
      positionShort: 'ATT',
    })
    expect(enriched.teamName).toBe('FC Cologne')
  })

  it('répare l’index déjà stocké sans nom de club', () => {
    localStorage.setItem(
      'talkfoot.playerSearchIndex.v1',
      JSON.stringify({
        updatedAt: Date.now(),
        players: [
          { playerId: 33186829, name: 'Jamal Musiala', teamId: 'bay', positionShort: 'MIL' },
          { playerId: 2, name: 'Said El Mala', teamId: 'koln', positionShort: 'ATT' },
        ],
      }),
    )
    const players = readPlayerSearchIndex()
    expect(players.find((p) => p.name === 'Jamal Musiala')?.teamName).toBe('Bayern Munich')
    expect(players.find((p) => p.name === 'Said El Mala')?.teamName).toBe('FC Cologne')
  })

  it('ne laisse pas un effectif sans nom écraser le club déjà connu', () => {
    upsertPlayerSearchEntries([
      {
        playerId: 997,
        name: 'Harry Kane',
        teamName: 'FC Bayern München',
        positionShort: 'ATT',
      },
    ])
    upsertPlayerSearchEntries([
      {
        playerId: 997,
        name: 'Harry Kane',
        teamId: 'bay',
        teamName: undefined,
        positionShort: 'ATT',
      },
    ])
    const kane = readPlayerSearchIndex().find((p) => p.playerId === 997)
    expect(kane?.teamName).toBe('FC Bayern München')
    expect(kane?.teamId).toBe('bayern')
  })
})
