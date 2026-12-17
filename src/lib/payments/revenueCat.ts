import {
  Purchases,
  LOG_LEVEL,
  PRODUCT_CATEGORY,
  type PurchasesPackage,
  type PurchasesStoreProduct,
} from '@revenuecat/purchases-capacitor'
import {
  medalsForPackId,
  isRevenueCatTestStoreKey,
  revenueCatApiKeyForPlatform,
  revenueCatPackageForSubscription,
  revenueCatProductForMedalPack,
  subscriptionTierFromEntitlements,
} from '../../config/revenueCatCatalog'
import { nativePlatform, usesStoreBilling } from '../../utils/nativePlatform'
import type { SubscriptionTierId } from '../../types/subscription'

let configured = false
let configurePromise: Promise<{ ok: true } | { ok: false; error: string }> | null = null

export function isRevenueCatReady(): boolean {
  return configured && usesStoreBilling()
}

async function resolveApiKey(platform: 'ios' | 'android'): Promise<string | null> {
  return revenueCatApiKeyForPlatform(platform)
}

/** À appeler une fois au boot natif (voir `initCapacitorShell`). */
export function configureRevenueCat(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!configurePromise) configurePromise = configureRevenueCatOnce()
  return configurePromise
}

async function configureRevenueCatOnce(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!usesStoreBilling()) return { ok: false, error: 'not_native' }
  if (configured) return { ok: true }

  const platform = nativePlatform()
  if (platform === 'web') return { ok: false, error: 'not_native' }

  const apiKey = await resolveApiKey(platform)
  if (import.meta.env.PROD && isRevenueCatTestStoreKey(apiKey)) {
    console.error(
      `[Talk Foot] Clé RevenueCat test_ refusée au démarrage (${platform}, build de production). Elle n’est pas utilisée. Android : goog_… — iOS : appl_…`,
    )
    return { ok: false, error: 'teststore_key' }
  }
  if (!apiKey) {
    return { ok: false, error: 'revenuecat_key_missing' }
  }

  try {
    if (import.meta.env.DEV) {
      await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG })
    }
    await Purchases.configure({ apiKey })
    configured = true
    return { ok: true }
  } catch (err) {
    configurePromise = null
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, error: message || 'configure_failed' }
  }
}

async function ensureReady(): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = await configureRevenueCat()
  if (!cfg.ok) return cfg
  if (!isRevenueCatReady()) return { ok: false, error: 'revenuecat_not_ready' }
  return { ok: true }
}

/** Lie le compte Talk Foot à RevenueCat (après login). */
export async function identifyRevenueCatUser(appUserId: string): Promise<void> {
  const cfg = await ensureReady()
  if (!cfg.ok || !appUserId.trim()) return
  try {
    await Purchases.logIn({ appUserID: appUserId.trim() })
  } catch {
    /* ignore — achats anonymes toujours possibles */
  }
}

export async function logoutRevenueCatUser(): Promise<void> {
  if (!isRevenueCatReady()) return
  try {
    await Purchases.logOut()
  } catch {
    /* ignore */
  }
}

async function currentOfferingPackages(): Promise<PurchasesPackage[]> {
  const offerings = await Purchases.getOfferings()
  return offerings.current?.availablePackages ?? []
}

/** Abonnement : package RevenueCat (`ultra_monthly` / `ambassador_monthly`), pas le product id Play. */
async function findSubscriptionPackage(packageIdentifier: string): Promise<PurchasesPackage | null> {
  const packages = await currentOfferingPackages()
  return packages.find((p) => p.identifier === packageIdentifier) ?? null
}

/**
 * Google Play n’achète un abonnement que via une option (base plan + offre).
 * purchasePackage échoue si aucune offre n’est marquée rétrocompatible.
 */
async function purchaseAndroidSubscriptionOption(product: PurchasesStoreProduct): Promise<boolean> {
  if (nativePlatform() !== 'android') return false
  const option = product.defaultOption ?? product.subscriptionOptions?.[0] ?? null
  if (!option) return false
  await Purchases.purchaseSubscriptionOption({ subscriptionOption: option })
  return true
}

async function purchaseSubscriptionPackage(packageIdentifier: string): Promise<void> {
  const pkg = await findSubscriptionPackage(packageIdentifier)
  if (!pkg) {
    const err = new Error('product_not_in_offering')
    err.name = 'product_not_in_offering'
    throw err
  }
  if (await purchaseAndroidSubscriptionOption(pkg.product)) return
  await Purchases.purchasePackage({ aPackage: pkg })
}

