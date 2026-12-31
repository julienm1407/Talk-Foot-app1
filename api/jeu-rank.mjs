import { createPublicKey, verify as verifySignature } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { handleCapacitorCors } from './_lib/corsCapacitor.js'

function json(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function supabaseUrl() {
  return String(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '')
}

function anonKey() {
  return String(process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim()
}

function getAnonClient() {
  const url = supabaseUrl()
  const key = anonKey()
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
}

function getAdminClient() {
  const url = supabaseUrl()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, { auth: { persistSession: false } })
}

async function verifyClerkSession(clerkSessionId, expectedUserId) {
  const secret = process.env.CLERK_SECRET_KEY?.trim()
  if (!secret) return { ok: false, error: 'clerk_not_configured' }

  const sessionId = String(clerkSessionId ?? '').trim()
  const actorKey = String(expectedUserId ?? '').trim()
  if (!sessionId || !actorKey) return { ok: false, error: 'missing_clerk_params' }

  const res = await fetch(`https://api.clerk.com/v1/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  })
  if (!res.ok) return { ok: false, error: 'invalid_clerk_session' }

  const session = await res.json()
  if (session.status !== 'active') return { ok: false, error: 'clerk_session_inactive' }
  if (String(session.user_id ?? '') !== actorKey) return { ok: false, error: 'clerk_user_mismatch' }
  return { ok: true, actorKey }
}

const ALLOWED_AZP = new Set(['https://talk-foot.com', 'https://www.talk-foot.com'])
let clerkJwksCache = { at: 0, keys: [] }

function readCookie(req, name) {
  const header = String(req.headers?.cookie || '')
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() !== name) continue
    const raw = part.slice(index + 1).trim()
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return ''
}

function clerkSessionCookie(req) {
  const direct = readCookie(req, '__session')
  if (direct) return direct
  const header = String(req.headers?.cookie || '')
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const name = part.slice(0, index).trim()
    if (!name.startsWith('__session')) continue
    const raw = part.slice(index + 1).trim()
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return ''
}

async function clerkJwks() {
  if (Date.now() - clerkJwksCache.at < 3600_000 && clerkJwksCache.keys.length) {
    return clerkJwksCache.keys
  }
  const secret = process.env.CLERK_SECRET_KEY?.trim()
  if (!secret) return []
  const res = await fetch('https://api.clerk.com/v1/jwks', {
    headers: { Authorization: `Bearer ${secret}` },
  })
  if (!res.ok) return []
  const data = await res.json()
  const keys = Array.isArray(data?.keys) ? data.keys : []
  clerkJwksCache = { at: Date.now(), keys }
  return keys
}

function bearerToken(req) {
  const header = String(req.headers?.authorization || '')
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match ? match[1].trim() : ''
}

async function verifyClerkJwt(token) {
  if (!token || token.split('.').length !== 3) return { ok: false, error: 'missing_clerk_cookie' }

  let header
  let payload
  try {
    const [encodedHeader, encodedPayload] = token.split('.')
    header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'))
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, error: 'invalid_clerk_cookie' }
  }

  if (header?.alg !== 'RS256') return { ok: false, error: 'invalid_clerk_cookie' }
  const keys = await clerkJwks()
  const jwk = keys.find((key) => key.kid === header.kid) || (keys.length === 1 ? keys[0] : null)
  if (!jwk) return { ok: false, error: 'clerk_jwks_unavailable' }

  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.')
  const key = createPublicKey({ key: jwk, format: 'jwk' })
  const valid = verifySignature(
    'RSA-SHA256',
    Buffer.from(`${encodedHeader}.${encodedPayload}`),
    key,
    Buffer.from(encodedSignature, 'base64url'),
  )
  if (!valid) return { ok: false, error: 'invalid_clerk_cookie' }

  const now = Math.floor(Date.now() / 1000)
  if (typeof payload.exp === 'number' && payload.exp < now - 5) {
    return { ok: false, error: 'clerk_session_expired' }
  }
  if (typeof payload.nbf === 'number' && payload.nbf > now + 5) {
    return { ok: false, error: 'clerk_session_inactive' }
  }
  const azp = String(payload.azp || '')
  if (azp && !ALLOWED_AZP.has(azp)) return { ok: false, error: 'invalid_clerk_cookie' }

  const sessionId = String(payload.sid || '').trim()
  const actorKey = String(payload.sub || '').trim()
  if (!sessionId || !actorKey) return { ok: false, error: 'invalid_clerk_cookie' }
  return verifyClerkSession(sessionId, actorKey)
}

async function verifyClerkSessionCookie(req) {
  try {
    return await verifyClerkJwt(clerkSessionCookie(req))
  } catch {
    return { ok: false, error: 'invalid_clerk_cookie' }
  }
}

async function verifyClerkBearer(req) {
  try {
    return await verifyClerkJwt(bearerToken(req))
  } catch {
    return { ok: false, error: 'invalid_clerk_cookie' }
  }
}

async function resolveActor(admin, body, req) {
  const clerkSessionId = String(body.clerkSessionId ?? '').trim()
  const clerkUserId = String(body.clerkUserId ?? '').trim()
  if (clerkSessionId && clerkUserId) {
    const clerk = await verifyClerkSession(clerkSessionId, clerkUserId)
    if (clerk.ok) return clerk
  }

  const bearerClerk = await verifyClerkBearer(req)
  if (bearerClerk.ok) return bearerClerk

  const cookieClerk = await verifyClerkSessionCookie(req)
  if (cookieClerk.ok) return cookieClerk

  const token = String(body.supabaseAccessToken ?? '').trim()
  if (!token) return { ok: false, error: 'not_authenticated' }

  const anon = getAnonClient()
  if (!anon) return { ok: false, error: 'supabase_not_configured' }
  const { data, error } = await anon.auth.getUser(token)
  const user = data?.user
  if (error || !user?.id) return { ok: false, error: 'invalid_supabase_token' }
  if (user.is_anonymous) return { ok: false, error: 'not_authenticated' }

  const { data: bound } = await admin
    .from('talkfoot_actor_sessions')
    .select('actor_key')
    .eq('supabase_user_id', user.id)
    .maybeSingle()

  return { ok: true, actorKey: String(bound?.actor_key || user.id) }
}

async function displayNameFor(admin, actorKey) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actorKey)
  const query = admin.from('profiles').select('display_name').limit(1)
  const { data } = isUuid
    ? await query.or(`id.eq.${actorKey},clerk_id.eq.${actorKey}`).maybeSingle()
    : await query.eq('clerk_id', actorKey).maybeSingle()

  const raw = String(data?.display_name ?? '').trim()
  if (raw && !raw.includes('@')) return raw.slice(0, 40)
  return 'Supporter'
}

function parisDayNo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const year = Number(parts.find((p) => p.type === 'year')?.value)
  const month = Number(parts.find((p) => p.type === 'month')?.value)
  const day = Number(parts.find((p) => p.type === 'day')?.value)
  const today = Date.UTC(year, month - 1, day)
  const start = Date.UTC(2026, 11, 28)
  return Math.max(0, Math.round((today - start) / 86400000))
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string' && req.body.trim()) return JSON.parse(req.body)
  if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}')

  const chunks = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? JSON.parse(raw) : {}
}

export default async function handler(req, res) {
  try {
    await handleRankRequest(req, res)
  } catch (error) {
    console.error('[jeu-rank]', error instanceof Error ? error.message : 'handler_failed')
    if (!res.headersSent) json(res, 500, { ok: false, error: 'save_failed' })
  }
}

async function handleRankRequest(req, res) {
  if (handleCapacitorCors(req, res, 'GET, POST, OPTIONS')) return

  const url = new URL(req.url || '/', 'https://talk-foot.com')

  if (req.method === 'GET' && url.searchParams.get('config') === '1') {
    json(res, 200, {
      ok: true,
      clerkPublishableKey:
        String(process.env.VITE_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY || '').trim() ||
        null,
    })
    return
  }

  if (req.method === 'GET') {
    const anon = getAnonClient()
    if (!anon) {
      json(res, 503, { ok: false, error: 'supabase_not_configured' })
      return
    }
    const period = String(url.searchParams.get('period') || 'day')
    const { data, error } = await anon.rpc('get_jeu_leaderboard', {
      p_period: period,
      p_limit: 30,
    })
    if (error) {
      json(res, 503, { ok: false, error: 'leaderboard_unavailable' })
      return
    }
    json(res, 200, data ?? { ok: true, period, rows: [] })
    return
  }

  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, POST, OPTIONS')
    res.end('Method Not Allowed')
    return
  }

  let body
  try {
    body = await readBody(req)
  } catch {
    json(res, 400, { ok: false, error: 'invalid_json' })
    return
  }

  const admin = getAdminClient()
  if (!admin) {
    json(res, 503, { ok: false, error: 'supabase_service_not_configured' })
    return
  }

  const actor = await resolveActor(admin, body, req)
  if (!actor.ok) {
    json(res, 401, { ok: false, error: actor.error || 'not_authenticated' })
    return
  }

  const dayNo = Number(body.dayNo)
  const attempts = Number(body.attempts)
  const won = body.won === true
  const today = parisDayNo()

  if (!Number.isInteger(dayNo) || dayNo !== today) {
    json(res, 400, { ok: false, error: 'wrong_day' })
    return
  }
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 6) {
    json(res, 400, { ok: false, error: 'invalid_attempts' })
    return
  }
  if (!won && attempts !== 6) {
    json(res, 400, { ok: false, error: 'invalid_result' })
    return
  }

  const points = won ? 7 - attempts : 0
  const displayName = await displayNameFor(admin, actor.actorKey)

  const { error: insertError } = await admin.from('jeu_daily_scores').insert({
    actor_key: actor.actorKey,
    day_no: dayNo,
    attempts,
    won,
    points,
    display_name: displayName,
  })

  if (insertError && insertError.code !== '23505') {
    console.error('[jeu-rank]', insertError.message)
    json(res, 500, { ok: false, error: 'save_failed' })
    return
  }

  const { data: saved } = await admin
    .from('jeu_daily_scores')
    .select('points, attempts, won, display_name')
    .eq('actor_key', actor.actorKey)
    .eq('day_no', dayNo)
    .maybeSingle()

  json(res, 200, {
    ok: true,
    alreadySaved: insertError?.code === '23505',
    points: saved?.points ?? points,
    attempts: saved?.attempts ?? attempts,
    won: saved?.won ?? won,
    displayName: saved?.display_name ?? displayName,
  })
}
