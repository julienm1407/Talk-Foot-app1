import { Link } from 'react-router-dom'
import { nativePlatform } from '../../utils/nativePlatform'
import { openExternalUrl } from '../../mobile/openExternalUrl'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'

const APPLE_REFUND = 'https://reportaproblem.apple.com'
const GOOGLE_REFUND = 'https://support.google.com/googleplay/answer/2479637'

export function StoreRefundHelpPanel({ className }: { className?: string }) {
  const platform = nativePlatform()
  const storeLabel = platform === 'ios' ? 'l’App Store' : platform === 'android' ? 'Google Play' : 'l’App Store / Google Play'
  const refundUrl = platform === 'android' ? GOOGLE_REFUND : APPLE_REFUND

  return (
    <div
      className={cn(
        'rounded-2xl border border-white/15 bg-black/30 px-4 py-3 text-left',
        className,
      )}
    >
      <p className="text-xs font-bold text-amber-100/95">Remboursement</p>
      <p className="mt-1 text-[11px] font-medium leading-relaxed text-amber-100/75">
        Pour un remboursement, passe par {storeLabel}
        {platform === 'ios' ? ' (reportaproblem.apple.com)' : ''}. Les achats de l’app passent
        uniquement par Apple ou Google.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={cn(
            'inline-flex min-h-9 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-950/60 px-4 py-2 text-xs font-black text-amber-50',
            TF_FOCUS_VISIBLE,
          )}
          onClick={() => void openExternalUrl(refundUrl)}
        >
          Demander un remboursement
        </button>
        <Link
          to="/signaler"
          className={cn(
            'inline-flex min-h-9 items-center justify-center rounded-xl border border-white/20 px-4 py-2 text-xs font-black text-amber-50',
            TF_FOCUS_VISIBLE,
          )}
        >
          Support in-app
        </Link>
      </div>
    </div>
  )
}
