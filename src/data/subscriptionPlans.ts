import type { AvatarSlotKey } from '../features/avatar2d/types'
import type { SubscriptionTierId } from '../types/subscription'

export type SubscriptionPlanFeature = {
  id: string
  label: string
  /** Affiché barré / grisé si false */
  included: boolean
  /** Fonctionnalité annoncée mais pas encore codée */
  comingSoon?: boolean
}

export type SubscriptionPlanDefinition = {
  id: SubscriptionTierId
  name: string
  /** Sous-titre court sous le nom (ex. « gratuit »). */
  nameHint?: string
  /** Emoji d’en-tête carte formules. */
  tierEmoji?: string
  /** Préfixe des puces avantages (✅, ⭐, 👑). */
  featureIcon?: string
  priceLabel: string
  priceCents: number | null
  tagline: string
  accentClass: string
  features: SubscriptionPlanFeature[]
  limits: {
    maxGroupsCreated: number
    maxGroupsJoined: number | null
    maxGroupMembers: number
    maxPublicSalonMembers: number | null
    debatesPerWeek: number | null
    debatesPerDay: number | null
    chatCooldownSeconds: number
    dailyChatMessages: number | null
    monthlyTokens: number
    monthlyMedals: number
    liveMatchTokensPerHour: number
    betTokenMultiplier: number
    modularAvatarSlots: AvatarSlotKey[] | 'all'
  }
  flags: {
    canCreateDebates: boolean
    canCreateLiveMatch: boolean
    canStreamSalon: boolean
    canJoinVoiceSalons: boolean
    groupThemeCustomization: boolean
    groupEmoteCustomization: boolean
    verifiedBadge: boolean
    vipCosmetics: boolean
    vipSalonAccess: boolean
    noAds: boolean
    ambassadorStatus: boolean
    monthlyTokenGrant: boolean
    unlimitedChatMessages: boolean
    canWriteArticles: boolean
    canCreatePrivateLiveMatches: boolean
    creatorMonetization: boolean
    handRaiseOnLive: boolean
  }
}

/** Catalogue boutique identique pour les 3 formules ; l’écart se joue sur les médailles offertes. */
export const BOUTIQUE_FULL_ACCESS_ALL_TIERS = true

