import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { medalPacks } from '../data/shop'
import { useWallet } from '../hooks/useWallet'
import { useBoutiquePurchase } from '../hooks/useBoutiquePurchase'
import { BoutiquePackGridItem } from '../components/shop/BoutiquePackGridItem'
import { isStripePublishableConfigured } from '../config/stripe'
import { useStripeCheckoutReturn } from '../hooks/useStripeCheckoutReturn'
import { useTalkFootPurchase } from '../hooks/useTalkFootPurchase'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/ui/Button'
import { StripeRefundRequestPanel } from '../components/shop/StripeRefundRequestPanel'
import { StoreRefundHelpPanel } from '../components/shop/StoreRefundHelpPanel'
import { getEffectiveMedalCost } from '../data/boutiqueDailyDeal'
import { findBoutiqueCatalogItem } from '../utils/boutiqueCatalog'
import { modularAssetIdForPurchase, profileStudioHref } from '../utils/boutiquePurchaseFlow'
import { cn } from '../utils/cn'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import { nativePlatform, usesStoreBilling } from '../utils/nativePlatform'

export function BoutiqueMedalPacksPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { wallet } = useWallet()
  const { status: checkoutStatus, message: checkoutMessage, canRetry, retryFulfill } =
    useStripeCheckoutReturn()
  const {
    busy,
    error: purchaseError,
    purchaseMedalPack,
    usesStoreBilling: storeBilling,
  } = useTalkFootPurchase()
  const [stripeLoadingPackId, setStripeLoadingPackId] = useState<string | null>(null)
  const { ownsItem, purchaseCosmetic } = useBoutiquePurchase()
  const [pendingAutoBuy, setPendingAutoBuy] = useState(false)
  const [paymentsBlockedHint, setPaymentsBlockedHint] = useState<string | null>(null)
  const autoPurchaseStarted = useRef(false)

  const needMedals = Number.parseInt(searchParams.get('need') ?? '', 10)
  const pendingItemId = searchParams.get('item')
  const pendingItem = pendingItemId ? findBoutiqueCatalogItem(pendingItemId) : undefined

  const pendingMedalCost = pendingItem ? getEffectiveMedalCost(pendingItem) : 0

  const shortfall =
    pendingItem && Number.isFinite(pendingMedalCost)
      ? Math.max(0, pendingMedalCost - wallet.medals)
      : Number.isFinite(needMedals) && needMedals > 0
        ? Math.max(0, needMedals - wallet.medals)
        : 0

  const redirectAfterPending = useCallback(() => {
    if (!pendingItem) return
    autoPurchaseStarted.current = true
    const href = profileStudioHref(modularAssetIdForPurchase(pendingItem), pendingItem.id)
    navigate(href, { replace: true })
  }, [pendingItem, navigate])

  const tryCompletePendingPurchase = useCallback(async (): Promise<boolean> => {
    if (!pendingItem || autoPurchaseStarted.current) return false
    if (wallet.medals < getEffectiveMedalCost(pendingItem)) return false

    const returnTo = searchParams.get('return') ?? '/boutique'
    const result = await purchaseCosmetic(pendingItem, 'medals', returnTo)

    if (result.ok) {
      autoPurchaseStarted.current = true
      navigate(result.href, { replace: true })
      return true
    }
    if (result.code === 'already_owned') {
      redirectAfterPending()
      return true
    }
    return false
  }, [
    pendingItem,
    wallet.medals,
    purchaseCosmetic,
    ownsItem,
    navigate,
    redirectAfterPending,
    searchParams,
  ])

  useEffect(() => {
    if (!pendingItem || autoPurchaseStarted.current || shortfall > 0) return
    void tryCompletePendingPurchase()
  }, [pendingItem, shortfall, tryCompletePendingPurchase])

  useEffect(() => {
    if (!pendingAutoBuy || !pendingItem || shortfall > 0) return
    void tryCompletePendingPurchase().then((done) => {
      if (done) setPendingAutoBuy(false)
    })
  }, [pendingAutoBuy, pendingItem, shortfall, tryCompletePendingPurchase])

  const paymentsReady = storeBilling ? true : isStripePublishableConfigured()

  const handleSelectPack = async (packId: string) => {
    setPaymentsBlockedHint(null)
    if (!paymentsReady) {
      setPaymentsBlockedHint(
        storeBilling
          ? nativePlatform() === 'ios'
            ? 'Achats App Store : il manque la clé RevenueCat iOS appl_… sur Vercel (VITE_REVENUECAT_IOS_API_KEY).'
            : 'Achats Google Play : il manque la clé RevenueCat goog_… sur Vercel (VITE_REVENUECAT_ANDROID_API_KEY).'
          : 'Paiement Stripe non configuré sur cet environnement. Les packs ne peuvent pas être crédités sans vrai checkout.',
      )
      return
    }
    if (!user?.id) {
      navigate(`/login?next=${encodeURIComponent('/boutique/medailles')}`)
      return
    }
    setStripeLoadingPackId(packId)
    const result = await purchaseMedalPack(packId)
    setStripeLoadingPackId(null)
    if (result.ok && result.channel === 'store' && pendingItem) {
      setPendingAutoBuy(true)
    }
  }

  const showPendingBanner = pendingItem && shortfall > 0

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-tf-dark/10 bg-gradient-to-br from-amber-950/90 via-[#1a1208] to-[#0c1829] px-4 py-8 sm:px-8 sm:py-10">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-200/90">Recharge</p>
        <h1 className="mt-2 font-display text-3xl font-black text-white sm:text-4xl">Packs de médailles</h1>
        <p className="mt-2 max-w-xl text-sm font-medium text-amber-100/90">
          {usesStoreBilling()
            ? nativePlatform() === 'ios'
              ? 'Achète des médailles via l’App Store pour débloquer maillots, shorts et packs CDM.'
              : nativePlatform() === 'android'
                ? 'Achète des médailles via Google Play pour débloquer maillots, shorts et packs CDM.'
                : 'Achète des médailles via Google Play / App Store pour débloquer maillots, shorts et packs CDM.'
            : 'Achète des médailles en euros (Stripe) pour débloquer maillots, shorts et packs CDM.'}
        </p>
        {checkoutMessage ? (
          <div className="mt-3 space-y-2">
            <p
              className={cn(
                'text-sm font-bold',
                checkoutStatus === 'done' ? 'text-emerald-200' : 'text-amber-200',
              )}
            >
              {checkoutMessage}
            </p>
            {canRetry ? (
              <Button type="button" variant="soft" className="text-xs" onClick={retryFulfill}>
                Réessayer le crédit
              </Button>
            ) : null}
          </div>
        ) : null}
        {purchaseError ? <p className="mt-2 text-sm font-bold text-rose-200">{purchaseError}</p> : null}
        {paymentsBlockedHint ? (
          <p className="mt-2 text-sm font-bold text-amber-200">{paymentsBlockedHint}</p>
        ) : null}
        {!paymentsReady ? (
          <p className="mt-2 text-sm font-medium text-amber-100/85">
            Recharge momentanément indisponible pour les testeurs (évite les médailles gratuites).
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-2xl border border-white/15 bg-black/35 px-4 py-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-200/90">Solde actuel</span>
            <span className="ml-3 font-display text-2xl font-black text-white">
              {wallet.medals} <span aria-hidden>🏅</span>
            </span>
          </div>
          <Link
            to="/formules"
            className={cn(
              TF_FOCUS_VISIBLE,
              'inline-flex min-h-11 items-center justify-center rounded-2xl bg-violet-500 px-5 py-2.5 text-sm font-black text-white shadow-md transition hover:bg-violet-400',
            )}
          >
            Formules supporters
          </Link>
        </div>
      </div>

      {showPendingBanner ? (
        <div className="rounded-xl border border-amber-400/40 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
          <p>
            Pour acheter <strong>{pendingItem.name}</strong>, il te faut{' '}
            <strong>{pendingMedalCost} médailles</strong>.
          </p>
          <p className="mt-1">
            Il te manque environ <strong>{shortfall} médailles</strong> — choisis un pack ci-dessous.
          </p>
        </div>
      ) : null}

      {pendingItem && shortfall === 0 && !autoPurchaseStarted.current ? (
        <p className="text-center text-sm font-bold text-tf-grey">Finalisation de ton achat…</p>
      ) : null}

      {(purchaseError || paymentsBlockedHint) ? (
        <p className="rounded-xl border border-rose-400/40 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
          {purchaseError || paymentsBlockedHint}
        </p>
      ) : null}

      <Card className="p-4 sm:p-6" elevation="soft">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {medalPacks.map((pack) => (
            <BoutiquePackGridItem
              key={pack.id}
              pack={pack}
              onSelect={handleSelectPack}
              disabled={busy || stripeLoadingPackId === pack.id}
            />
          ))}
        </div>
      </Card>

      <p className="text-center text-sm font-medium text-tf-grey">
        <Link to="/boutique" className={cn('font-bold text-tf-dark underline-offset-2 hover:underline', TF_FOCUS_VISIBLE)}>
          Retour au catalogue
        </Link>
      </p>

      {storeBilling || usesStoreBilling() ? (
        <StoreRefundHelpPanel />
      ) : (
        <StripeRefundRequestPanel purchaseKind="medal_pack" />
      )}
    </div>
  )
}
