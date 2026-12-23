import { describe, expect, it } from 'vitest'
import {
  betWinTokenCredit,
  canCreateDebate,
  canCreateGroup,
  canJoinGroup,
  createGroupLimitMessage,
  joinGroupLimitMessage,
  effectiveTier,
  betTokenMultiplier,
  liveMatchTokenGrantAllowed,
  liveTokensEarnedThisHour,
  monthlyTokenGrantEligible,
  monthlyMedalAllowance,
  monthlyTokenAllowance,
  normalizeSubscription,
  shouldShowAdsForTier,
  toLocalHourKey,
  toLocalMonthKey,
} from './subscriptionEntitlements'

describe('subscriptionEntitlements', () => {
  it('effectiveTier repasse freemium après activeUntil', () => {
    const sub = normalizeSubscription({
      tier: 'supporter_plus',
      activeUntil: new Date(Date.now() - 86400000).toISOString(),
    })
    expect(effectiveTier(sub)).toBe('freemium')
  })

  it('canCreateGroup respecte le plafond freemium', () => {
    expect(canCreateGroup('freemium', 1).ok).toBe(false)
    expect(canCreateGroup('freemium', 0).ok).toBe(true)
  })

  it('canJoinGroup freemium max 1 salon privé', () => {
    expect(canJoinGroup('freemium', 1).ok).toBe(false)
    expect(canJoinGroup('freemium', 0).ok).toBe(true)
    expect(canJoinGroup('supporter_plus', 10).ok).toBe(false)
    expect(canJoinGroup('ambassador', 99).ok).toBe(true)
  })

  it('messages de limite salons privés freemium', () => {
    expect(joinGroupLimitMessage('freemium', 1, 1)).toContain('1/1')
    expect(createGroupLimitMessage('freemium', 1)).toContain('salons privés créés')
  })

  it('freemium peut créer un débat', () => {
    expect(canCreateDebate('freemium', {}).ok).toBe(true)
    expect(canCreateDebate('supporter_plus', {}).ok).toBe(true)
  })

  it('admin contourne les limites de tribunes', () => {
    expect(canCreateGroup('freemium', 99, true).ok).toBe(true)
    expect(canJoinGroup('freemium', 99, true).ok).toBe(true)
  })

  it('admin contourne les limites de débats', () => {
    expect(canCreateDebate('freemium', {}, new Date(), true).ok).toBe(true)
    expect(
      canCreateDebate(
        'supporter_plus',
        { debatesWeekKey: '2099-W01', debatesCreatedThisWeek: 99 },
        new Date('2099-01-10T12:00:00'),
        true,
      ).ok,
    ).toBe(true)
  })

  it('betWinTokenCredit double le profit au ×2', () => {
    expect(betWinTokenCredit(200, 100, 2)).toBe(300)
    expect(betWinTokenCredit(200, 100, 1)).toBe(200)
    expect(betTokenMultiplier('supporter_plus')).toBe(1)
    expect(betTokenMultiplier('ambassador')).toBe(1)
  })

  it('liveMatchTokenGrantAllowed plafond 120/h', () => {
    const hour = toLocalHourKey()
    expect(liveMatchTokenGrantAllowed('freemium', {}, 1).limit).toBe(120)
    expect(
      liveMatchTokenGrantAllowed('freemium', { liveTokensHourKey: hour, liveTokensThisHour: 120 }, 1)
        .ok,
    ).toBe(false)
    expect(liveTokensEarnedThisHour({ liveTokensHourKey: hour, liveTokensThisHour: 12 })).toBe(12)
  })

  it('Ultra crée et rejoint jusqu’à 10 salons privés', () => {
    expect(canCreateGroup('supporter_plus', 9).ok).toBe(true)
    expect(canCreateGroup('supporter_plus', 10).ok).toBe(false)
    expect(canCreateGroup('supporter_plus', 10).limit).toBe(10)
    expect(canJoinGroup('supporter_plus', 9).ok).toBe(true)
    expect(canJoinGroup('supporter_plus', 10).ok).toBe(false)
  })

  it('Ambassadeur : salons privés illimités, 150 médailles / mois', () => {
    expect(canCreateGroup('ambassador', 10_000).ok).toBe(true)
    expect(monthlyTokenAllowance('ambassador')).toBe(0)
    expect(monthlyMedalAllowance('ambassador')).toBe(150)
    expect(monthlyMedalAllowance('supporter_plus')).toBe(40)
    expect(monthlyTokenGrantEligible('ambassador', {})).toBe(true)
    const month = toLocalMonthKey()
    expect(monthlyTokenGrantEligible('supporter_plus', { monthlyMedalsMonthKey: month })).toBe(false)
    expect(monthlyTokenGrantEligible('freemium', {})).toBe(false)
  })

  it('pubs seulement en Supporter', () => {
    expect(shouldShowAdsForTier('freemium')).toBe(true)
    expect(shouldShowAdsForTier('supporter_plus')).toBe(false)
    expect(shouldShowAdsForTier('ambassador')).toBe(false)
  })
})