export const SUBSCRIPTION_PLANS: Record<SubscriptionTierId, SubscriptionPlanDefinition> = {
  freemium: {
    id: 'freemium',
    name: 'Supporter',
    nameHint: 'gratuit',
    tierEmoji: '🟢',
    featureIcon: '✅',
    priceLabel: '',
    priceCents: null,
    tagline: 'Pour suivre les matchs et parler foot avec tout le monde.',
    accentClass: 'from-slate-600 to-slate-800',
    limits: {
      maxGroupsCreated: 1,
      maxGroupsJoined: 1,
      maxGroupMembers: 200,
      maxPublicSalonMembers: null,
      debatesPerWeek: 1,
      debatesPerDay: null,
      chatCooldownSeconds: 0,
      dailyChatMessages: null,
      monthlyTokens: 0,
      monthlyMedals: 0,
      liveMatchTokensPerHour: 120,
      betTokenMultiplier: 1,
      modularAvatarSlots: 'all',
    },
    flags: {
      canCreateDebates: true,
      canCreateLiveMatch: false,
      canStreamSalon: false,
      canJoinVoiceSalons: false,
      groupThemeCustomization: false,
      groupEmoteCustomization: false,
      verifiedBadge: false,
      vipCosmetics: true,
      vipSalonAccess: false,
      noAds: false,
      ambassadorStatus: false,
      monthlyTokenGrant: false,
      unlimitedChatMessages: true,
      canWriteArticles: false,
      canCreatePrivateLiveMatches: false,
      creatorMonetization: false,
      handRaiseOnLive: true,
    },
    features: [
      { id: 'tribunes', label: 'Toutes les tribunes de match, chat et effets illimités', included: true },
      { id: 'vote', label: 'Voter aux débats et aux pronos', included: true },
      { id: 'debate-w', label: 'Créer 1 débat par semaine', included: true },
      { id: 'salon-1', label: '1 salon privé', included: true },
      { id: 'avatar-base', label: 'Avatar de base', included: true },
      { id: 'ads', label: 'Publicité hors tribunes', included: true },
    ],
  },
  supporter_plus: {
    id: 'supporter_plus',
    name: 'Ultra',
    tierEmoji: '🟣',
    featureIcon: '⭐',
    priceLabel: '4,99 € / mois',
    priceCents: 499,
    tagline: 'Tout Supporter, sans pub, avec le badge Ultra.',
    accentClass: 'from-violet-600 to-indigo-800',
    limits: {
      maxGroupsCreated: 10,
      maxGroupsJoined: 10,
      maxGroupMembers: 1000,
      maxPublicSalonMembers: null,
      debatesPerWeek: null,
      debatesPerDay: 1,
      chatCooldownSeconds: 0,
      dailyChatMessages: null,
      monthlyTokens: 0,
      monthlyMedals: 40,
      liveMatchTokensPerHour: 120,
      betTokenMultiplier: 1,
      modularAvatarSlots: 'all',
    },
    flags: {
      canCreateDebates: true,
      canCreateLiveMatch: false,
      canStreamSalon: false,
      canJoinVoiceSalons: false,
      groupThemeCustomization: true,
      groupEmoteCustomization: false,
      verifiedBadge: true,
      vipCosmetics: true,
      vipSalonAccess: true,
      noAds: true,
      ambassadorStatus: false,
      monthlyTokenGrant: true,
      unlimitedChatMessages: true,
      canWriteArticles: false,
      canCreatePrivateLiveMatches: false,
      creatorMonetization: false,
      handRaiseOnLive: true,
    },
    features: [
      { id: 'all-supporter', label: 'Tout Supporter', included: true },
      { id: 'no-ads', label: 'Aucune publicité', included: true },
      { id: 'badge', label: 'Badge Ultra', included: true },
      { id: 'gold-frame', label: 'Contour doré autour de ta photo', included: true },
      { id: 'medals-m', label: '40 médailles offertes chaque mois', included: true },
      { id: 'debate-d', label: '1 débat par jour', included: true },
      { id: 'salon-10', label: '10 salons privés', included: true },
    ],
  },
  ambassador: {
    id: 'ambassador',
    name: 'Ambassadeur',
    tierEmoji: '🟠',
    featureIcon: '👑',
    priceLabel: '14,99 € / mois',
    priceCents: 1499,
    tagline: 'Tout Ultra, plus le statut Ambassadeur.',
    accentClass: 'from-amber-500 to-orange-700',
    limits: {
      maxGroupsCreated: Number.POSITIVE_INFINITY,
      maxGroupsJoined: null,
      maxGroupMembers: Number.POSITIVE_INFINITY,
      maxPublicSalonMembers: null,
      debatesPerWeek: null,
      debatesPerDay: null,
      chatCooldownSeconds: 0,
      dailyChatMessages: null,
      monthlyTokens: 0,
      monthlyMedals: 150,
      liveMatchTokensPerHour: 120,
      betTokenMultiplier: 1,
      modularAvatarSlots: 'all',
    },
    flags: {
      canCreateDebates: true,
      canCreateLiveMatch: true,
      canStreamSalon: true,
      canJoinVoiceSalons: false,
      groupThemeCustomization: true,
      groupEmoteCustomization: true,
      verifiedBadge: true,
      vipCosmetics: true,
      vipSalonAccess: true,
      noAds: true,
      ambassadorStatus: true,
      monthlyTokenGrant: true,
      unlimitedChatMessages: true,
      canWriteArticles: true,
      canCreatePrivateLiveMatches: true,
      creatorMonetization: false,
      handRaiseOnLive: true,
    },
    features: [
      { id: 'all-ultra', label: 'Tout Ultra, plus :', included: true },
      { id: 'ambassador', label: 'Badge Ambassadeur', included: true },
      { id: 'medals-m', label: '150 médailles offertes chaque mois', included: true },
      { id: 'debate-inf', label: 'Débats illimités', included: true },
      { id: 'salon-inf', label: 'Salons privés illimités', included: true },
    ],
  },
}

export const SUBSCRIPTION_TIER_ORDER: SubscriptionTierId[] = [
  'freemium',
  'supporter_plus',
  'ambassador',
]

export function getSubscriptionPlan(tier: SubscriptionTierId): SubscriptionPlanDefinition {
  return SUBSCRIPTION_PLANS[tier]
}
