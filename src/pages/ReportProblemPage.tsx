import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useAppearance } from '../contexts/AppearanceContext'
import { useTalkFootChatActorId } from '../hooks/useTalkFootChatActorId'
import { useTalkFootCloudSession } from '../hooks/useTalkFootCloudSession'
import { getSupabaseBrowserClient } from '../lib/supabase/client'
import { ensureAnonymousChatSessionForSend } from '../lib/supabase/ensureSession'
import { isSupabaseConfigured } from '../lib/supabase/isEnabled'
import {
  submitAppReport,
  USER_REPORT_REASONS,
  type UserReportReasonId,
} from '../lib/supabase/userReports'
import { LEGAL_CONTACT_EMAIL } from '../constants/siteLegal'
import { cn } from '../utils/cn'
import { TF_TEXT_FG, TF_TEXT_MUTED } from '../theme/appearanceClasses'
import { TF_FOCUS_VISIBLE } from '../theme/designSystem'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'

const SUCCESS_MSG = 'Merci, notre équipe va examiner ton signalement.'

/**
 * Formulaire in-app « Signaler un problème / Nous contacter » (pas de mailto).
 * Accessible aux invités via session anonyme.
 */
export function ReportProblemPage() {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const { user } = useAuth()
  const reporterActorId = useTalkFootChatActorId()
  const { ensureCloudSession } = useTalkFootCloudSession()
  const [reasonId, setReasonId] = useState<UserReportReasonId>('other')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const submit = async () => {
    setHint(null)
    if (!details.trim()) {
      setHint('Décris le problème (champ texte obligatoire).')
      return
    }
    if (!isSupabaseConfigured()) {
      setHint('Service indisponible. Réessaie plus tard ou écris à ' + LEGAL_CONTACT_EMAIL)
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setHint('Service indisponible pour le moment.')
      return
    }

    setBusy(true)
    let reporterId = reporterActorId
    let anonymous = Boolean(user?.isAnonymous) || !user
    if (!reporterId) {
      let session = await ensureCloudSession()
      if (!session?.user) {
        session = await ensureAnonymousChatSessionForSend(sb, {
          displayName: user?.displayName || 'Invité',
          forceForSend: true,
        })
      }
      reporterId = session?.user?.id ?? user?.id ?? null
      if (session?.user?.is_anonymous) anonymous = true
    }
    if (!reporterId) {
      setBusy(false)
      setHint('Session en cours — réessaie dans une seconde.')
      return
    }

    const out = await submitAppReport(sb, {
      reporterId,
      reporterIsAnonymous: anonymous,
      reasonId,
      details,
      targetType: 'problem',
      targetId: `problem:${Date.now()}`,
    })
    setBusy(false)
    if (!out.ok) {
      setHint(out.error)
      return
    }
    setDone(true)
    setHint(SUCCESS_MSG)
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-6 pb-10">
      <header className="space-y-2">
        <p className={cn('text-[11px] font-black uppercase tracking-[0.18em]', TF_TEXT_MUTED)}>
          Assistance
        </p>
        <h1 className={cn('text-2xl font-black', TF_TEXT_FG)}>Signaler un problème</h1>
        <p className={cn('text-sm font-medium', TF_TEXT_MUTED)}>
          Formulaire dans l’application — pas besoin de compte. Notre équipe reçoit ton message
          directement.
        </p>
      </header>

      <Card className={cn('space-y-4 p-5', L ? 'border-tf-dark/10' : 'border-white/12')}>
        {done ? (
          <p className={cn('text-sm font-semibold', L ? 'text-emerald-800' : 'text-emerald-200')}>
            {hint}
          </p>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className={cn('text-xs font-black uppercase tracking-wide', TF_TEXT_MUTED)}>
                Motif
              </legend>
              {USER_REPORT_REASONS.map((r) => (
                <label
                  key={r.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold',
                    L ? 'border-tf-dark/10 bg-white' : 'border-white/15 bg-white/5',
                    reasonId === r.id && 'ring-2 ring-sky-500/40',
                  )}
                >
                  <input
                    type="radio"
                    name="tf-problem-reason"
                    className="accent-sky-500"
                    checked={reasonId === r.id}
                    onChange={() => setReasonId(r.id)}
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>

            <label className="block">
              <span className={cn('text-xs font-black uppercase tracking-wide', TF_TEXT_MUTED)}>
                Message
              </span>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
                rows={5}
                placeholder="Décris le problème, le contenu ou le compte concerné…"
                className={cn(
                  'mt-1.5 w-full resize-y rounded-xl border px-3 py-2 text-sm font-medium outline-none',
                  TF_FOCUS_VISIBLE,
                  L
                    ? 'border-tf-dark/10 bg-tf-grey-pastel/20 text-tf-dark'
                    : 'border-white/15 bg-white/5 text-white',
                )}
              />
            </label>

            {hint ? <p className="text-xs font-semibold text-rose-500">{hint}</p> : null}

            <Button type="button" className="w-full" disabled={busy} onClick={() => void submit()}>
              {busy ? 'Envoi…' : 'Envoyer'}
            </Button>
          </>
        )}

        <p className={cn('text-xs font-medium', TF_TEXT_MUTED)}>
          Contact e-mail (hors appli) : {LEGAL_CONTACT_EMAIL} ·{' '}
          <Link to="/child-safety" className="font-bold text-tf-cta underline-offset-2 hover:underline">
            Sécurité enfants
          </Link>
        </p>
      </Card>
    </div>
  )
}
