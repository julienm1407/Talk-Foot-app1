import { useLocation } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { Card } from './Card'
import { AdSenseDisclosure } from '../ads/AdSenseDisclosure'
import { AdsenseDisplayUnit } from '../ads/AdsenseDisplayUnit'
import { getLiveAdsenseUnit } from '../../config/ads'
import { shouldServeLiveAdsense } from '../../config/adsPolicy'
import { useSubscription } from '../../hooks/useSubscription'
import { cn } from '../../utils/cn'

export function AdSlot({
  title: _title = 'Publicité',
  brand: _brand = 'Talk Foot',
  body: _body = 'Emplacement publicitaire.',
  tone: _tone = 'blue',
  imageSeed = 'ad',
  compact,
  /** Colonne latérale type skyscraper (desktop). */
  variant = 'default',
  /** Ne pas afficher de pub Google tant que le contenu principal n’est pas chargé. */
  contentReady = true,
  className,
}: {
  title?: string
  brand?: string
  body?: string
  tone?: 'blue' | 'navy' | 'sky'
  imageSeed?: string
  compact?: boolean
  variant?: 'default' | 'rail'
  contentReady?: boolean
  className?: string
}) {
  const { pathname } = useLocation()
  const { tier, showAds } = useSubscription()
  const placementKey = imageSeed
  if (!showAds || Capacitor.isNativePlatform()) return null
  const liveUnit = getLiveAdsenseUnit(placementKey, pathname)
  const live =
    liveUnit && shouldServeLiveAdsense(pathname, { contentReady, subscriptionTier: tier })
      ? liveUnit
      : null

  if (live && variant === 'rail') {
    return (
      <div
        role="complementary"
        className={cn('overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm', className)}
        aria-label="Publicité"
      >
        <AdSenseDisclosure className="py-1" />
        <AdsenseDisplayUnit
          client={live.client}
          slot={live.slot}
          format="auto"
          className="min-h-[280px] w-full max-w-full"
        />
      </div>
    )
  }

  if (live) {
    return (
      <div className={cn('space-y-1', className)} role="complementary" aria-label="Publicité">
        <AdSenseDisclosure />
        <Card elevation="none" className="overflow-hidden">
          <AdsenseDisplayUnit
            client={live.client}
            slot={live.slot}
            format="auto"
            className={cn('w-full max-w-full', compact ? 'min-h-[72px]' : 'min-h-[100px]')}
          />
        </Card>
      </div>
    )
  }

  return null
}