/**
 * Packs médailles : produits consommables, absents de l’offering Current.
 * Achat par product id store (`talkfoot_medals_20`, …) via getProducts.
 */
async function purchaseMedalProduct(productId: string): Promise<void> {
  const { products } = await Purchases.getProducts({
    productIdentifiers: [productId],
    type: PRODUCT_CATEGORY.NON_SUBSCRIPTION,
  })
  const product =
    products.find((p) => p.identifier === productId || p.identifier.startsWith(`${productId}:`)) ??
    products[0]
  if (!product) {
    const err = new Error('product_not_in_offering')
    err.name = 'product_not_in_offering'
    throw err
  }
  await Purchases.purchaseStoreProduct({ product })
}

function storeErrorMessage(err: unknown): string {
  if (err instanceof Error && (err.name === 'product_not_in_offering' || err.name === 'play_offering_empty')) {
    return err.name
  }
  if (typeof err === 'string' && err.trim()) return err.trim()
  if (err && typeof err === 'object') {
    const o = err as {
      message?: string
      code?: string | number
      underlyingErrorMessage?: string
      readableErrorCode?: string
    }
    const parts = [o.message, o.underlyingErrorMessage, o.readableErrorCode]
      .map((p) => (typeof p === 'string' ? p.trim() : ''))
      .filter(Boolean)
    if (o.code !== undefined && o.code !== '') parts.push(`code ${String(o.code)}`)
    if (parts.length) return parts.join(' — ')
  }
  return err instanceof Error ? err.message : 'purchase_failed'
}

function isUserCancelled(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : ''
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return (
    code === '1' ||
    code === 'PURCHASE_CANCELLED' ||
    /cancel/i.test(msg) ||
    /annul/i.test(msg)
  )
}

export type StorePurchaseResult =
  | { ok: true; kind: 'subscription'; tier: SubscriptionTierId }
  | { ok: true; kind: 'medal_pack'; packId: string; medals: number }
  | { ok: false; error: string; cancelled?: boolean }

export async function purchaseSubscriptionWithStore(
  tier: Exclude<SubscriptionTierId, 'freemium'>,
): Promise<StorePurchaseResult> {
  const ready = await ensureReady()
  if (!ready.ok) return { ok: false, error: ready.error }
  const packageIdentifier = revenueCatPackageForSubscription(tier)
  if (!packageIdentifier) return { ok: false, error: 'unknown_product' }

  try {
    await purchaseSubscriptionPackage(packageIdentifier)
    const { customerInfo } = await Purchases.getCustomerInfo()
    const active = Object.keys(customerInfo.entitlements.active ?? {})
    const fromEntitlements = subscriptionTierFromEntitlements(active)
    return { ok: true, kind: 'subscription', tier: fromEntitlements ?? tier }
  } catch (err) {
    if (isUserCancelled(err)) return { ok: false, error: 'cancelled', cancelled: true }
    return { ok: false, error: storeErrorMessage(err) }
  }
}

export async function purchaseMedalPackWithStore(packId: string): Promise<StorePurchaseResult> {
  const ready = await ensureReady()
  if (!ready.ok) return { ok: false, error: ready.error }
  const productId = revenueCatProductForMedalPack(packId)
  const medals = medalsForPackId(packId)
  if (!productId || medals <= 0) return { ok: false, error: 'unknown_pack' }

  try {
    await purchaseMedalProduct(productId)
    return { ok: true, kind: 'medal_pack', packId, medals }
  } catch (err) {
    if (isUserCancelled(err)) return { ok: false, error: 'cancelled', cancelled: true }
    return { ok: false, error: storeErrorMessage(err) }
  }
}

export async function restoreStorePurchases(): Promise<
  { ok: true; tier: SubscriptionTierId | null } | { ok: false; error: string }
> {
  const ready = await ensureReady()
  if (!ready.ok) return { ok: false, error: ready.error }
  try {
    const { customerInfo } = await Purchases.restorePurchases()
    const active = Object.keys(customerInfo.entitlements.active ?? {})
    return { ok: true, tier: subscriptionTierFromEntitlements(active) }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, error: message || 'restore_failed' }
  }
}
