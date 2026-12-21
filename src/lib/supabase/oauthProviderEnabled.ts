/** Lit les providers Auth publics. Ne journalise jamais la clé. */
export async function isSupabaseOAuthProviderEnabled(
  provider: 'google' | 'apple',
): Promise<boolean | null> {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (typeof url !== 'string' || typeof key !== 'string' || !url.startsWith('http') || key.length < 20) {
    return null
  }
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    if (!res.ok) return null
    const json = (await res.json()) as { external?: Record<string, boolean> }
    const flag = json.external?.[provider]
    return typeof flag === 'boolean' ? flag : null
  } catch {
    return null
  }
}
