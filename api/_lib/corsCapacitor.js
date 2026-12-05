/**
 * CORS pour /api/* (WebView Capacitor + cache CDN).
 * GET public, sans cookie : `Access-Control-Allow-Origin: *` **toujours**,
 * y compris sur le 1er HIT sans header Origin. Sinon Vercel CDN sert un JSON
 * sans ACAO à l’APK → TypeError Failed to fetch.
 */
export function applyCapacitorCorsHeaders(_req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

/** Répond aux preflight OPTIONS ; applique les en-têtes CORS sur toutes les requêtes. */
export function handleCapacitorCors(req, res, methods = 'GET, OPTIONS') {
  applyCapacitorCorsHeaders(req, res)
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', methods)
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.statusCode = 204
    res.end()
    return true
  }
  return false
}
