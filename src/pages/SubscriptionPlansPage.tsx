import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SUBSCRIPTION_PLANS, SUBSCRIPTION_TIER_ORDER } from '../data/subscriptionPlans'
import { useSubscription } from '../hooks/useSubscription'
import { useAuth } from '../contexts/AuthContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { useAppearance } from '../contexts/AppearanceContext'
import { TF_TEXT_FG, TF_TEXT_MUTED } from '../theme/appearanceClasses'
import { cn } from '../utils/cn'
import type { SubscriptionTierId } from '../types/subscription'
import { isStripePublishableConfigured, stripeModeLabel } from '../config/stripe'
import { isPaidSubscriptionTier } from '../config/stripeCatalog'
import { useStripeCheckoutReturn } from '../hooks/useStripeCheckoutReturn'
import { useTalkFootPurchase } from '../hooks/useTalkFootPurchase'
import { StripeRefundRequestPanel } from '../components/shop/StripeRefundRequestPanel'
import { StoreRefundHelpPanel } from '../components/shop/StoreRefundHelpPanel'
import { nativePlatform, usesStoreBilling } from '../utils/nativePlatform'
import { openExternalUrl } from '../mobile/openExternalUrl'

const APPLE_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
const PRIVACY_URL = 'https://talk-foot.com/privacy'

function planDurationLabel(id: SubscriptionTierId): string | null {
  if (id === 'freemium') return null
  return '1 mois'
}

