import { Link } from 'react-router-dom'
import { nativePlatform, usesStoreBilling } from '../../utils/nativePlatform'
import { openExternalUrl } from '../../mobile/openExternalUrl'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'

const APPLE_SUBS = 'https://apps.apple.com/account/subscriptions'
const GOOGLE_SUBS = 'https://play.google.com/store/account/subscriptions'

export function ManageSubscriptionButton({ className }: { className?: string }) {
  const platform = nativePlatform()

  if (usesStoreBilling()) {
    const url = platform === 'android' ? GOOGLE_SUBS : APPLE_SUBS
    return (
      <button
        type="button"
        className={cn(
          TF_FOCUS_VISIBLE,
          'inline-flex min-h-11 items-center justify-center rounded-2xl border px-4 py-2.5 text-sm font-black',
          className,
        )}
        onClick={() => void openExternalUrl(url)}
      >
        Gérer / résilier mon abonnement
      </button>
    )
  }

  return (
    <Link
      to="/signaler"
      className={cn(
        TF_FOCUS_VISIBLE,
        'inline-flex min-h-11 items-center justify-center rounded-2xl border px-4 py-2.5 text-sm font-black',
        className,
      )}
    >
      Gérer / résilier mon abonnement
    </Link>
  )
}
