import { applyCdnCache } from './_lib/cdnCache.js'
import { handleCapacitorCors } from './_lib/corsCapacitor.js'

const APPLE_ID = '6825731470'
const LOOKUP = `https://itunes.apple.com/lookup?id=${APPLE_ID}&country=fr`

export default async function handler(req, res) {
  if (handleCapacitorCors(req, res, 'GET, OPTIONS')) return
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.end()
    return
  }
  try {
    const r = await fetch(LOOKUP, { headers: { Accept: 'application/json' } })
    if (!r.ok) {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'itunes_lookup_failed' }))
      return
    }
    const json = await r.json()
    const row = Array.isArray(json?.results) ? json.results[0] : null
    const version = typeof row?.version === 'string' ? row.version.trim() : ''
    applyCdnCache(res, 300, 1800)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.statusCode = 200
    res.end(
      JSON.stringify({
        appleId: APPLE_ID,
        version: version || null,
        trackViewUrl: row?.trackViewUrl ?? `https://apps.apple.com/fr/app/id${APPLE_ID}`,
      }),
    )
  } catch {
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'itunes_lookup_failed' }))
  }
}
