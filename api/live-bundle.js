/**
 * Agrégateur live TalkFoot (phase 1)
 * - 1 appel SportMonks partagé par fixture (coalescing in-flight)
 * - cache mémoire court (burst guard)
 * - cache Redis optionnel via REST (Upstash-like) si env présente
 *
 * Endpoint:
 *   GET /api/live-bundle?fixtureId=12345
 */

import { handleCapacitorCors } from './_lib/corsCapacitor.js'
import { applyCdnCache } from './_lib/cdnCache.js'

const INFLIGHT = new Map()
const MEM_CACHE = new Map()

const SM_BASE = 'https://api.sportmonks.com/v3/football'
/** Sans `xGFixture` : le plan SM actuel répond 403 et tue tout le bundle (donc plus de notes compos). */
const LIVE_BUNDLE_INCLUDE =
  'participants;league;venue;state;scores.type;periods;events.type;events.period;events.player;events.relatedPlayer;statistics.type;sidelined.sideline.player;sidelined.sideline.type;weatherReport;comments;lineups.player;lineups.type;lineups.details.type;metadata.type;coaches;formations;trends.type;trends.participant'

function nowMs() {
  return Date.now()
}

function ttlSecondsForFixture(fx) {
  const sid = Number(fx?.state?.id ?? fx?.state_id)
  const dev = String(fx?.state?.developer_name ?? fx?.state?.state ?? '').toLowerCase()
  // Live / HT / pauses : cache très court — sinon chrono + events arrivent avec des minutes de retard.
  if (
    [2, 3, 4, 6, 9, 21, 22, 25].includes(sid) ||
    dev.includes('live') ||
    dev.includes('inplay') ||
    /\bht\b/.test(dev) ||
    dev.includes('half') ||
    dev.includes('break') ||
    dev.includes('extra') ||
    dev.includes('pen')
  ) {
    return 8
  }
  if (dev.includes('finished') || /\bft\b/.test(dev) || [5, 7, 8, 10].includes(sid)) return 45
  return 8
}

function redisConfig() {
  const url = String(process.env.UPSTASH_REDIS_REST_URL || '').trim()
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
  if (!url || !token) return null
  return { url, token }
}

async function redisGetJson(key) {
  const cfg = redisConfig()
  if (!cfg) return null
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    })
    if (!res.ok) return null
    const body = await res.json()
    const val = body?.result
    if (typeof val !== 'string' || !val) return null
    return JSON.parse(val)
  } catch {
    return null
  }
}

async function redisSetJson(key, value, ttlSec) {
  const cfg = redisConfig()
  if (!cfg) return
  try {
    const payload = encodeURIComponent(JSON.stringify(value))
    await fetch(`${cfg.url}/setex/${encodeURIComponent(key)}/${Math.max(1, ttlSec)}/${payload}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}` },
    })
  } catch {
    // fail-open: cache Redis optionnel
  }
}

function stripDeniedInclude(include, message) {
  const msg = String(message || '')
  const quoted = msg.match(/access to the ['`]([^'`]+)['`] include/i)
  const deniedRaw = (quoted?.[1] || (/xgfixture/i.test(msg) ? 'xgfixture' : '')).toLowerCase()
  const denied = deniedRaw.replace(/\.type$/, '')
  if (!denied) return null
  const parts = include.split(';').filter((p) => {
    const k = p.toLowerCase()
    return k !== denied && !k.startsWith(`${denied}.`)
  })
  if (parts.length === include.split(';').length) return null
  return parts.join(';')
}

async function fetchSportMonksFixture(token, fixtureId) {
  let include = LIVE_BUNDLE_INCLUDE
  let lastMsg = ''
  for (let attempt = 0; attempt < 6; attempt++) {
    const upstream = new URL(`${SM_BASE}/fixtures/${fixtureId}`)
    upstream.searchParams.set('include', include)
    upstream.searchParams.set('timezone', 'Europe/Paris')

    const res = await fetch(upstream.toString(), {
      headers: { Authorization: token },
      cache: 'no-store',
    })
    const text = await res.text()
    let body = null
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
    if (res.ok) return body
    lastMsg = body?.message ? String(body.message) : text.slice(0, 160)
    const next = stripDeniedInclude(include, lastMsg)
    if (!next) break
    include = next
  }
  throw new Error(`SportMonks ${lastMsg || 'live-bundle include error'}`)
}

function pickFixture(envelope) {
  const data = envelope?.data
  if (!data) return null
  if (Array.isArray(data)) return data[0] ?? null
  if (typeof data === 'object') return data
  return null
}

async function loadLiveBundle(token, fixtureId) {
  const key = `live-bundle:${fixtureId}`
  const cached = MEM_CACHE.get(key)
  if (cached && cached.expireAt > nowMs()) return cached.payload

  const redisCached = await redisGetJson(key)
  if (redisCached) {
    MEM_CACHE.set(key, { payload: redisCached, expireAt: nowMs() + 4_000 })
    return redisCached
  }

  const envelope = await fetchSportMonksFixture(token, fixtureId)
  const fixture = pickFixture(envelope)
  const ttlSec = ttlSecondsForFixture(fixture)
  const payload = {
    fixture,
    meta: {
      source: 'sportmonks-live-bundle',
      fixtureId,
      fetchedAt: new Date().toISOString(),
      ttlSec,
    },
  }

  MEM_CACHE.set(key, { payload, expireAt: nowMs() + ttlSec * 1000 })
  await redisSetJson(key, payload, ttlSec)
  return payload
}

export default async function handler(req, res) {
  if (handleCapacitorCors(req, res)) return

  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET')
    res.end('Method Not Allowed')
    return
  }

  const token = String(process.env.SPORTMONKS_TOKEN || process.env.VITE_SPORTMONKS_TOKEN || '').trim()
  if (!token) {
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ message: 'Missing SPORTMONKS_TOKEN for /api/live-bundle' }))
    return
  }

  const host = req.headers.host || 'localhost'
  const incoming = new URL(req.url || '/', `https://${host}`)
  const fixtureIdRaw = incoming.searchParams.get('fixtureId')
  const fixtureId = Number(fixtureIdRaw)
  if (!Number.isFinite(fixtureId) || fixtureId <= 0) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ message: 'Invalid fixtureId' }))
    return
  }

  const inflightKey = String(fixtureId)
  let p = INFLIGHT.get(inflightKey)
  if (!p) {
    p = loadLiveBundle(token, fixtureId).finally(() => {
      if (INFLIGHT.get(inflightKey) === p) INFLIGHT.delete(inflightKey)
    })
    INFLIGHT.set(inflightKey, p)
  }

  try {
    const payload = await p
    const ttl = Math.max(8, Number(payload?.meta?.ttlSec) || 8)
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    applyCdnCache(res, ttl, Math.max(ttl * 6, 48))
    res.end(JSON.stringify(payload))
  } catch (e) {
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(
      JSON.stringify({
        message: e instanceof Error ? e.message : 'Live bundle upstream error',
      }),
    )
  }
}

