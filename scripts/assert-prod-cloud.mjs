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
const hit = files.some((f) => readFileSync(f, 'utf8').includes(needle))
if (!hit) {
  console.error(
    '[Talk Foot] VITE_SUPABASE_URL absent du bundle. Ajoute-le dans .env.production (même URL que le site).',
  )
  process.exit(1)
}
console.info('[Talk Foot] Bundle cloud OK (Supabase URL présente).')
