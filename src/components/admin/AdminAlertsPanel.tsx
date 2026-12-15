import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { getSupabaseBrowserClient } from '../../lib/supabase/client'
import {
  resolveAdminAlert,
  type AdminAlertRow,
} from '../../lib/supabase/adminAlerts'
import { cn } from '../../utils/cn'

const ACTION_LABEL = {
  restore: 'Restaurer',
  remove: 'Supprimer',
  ban: 'Bannir',
  done: 'Marquer traité',
} as const

export function AdminAlertsPanel({
  alerts,
  onChanged,
}: {
  alerts: AdminAlertRow[]
  onChanged: () => void
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const openCount = alerts.filter((a) => !a.readAt).length

  const run = async (alert: AdminAlertRow, action: keyof typeof ACTION_LABEL) => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    if (action === 'ban' && !alert.reportedUserId) {
      setHint('Aucun compte à bannir sur cette alerte.')
      return
    }
    if (action === 'remove' || action === 'ban') {
      const label = action === 'ban' ? 'Bannir ce compte ?' : 'Supprimer ce contenu ?'
      if (!window.confirm(label)) return
    }
    setBusyId(alert.id)
    setHint(null)
    const out = await resolveAdminAlert(sb, { alertId: alert.id, action })
    setBusyId(null)
    if (!out.ok) {
      setHint(out.error)
      return
    }
    onChanged()
  }

  return (
    <Card className="p-4">
      <h2 className="font-display text-lg font-black text-tf-app-fg">Alertes</h2>
      <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
        Signalements « contenu sexuel / mineur ». Les non traitées sont en haut.
        {openCount > 0 ? ` ${openCount} en attente.` : ''}
      </p>
      {hint ? <p className="mt-2 text-xs font-semibold text-rose-600">{hint}</p> : null}
      <div className="mt-3 space-y-2">
        {alerts.length === 0 ? (
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Aucune alerte.</p>
        ) : (
          alerts.map((a) => {
            const open = !a.readAt
            return (
              <div
                key={a.id}
                className={cn(
                  'rounded-xl border px-3 py-2',
                  open
                    ? 'border-rose-400 bg-rose-50 dark:border-rose-500/50 dark:bg-rose-950/40'
                    : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900',
                )}
              >
                <p className="text-sm font-black text-slate-900 dark:text-slate-100">
                  {open ? 'Non traitée · ' : 'Traitée · '}
                  {a.title}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {a.targetType || '—'}
                  {a.targetId ? ` · ${a.targetId.slice(0, 8)}` : ''} · auteur {a.reportedUserId || '—'} ·
                  signaleur {a.reporterId || '—'}
                </p>
                {a.contentPreview ? (
                  <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{a.contentPreview}</p>
                ) : null}
                {a.body ? (
                  <p className="mt-1 whitespace-pre-wrap text-xs font-medium text-slate-700 dark:text-slate-200">
                    {a.body}
                  </p>
                ) : null}
                <p className="mt-1 text-[10px] font-semibold text-slate-500">
                  {new Date(a.createdAt).toLocaleString('fr-FR')}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {a.linkPath ? (
                    <Link
                      to={a.linkPath}
                      className="rounded-lg px-2 py-1 text-xs font-black text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
                    >
                      Voir le contenu
                    </Link>
                  ) : (
                    <span className="px-2 py-1 text-xs font-semibold text-slate-500">Pas de lien public</span>
                  )}
                  {(['restore', 'remove', 'ban', 'done'] as const).map((action) => (
                    <Button
                      key={action}
                      variant="ghost"
                      className="rounded-lg px-2 py-1 text-xs"
                      disabled={busyId === a.id || (action === 'ban' && !a.reportedUserId)}
                      onClick={() => void run(a, action)}
                    >
                      {ACTION_LABEL[action]}
                    </Button>
                  ))}
                </div>
              </div>
            )
          })
        )}
      </div>
    </Card>
  )
}
