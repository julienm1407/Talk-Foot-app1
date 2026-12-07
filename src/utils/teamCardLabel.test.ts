import { describe, expect, it } from 'vitest'
import { hubTeamLabel, shortNameFromApiTeamName } from './teamCardLabel'

describe('shortNameFromApiTeamName', () => {
  it('ne confond pas Lillestrøm avec Lille', () => {
    expect(shortNameFromApiTeamName('Lillestrøm SK')).toBe('LSK')
    expect(shortNameFromApiTeamName('Lille OSC')).toBe('LIL')
  })

  it('distingue OM et Olympiakos', () => {
    expect(shortNameFromApiTeamName('Olympique de Marseille')).toBe('OM')
    expect(shortNameFromApiTeamName('Olympiakos')).toBe('OLY')
  })
})

describe('hubTeamLabel', () => {
  it('garde Barça / Man City et Union Saint-Gilloise en entier', () => {
    expect(hubTeamLabel({ id: 'fcb', name: 'FC Barcelona', shortName: 'BAR' })).toBe('Barça')
    expect(hubTeamLabel({ id: 'mci', name: 'Manchester City', shortName: 'MCI' })).toBe('Man City')
    expect(
      hubTeamLabel({ name: 'Union Saint-Gilloise', shortName: 'UNI' }),
    ).toBe('Union Saint-Gilloise')
  })
})
