import type { SupabaseClient } from '@supabase/supabase-js'

/** Motifs exigés Google Play Child Safety / UGC. */
export const USER_REPORT_REASONS = [
  {
    id: 'child_sexual',
    label: 'Contenu sexuel / impliquant un mineur',
    csam: true,
  },
  { id: 'harassment', label: 'Harcèlement', csam: false },
  { id: 'hate', label: 'Haine / insultes', csam: false },
  { id: 'spam', label: 'Spam', csam: false },
  { id: 'other', label: 'Autre', csam: false },
] as const

export type UserReportReasonId = (typeof USER_REPORT_REASONS)[number]['id']

export type ReportTargetType = 'user' | 'message' | 'comment' | 'debate' | 'problem' | 'other'

export type UserReportRow = {
  id: string
  reporterId: string
  reportedUserId: string | null
  reportedDisplayName: string | null
  reason: string
  reasonCode: string | null
  details: string | null
  targetType: ReportTargetType
  targetId: string | null
  isCsam: boolean
  contentHidden: boolean
  status: 'open' | 'reviewed' | 'dismissed'
  createdAt: string
  reporterIsAnonymous: boolean
}

function reasonMeta(id: UserReportReasonId) {
  return USER_REPORT_REASONS.find((r) => r.id === id) ?? USER_REPORT_REASONS[USER_REPORT_REASONS.length - 1]!
}

export async function submitAppReport(
  sb: SupabaseClient,
  input: {
    reporterId: string
    reporterIsAnonymous?: boolean
    reportedUserId?: string | null
    reportedDisplayName?: string
    reasonId: UserReportReasonId
    details?: string
    targetType?: ReportTargetType
    targetId?: string | null
  },
): Promise<{ ok: true; reportId?: string; csamHeld?: boolean } | { ok: false; error: string }> {
  const reporterId = input.reporterId.trim()
  if (!reporterId) return { ok: false, error: 'Session requise pour signaler.' }

  const reportedUserId = input.reportedUserId?.trim() || null
  if (reportedUserId && reporterId === reportedUserId) {
    return { ok: false, error: 'Tu ne peux pas te signaler toi-même.' }
  }

  const meta = reasonMeta(input.reasonId)
  if (input.reasonId === 'other' && !input.details?.trim()) {
    return { ok: false, error: 'Précise le motif dans le champ texte.' }
  }

  const targetType: ReportTargetType = input.targetType ?? (reportedUserId ? 'user' : 'problem')
  const targetId = input.targetId?.trim() || reportedUserId

  const { data, error } = await sb
    .from('user_reports')
    .insert({
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      reported_display_name: input.reportedDisplayName?.trim() || null,
      reason: meta.label,
      reason_code: meta.id,
      details: input.details?.trim() || null,
      status: 'open',
      target_type: targetType,
      target_id: targetId,
      is_csam: meta.csam,
      content_hidden: meta.csam,
      reporter_is_anonymous: Boolean(input.reporterIsAnonymous),
      admin_notified_at: meta.csam ? new Date().toISOString() : null,
    })
    .select('id')
    .maybeSingle()

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'Tu as déjà envoyé un signalement similaire aujourd’hui.' }
    }
    return { ok: false, error: error.message || 'Signalement impossible.' }
  }

  const reportId = data && typeof data === 'object' && 'id' in data ? String((data as { id: unknown }).id) : undefined

  if (meta.csam && targetId) {
    await sb.from('content_moderation_holds').upsert(
      {
        target_type: targetType === 'problem' ? 'other' : targetType,
        target_id: targetId,
        report_id: reportId ?? null,
        reason: 'csam_hold',
        released_at: null,
      },
      { onConflict: 'target_type,target_id' },
    )
    await sb.from('admin_alerts').insert({
      kind: 'csam_report',
      title: 'Signalement CSAM / mineur — action immédiate',
      body: [
        `Motif: ${meta.label}`,
        reportedUserId ? `Utilisateur signalé: ${reportedUserId}` : null,
        targetType ? `Cible: ${targetType} ${targetId ?? ''}`.trim() : null,
        input.details?.trim() ? `Détails: ${input.details.trim()}` : null,
        `Reporter: ${reporterId}${input.reporterIsAnonymous ? ' (anonyme)' : ''}`,
      ]
        .filter(Boolean)
        .join('\n'),
      report_id: reportId ?? null,
    })
  }

  return { ok: true, reportId, csamHeld: meta.csam }
}

/** @deprecated Utiliser {@link submitAppReport} */
export async function reportUser(
  sb: SupabaseClient,
  input: {
    reporterId: string
    reportedUserId: string
    reportedDisplayName?: string
    reasonId: UserReportReasonId
    details?: string
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const out = await submitAppReport(sb, {
    ...input,
    targetType: 'user',
    targetId: input.reportedUserId,
  })
  if (!out.ok) return out
  return { ok: true }
}

export async function fetchUserReportsForModeration(sb: SupabaseClient): Promise<UserReportRow[]> {
  const { data, error } = await sb
    .from('user_reports')
    .select(
      'id,reporter_id,reported_user_id,reported_display_name,reason,reason_code,details,status,created_at,target_type,target_id,is_csam,content_hidden,reporter_is_anonymous',
    )
    .order('created_at', { ascending: false })
    .limit(300)
  if (error || !data) return []
  return (data as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    reporterId: String(r.reporter_id),
    reportedUserId: r.reported_user_id != null ? String(r.reported_user_id) : null,
    reportedDisplayName: r.reported_display_name != null ? String(r.reported_display_name) : null,
    reason: String(r.reason),
    reasonCode: r.reason_code != null ? String(r.reason_code) : null,
    details: r.details != null ? String(r.details) : null,
    targetType: (r.target_type as ReportTargetType) ?? 'user',
    targetId: r.target_id != null ? String(r.target_id) : null,
    isCsam: Boolean(r.is_csam),
    contentHidden: Boolean(r.content_hidden),
    status: (r.status as UserReportRow['status']) ?? 'open',
    createdAt: String(r.created_at),
    reporterIsAnonymous: Boolean(r.reporter_is_anonymous),
  }))
}

export async function updateUserReportStatus(
  sb: SupabaseClient,
  input: { reportId: string; status: UserReportRow['status'] },
): Promise<boolean> {
  const { error } = await sb.from('user_reports').update({ status: input.status }).eq('id', input.reportId)
  return !error
}

export async function banUserProfile(sb: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await sb.from('profiles').update({ moderation_status: 'banned' }).eq('id', userId)
  return !error
}

export async function releaseContentHold(
  sb: SupabaseClient,
  input: { targetType: string; targetId: string },
): Promise<boolean> {
  const { error } = await sb
    .from('content_moderation_holds')
    .update({ released_at: new Date().toISOString() })
    .eq('target_type', input.targetType)
    .eq('target_id', input.targetId)
    .is('released_at', null)
  return !error
}

export async function fetchActiveContentHolds(
  sb: SupabaseClient,
): Promise<Array<{ targetType: string; targetId: string }>> {
  const { data, error } = await sb
    .from('content_moderation_holds')
    .select('target_type,target_id')
    .is('released_at', null)
    .limit(2000)
  if (error || !data) return []
  return (data as Array<Record<string, unknown>>).map((r) => ({
    targetType: String(r.target_type),
    targetId: String(r.target_id),
  }))
}
