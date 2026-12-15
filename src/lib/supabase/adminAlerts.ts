import type { SupabaseClient } from '@supabase/supabase-js'

export type AdminAlertRow = {
  id: string
  kind: string
  title: string
  body: string | null
  reportId: string | null
  targetType: string | null
  targetId: string | null
  reportedUserId: string | null
  reporterId: string | null
  linkPath: string | null
  contentPreview: string | null
  createdAt: string
  readAt: string | null
}

export async function fetchAdminAlerts(sb: SupabaseClient): Promise<AdminAlertRow[]> {
  const { data, error } = await sb
    .from('admin_alerts')
    .select(
      'id,kind,title,body,report_id,target_type,target_id,reported_user_id,reporter_id,link_path,content_preview,created_at,read_at',
    )
    .order('read_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: false })
    .limit(200)
  if (error || !data) return []
  return (data as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    kind: String(r.kind ?? ''),
    title: String(r.title ?? ''),
    body: r.body != null ? String(r.body) : null,
    reportId: r.report_id != null ? String(r.report_id) : null,
    targetType: r.target_type != null ? String(r.target_type) : null,
    targetId: r.target_id != null ? String(r.target_id) : null,
    reportedUserId: r.reported_user_id != null ? String(r.reported_user_id) : null,
    reporterId: r.reporter_id != null ? String(r.reporter_id) : null,
    linkPath: r.link_path != null ? String(r.link_path) : null,
    contentPreview: r.content_preview != null ? String(r.content_preview) : null,
    createdAt: String(r.created_at),
    readAt: r.read_at != null ? String(r.read_at) : null,
  }))
}

export async function resolveAdminAlert(
  sb: SupabaseClient,
  input: { alertId: string; action: 'restore' | 'remove' | 'ban' | 'done' },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await sb.rpc('talkfoot_admin_resolve_alert', {
    p_alert_id: input.alertId,
    p_action: input.action,
  })
  if (error) return { ok: false, error: error.message || 'Action impossible.' }
  const payload = data as { ok?: boolean; error?: string } | null
  if (payload && payload.ok === false) {
    return { ok: false, error: payload.error || 'Action refusée.' }
  }
  return { ok: true }
}
