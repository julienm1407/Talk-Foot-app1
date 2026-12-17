/**
 * Échoue si le bundle prod n’embarque pas Supabase (cause du « mode local » Android).
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const dist = join(root, 'dist')
const needle = 'pjmmadvfdomxqpaemuse.supabase.co'

function walkJs(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name)
    if (name.isDirectory()) out.push(...walkJs(p))
    else if (name.name.endsWith('.js')) out.push(p)
  }
  return out
}

if (!existsSync(dist)) {
  console.error('[Talk Foot] dist/ manquant — lance d’abord le build.')
  process.exit(1)
}

const files = walkJs(join(dist, 'assets'))
const blobs = files.map((f) => readFileSync(f, 'utf8'))
const hit = blobs.some((t) => t.includes(needle))
if (!hit) {
  console.error(
    '[Talk Foot] VITE_SUPABASE_URL absent du bundle. Ajoute-le dans .env.production (même URL que le site).',
  )
  process.exit(1)
}
const googleId = '189711598051-j8k2aoo77quksd87h7egcdr198q11tdn.apps.googleusercontent.com'
const hasGoogle = blobs.some((t) => t.includes(googleId))
if (!hasGoogle) {
  // Soft fail: le site / chat / FX ne dépendent pas de Google natif.
  // Sans VITE_GOOGLE_WEB_CLIENT_ID sur Vercel, seul le login Google app est cassé.
  console.warn(
    '[Talk Foot] VITE_GOOGLE_WEB_CLIENT_ID absent du bundle — Google natif (signInWithIdToken) ne marchera pas. Ajoute-le dans les env Vercel.',
  )
}
const hasRevenueCatTestKey = blobs.some((t) => /test_[A-Za-z0-9]{20,}/.test(t))
if (hasRevenueCatTestKey) {
  console.error(
    '[Talk Foot] Clé RevenueCat test_ présente dans le bundle de production. ' +
      'Mets goog_… dans VITE_REVENUECAT_ANDROID_API_KEY et appl_… dans VITE_REVENUECAT_IOS_API_KEY (.env.production). ' +
      'La clé test_ reste dans .env.local uniquement.',
  )
  process.exit(1)
}
console.info(
  hasGoogle
    ? '[Talk Foot] Bundle cloud OK (Supabase URL + Google Web Client ID présents).'
    : '[Talk Foot] Bundle cloud OK (Supabase URL présente).',
)
