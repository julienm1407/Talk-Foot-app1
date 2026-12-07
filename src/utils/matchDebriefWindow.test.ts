import { describe, expect, it } from 'vitest'
import { matchChatOpensAtMs } from './matchDebriefWindow'

describe('matchChatOpensAtMs', () => {
  it('ouvre 48 h avant pour un gros match', () => {
    const kick = '2026-12-08T21:00:00+01:00'
    const open = matchChatOpensAtMs(kick, true)
    expect(open).toBe(Date.parse(kick) - 48 * 60 * 60 * 1000)
  })

  it('ouvre à minuit Paris le jour J sinon', () => {
    const open = matchChatOpensAtMs('2026-12-13T21:00:00+01:00', false)
    const asParis = new Date(open).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
    expect(asParis.startsWith('13/12/2026')).toBe(true)
  })
})
