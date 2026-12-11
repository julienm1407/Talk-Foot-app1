import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useNativeStoreUpdate } from '../../hooks/useNativeStoreUpdate'
import { getModalPortalRoot } from '../../utils/modalPortalRoot'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'

export function StoreUpdateHost() {
  const { pathname } = useLocation()
  const isChannel = pathname.startsWith('/channel/')
  const {
    ui,
    dismissOptional,
    startOptional,
    startCritical,
    completeReady,
    dismissWhatsNew,
  } = useNativeStoreUpdate()

  if (ui.kind === 'none') return null
  if (typeof document === 'undefined') return null
  const portal = getModalPortalRoot() ?? document.body

  const bannerPos = isChannel
    ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
    : 'bottom-[calc(4.4rem+env(safe-area-inset-bottom,0px))]'

  if (ui.kind === 'critical') {
    return createPortal(
      <div
        className="pointer-events-auto fixed inset-0 z-[2147482950] flex items-center justify-center bg-[#011e33]/92 px-5"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tf-update-critical-title"
        data-tf-modal="true"
      >
        <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-white p-6 text-tf-dark shadow-2xl">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-600">Obligatoire</p>
          <h2 id="tf-update-critical-title" className="mt-2 font-display text-2xl font-black leading-tight">
            FAIS LA MISE À JOUR
          </h2>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-600">
            Cette version n’est plus supportée. Installe {ui.versionLabel} pour continuer à utiliser Talk Foot.
          </p>
          <button
            type="button"
            className={cn(
              TF_FOCUS_VISIBLE,
              'mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-tf-cta px-4 text-sm font-black text-white',
            )}
            onClick={() => void startCritical()}
          >
            Mettre à jour
          </button>
        </div>
      </div>,
      portal,
    )
  }

  if (ui.kind === 'whatsNew') {
    return createPortal(
      <div
        className="pointer-events-auto fixed inset-0 z-[2147482950] flex items-end justify-center bg-[#011e33]/55 p-4 sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tf-whats-new-title"
        data-tf-modal="true"
      >
        <button type="button" className="absolute inset-0" aria-label="Fermer" onClick={() => void dismissWhatsNew()} />
        <div className="relative z-10 w-full max-w-sm rounded-3xl border border-white/20 bg-white p-5 text-tf-dark shadow-2xl">
          <h2 id="tf-whats-new-title" className="font-display text-xl font-black">
            {ui.title}
          </h2>
          <ul className="mt-3 space-y-2 text-sm font-semibold text-slate-700">
            {ui.items.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="text-sky-600" aria-hidden>
                  ·
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={cn(
              TF_FOCUS_VISIBLE,
              'mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-tf-dark px-4 text-sm font-black text-white',
            )}
            onClick={() => void dismissWhatsNew()}
          >
            OK
          </button>
        </div>
      </div>,
      portal,
    )
  }

  if (ui.kind === 'optional') {
    return createPortal(
      <div
        className="pointer-events-auto fixed inset-0 z-[2147482950] flex items-center justify-center bg-[#011e33]/70 px-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tf-update-optional-title"
        data-tf-modal="true"
      >
        <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-white p-6 text-tf-dark shadow-2xl">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-sky-700">
            Version {ui.versionLabel}
          </p>
          <h2 id="tf-update-optional-title" className="mt-2 font-display text-2xl font-black leading-tight">
            FAIS LA MISE À JOUR
          </h2>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-600">
            Une nouvelle version t’attend sur le store. Tu peux l’installer maintenant, ou plus tard.
          </p>
          <button
            type="button"
            className={cn(
              TF_FOCUS_VISIBLE,
              'mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-tf-cta px-4 text-sm font-black text-white',
            )}
            onClick={() => void startOptional()}
          >
            Mettre à jour
          </button>
          <button
            type="button"
            className={cn(
              TF_FOCUS_VISIBLE,
              'mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-tf-dark px-4 text-sm font-black text-white',
            )}
            onClick={dismissOptional}
          >
            Plus tard
          </button>
        </div>
      </div>,
      portal,
    )
  }

  const label =
    ui.kind === 'ready'
      ? 'Mise à jour prête · Redémarrer'
      : 'Téléchargement de la mise à jour…'

  return createPortal(
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 z-[2147482880] flex justify-center px-3',
        bannerPos,
      )}
      role="status"
    >
      <div
        className={cn(
          'pointer-events-auto flex w-full max-w-lg items-center gap-2 rounded-2xl px-3 py-2.5 shadow-lg',
          'border border-sky-400/40 bg-[#072033]/95 text-white backdrop-blur-md',
        )}
      >
        <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug">{label}</p>
        {ui.kind === 'ready' ? (
          <button
            type="button"
            className={cn(
              TF_FOCUS_VISIBLE,
              'shrink-0 rounded-xl bg-tf-cta px-3 py-1.5 text-[12px] font-black text-white',
            )}
            onClick={() => void completeReady()}
          >
            Redémarrer
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