export function SubscriptionPlansPage() {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { user } = useAuth()
  const { tier, setTier } = useSubscription()
  const { status: checkoutStatus, message: checkoutMessage, canRetry, retryFulfill } =
    useStripeCheckoutReturn()
  const {
    busy,
    error: payError,
    purchaseSubscription,
    restorePurchases,
    usesStoreBilling: storeBilling,
  } = useTalkFootPurchase()
  const [payingTier, setPayingTier] = useState<SubscriptionTierId | null>(null)
  const [restoreHint, setRestoreHint] = useState<string | null>(null)
  const isIos = nativePlatform() === 'ios'
  const showAppleDisclosures = storeBilling || usesStoreBilling()

  async function handleSubscribe(tierId: SubscriptionTierId) {
    if (!isPaidSubscriptionTier(tierId)) return
    if (!user?.id || user.isAnonymous) {
      window.location.assign('/login?next=/formules')
      return
    }
    setPayingTier(tierId)
    setRestoreHint(null)
    try {
      await purchaseSubscription(tierId)
    } finally {
      setPayingTier(null)
    }
  }

  async function handleRestore() {
    setRestoreHint(null)
    const out = await restorePurchases()
    if (!out.ok) {
      setRestoreHint(out.error || 'Restauration impossible.')
      return
    }
    if (out.tier) {
      setRestoreHint(`Achats restaurés — formule ${SUBSCRIPTION_PLANS[out.tier].name}.`)
    } else {
      setRestoreHint('Aucun abonnement actif trouvé pour ce compte App Store / Play.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 pb-10">
      <header className="space-y-2 text-center sm:text-left">
        <p
          className={cn(
            'text-[11px] font-black uppercase tracking-[0.2em]',
            L ? 'text-violet-700' : 'text-violet-300/90',
          )}
        >
          Formules Talk Foot
        </p>
        <h1 className={cn('text-2xl font-black sm:text-3xl', TF_TEXT_FG)}>
          Supporter · Ultra · Ambassadeur
        </h1>
        <p className={cn('max-w-2xl text-sm', TF_TEXT_MUTED)}>
          Supporter est gratuit. Ultra coûte 4,99 €/mois. Ambassadeur coûte 14,99 €/mois.{' '}
          {storeBilling || usesStoreBilling() ? (
            <>Paiement via Google Play / App Store.</>
          ) : (
            <>
              Paiement sécurisé par Stripe.
              {isStripePublishableConfigured() ? (
                stripeModeLabel() !== 'live' ? <> Mode test actif.</> : null
              ) : (
                <>
                  {' '}
                  Ajoute <code className={TF_TEXT_FG}>VITE_STRIPE_PUBLISHABLE_KEY</code> sur Vercel pour
                  activer le paiement.
                </>
              )}
            </>
          )}
        </p>
        {checkoutMessage ? (
          <div className="space-y-2">
            <p
              className={cn(
                'text-sm font-semibold',
                checkoutStatus === 'done' ? 'text-emerald-200/95' : 'text-amber-200/90',
              )}
            >
              {checkoutMessage}
            </p>
            {canRetry ? (
              <Button type="button" variant="soft" className="text-xs" onClick={retryFulfill}>
                Synchroniser mon achat
              </Button>
            ) : null}
          </div>
        ) : null}
        {payError ? (
          <p className={cn('text-sm font-semibold', L ? 'text-rose-700' : 'text-rose-200/95')}>
            {payError}
          </p>
        ) : null}
        {restoreHint ? (
          <p className={cn('text-sm font-semibold', L ? 'text-emerald-800' : 'text-emerald-200/90')}>
            {restoreHint}
          </p>
        ) : null}
        {user && (
          <p className={cn('text-sm font-semibold', L ? 'text-emerald-800' : 'text-emerald-200/90')}>
            Ta formule actuelle :{' '}
            <span className={TF_TEXT_FG}>{SUBSCRIPTION_PLANS[tier].name}</span>
          </p>
        )}
        <p className="pt-1">
          <Link
            to="/boutique/medailles"
            className={cn(
              'inline-flex min-h-11 items-center justify-center rounded-2xl bg-amber-400 px-5 py-2.5 text-sm font-black text-amber-950 shadow-md transition hover:bg-amber-300',
            )}
          >
            Acheter des médailles 🏅
          </Link>
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        {SUBSCRIPTION_TIER_ORDER.map((id) => {
          const plan = SUBSCRIPTION_PLANS[id]
          const isCurrent = tier === id
          const paid = isPaidSubscriptionTier(id)
          return (
            <Card
              key={id}
              className={cn(
                'relative overflow-hidden border-2 p-0',
                isCurrent ? 'border-emerald-400/60 ring-2 ring-emerald-400/25' : 'border-white/12',
              )}
            >
              <div className={cn('bg-gradient-to-br px-5 py-6 text-white', plan.accentClass)}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg leading-none" aria-hidden>
                      {plan.tierEmoji}
                    </p>
                    <h2 className="mt-1 text-xl font-black uppercase tracking-wide">
                      {plan.name}
                      {plan.nameHint ? (
                        <span className="ml-1.5 text-base font-black normal-case text-white/80">
                          ({plan.nameHint})
                        </span>
                      ) : null}
                    </h2>
                    {planDurationLabel(id) ? (
                      <p className="mt-1 text-xs font-bold uppercase tracking-wide text-white/80">
                        Durée : {planDurationLabel(id)}
                      </p>
                    ) : null}
                  </div>
                  {isCurrent && (
                    <Badge className="border-white/30 bg-white/20 text-white">Actif</Badge>
                  )}
                </div>
                {plan.priceLabel ? (
                  <p className="mt-1 text-2xl font-black">{plan.priceLabel}</p>
                ) : (
                  <p className="mt-1 text-2xl font-black">0 €</p>
                )}
                <p className="mt-2 text-sm text-white/85">{plan.tagline}</p>
              </div>
              <ul className="space-y-2.5 px-5 py-5">
                <li className={cn('text-xs font-black uppercase tracking-wide', TF_TEXT_MUTED)}>
                  Inclus
                </li>
                {plan.features
                  .filter((f) => f.included)
                  .map((f) => (
                    <li key={f.id} className={cn('flex gap-2 text-sm font-medium', TF_TEXT_FG)}>
                      <span aria-hidden className="shrink-0">
                        {plan.featureIcon ?? '✓'}
                      </span>
                      <span>
                        {f.label}
                        {f.comingSoon ? (
                          <span
                            className={cn(
                              'ml-1 text-[10px] font-bold uppercase',
                              L ? 'text-amber-700' : 'text-amber-300/90',
                            )}
                          >
                            (bientôt)
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
              </ul>

              {paid ? (
                <div
                  className={cn(
                    'space-y-2 border-t px-5 py-3 text-xs font-medium leading-relaxed',
                    L ? 'border-tf-grey-pastel/55 text-tf-app-muted' : 'border-white/10 text-white/75',
                  )}
                >
                  <p>
                    {showAppleDisclosures
                      ? `Renouvellement automatique, résiliable dans les réglages ${isIos ? 'Apple' : 'Google Play'}.`
                      : 'Renouvellement automatique chaque mois, résiliable à tout moment.'}
                  </p>
                  {showAppleDisclosures ? (
                    <p className="flex flex-wrap gap-x-3 gap-y-1">
                      <button
                        type="button"
                        className="font-bold text-tf-cta underline-offset-2 hover:underline"
                        onClick={() => void openExternalUrl(APPLE_EULA)}
                      >
                        Conditions d&apos;utilisation (CLUF)
                      </button>
                      <button
                        type="button"
                        className="font-bold text-tf-cta underline-offset-2 hover:underline"
                        onClick={() => void openExternalUrl(PRIVACY_URL)}
                      >
                        Politique de confidentialité
                      </button>
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div
                className={cn(
                  'border-t px-5 py-4',
                  L ? 'border-tf-grey-pastel/55' : 'border-white/10',
                )}
              >
                {id === 'freemium' ? (
                  <p className={cn('text-center text-xs', TF_TEXT_MUTED)}>Inclus à l’inscription</p>
                ) : storeBilling || isStripePublishableConfigured() ? (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      className="w-full"
                      disabled={busy || payingTier === id}
                      onClick={() => void handleSubscribe(id)}
                    >
                      {!user || user.isAnonymous
                        ? 'Se connecter pour s’abonner'
                        : payingTier === id
                          ? storeBilling
                            ? 'Achat store…'
                            : 'Redirection Stripe…'
                          : `S’abonner — ${plan.priceLabel}`}
                    </Button>
                    {import.meta.env.DEV && setTier && id !== tier ? (
                      <button
                        type="button"
                        className={cn(
                          'w-full text-center text-[11px] font-bold underline-offset-2 hover:underline',
                          TF_TEXT_MUTED,
                        )}
                        onClick={() => setTier(id as SubscriptionTierId)}
                      >
                        Tester {plan.name} sans payer (dev)
                      </button>
                    ) : null}
                  </div>
                ) : user ? (
                  <Button type="button" className="w-full" disabled>
                    {storeBilling ? 'Store non configuré' : 'Stripe non configuré'}
                  </Button>
                ) : (
                  <Link
                    to="/login?next=/formules"
                    className="block w-full rounded-xl bg-gradient-to-b from-sky-500 to-blue-600 py-2.5 text-center text-xs font-black text-white"
                  >
                    Se connecter pour s’abonner
                  </Link>
                )}
              </div>
            </Card>
          )
        })}
      </div>

      {showAppleDisclosures ? (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Button
            type="button"
            variant="soft"
            className="min-h-11 w-full max-w-sm sm:w-auto"
            disabled={busy}
            onClick={() => void handleRestore()}
          >
            Restaurer mes achats
          </Button>
        </div>
      ) : null}

      <Card className="space-y-3 border-white/10 bg-white/[0.04] p-5 text-sm text-white/75">
        <h3 className="font-black text-white">Bon à savoir</h3>
        <ul className="list-inside list-disc space-y-1.5">
          <li>
            <strong className="text-white">Jetons :</strong> ils servent aux pronos. Tu les gagnes en jouant.
          </li>
          <li>
            <strong className="text-white">Médailles :</strong> elles servent à la boutique. Tu peux les
            acheter, ou les recevoir avec Ultra et Ambassadeur.
          </li>
          <li>
            <strong className="text-white">Boutique :</strong> toutes les formules voient le même catalogue
            (maillots, shorts, chaussures, packs).
          </li>
          <li>
            <strong className={TF_TEXT_FG}>Tribune :</strong> le salon public d’un match. Tout le monde
            rejoint toutes les tribunes.
          </li>
          <li>
            <strong className={TF_TEXT_FG}>Salon privé :</strong> un groupe entre potes.
          </li>
          <li>
            <strong className={TF_TEXT_FG}>Supporter :</strong> tribunes de match, chat illimité, 1 débat
            par semaine, 1 salon privé.
          </li>
          <li>
            <strong className={TF_TEXT_FG}>Ultra :</strong> sans pub, badge Ultra, contour doré, 40
            médailles par mois, 1 débat par jour, 10 salons privés.
          </li>
          <li>
            <strong className={TF_TEXT_FG}>Ambassadeur :</strong> badge Ambassadeur, 150 médailles par
            mois, débats et salons privés illimités.
          </li>
        </ul>
        <Link
          to={user && !user.isAnonymous ? '/profile' : '/'}
          className={cn(
            'inline-block text-sm font-semibold hover:underline',
            L ? 'text-tf-electric' : 'text-sky-300',
          )}
        >
          {user && !user.isAnonymous ? '← Retour au profil' : '← Retour à l’accueil'}
        </Link>
      </Card>

      {storeBilling || usesStoreBilling() ? (
        <StoreRefundHelpPanel />
      ) : (
        <StripeRefundRequestPanel purchaseKind="subscription" />
      )}
    </div>
  )
}
