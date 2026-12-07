import type { SupabaseClient } from '@supabase/supabase-js'

export type AppUpdateConfig = {
  minVersionAndroid: string
  minVersionIos: string
  whatsNewTitle: string
  whatsNewItems: string[]
}

function asItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, 3)
}

export function parseAppUpdateConfig(raw: unknown): AppUpdateConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    minVersionAndroid: String(o.min_version_android ?? o.minVersionAndroid ?? '0').trim() || '0',
    minVersionIos: String(o.min_version_ios ?? o.minVersionIos ?? '0').trim() || '0',
    whatsNewTitle: String(o.whats_new_title ?? o.whatsNewTitle ?? 'Nouveautés').trim() || 'Nouveautés',
    whatsNewItems: asItems(o.whats_new_items ?? o.whatsNewItems),
  }
}

export async function fetchAppUpdateConfig(sb: SupabaseClient): Promise<AppUpdateConfig | null> {
  const { data, error } = await sb.from('app_update_config').select('*').eq('id', 1).maybeSingle()
  if (error || !data) return null
  return parseAppUpdateConfig(data)
}

export async function saveAppUpdateConfig(
  sb: SupabaseClient,
  next: AppUpdateConfig,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await sb
    .from('app_update_config')
    .update({
      min_version_android: next.minVersionAndroid.trim() || '0',
      min_version_ios: next.minVersionIos.trim() || '0',
      whats_new_title: next.whatsNewTitle.trim() || 'Nouveautés',
      whats_new_items: next.whatsNewItems.map((s) => s.trim()).filter(Boolean).slice(0, 3),
    })
    .eq('id', 1)
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}
