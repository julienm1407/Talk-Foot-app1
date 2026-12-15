/**
 * E-mail d’alerte CSAM. Secrets (jamais dans le code) :
 *   RESEND_API_KEY
 *   CSAM_ALERT_WEBHOOK_SECRET
 *   CSAM_ALERT_TO   (optionnel, défaut app.talkfoot@gmail.com)
 *   RESEND_FROM     (optionnel, défaut onboarding@resend.dev)
 *
 * Déployer avec : supabase functions deploy csam-alert-email --no-verify-jwt
 * L’appel est refusé sans l’en-tête x-talkfoot-webhook-secret.
 */
const DEFAULT_TO = 'app.talkfoot@gmail.com'

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 })
  }

  const expected = Deno.env.get('CSAM_ALERT_WEBHOOK_SECRET') ?? ''
  const got = req.headers.get('x-talkfoot-webhook-secret') ?? ''
  if (!expected || got !== expected) {
    return new Response('unauthorized', { status: 401 })
  }

  const apiKey = Deno.env.get('RESEND_API_KEY') ?? ''
  if (!apiKey) {
    return new Response('RESEND_API_KEY manquante', { status: 500 })
  }

  let payload: { record?: Record<string, unknown>; kind?: string; title?: string; body?: string }
  try {
    payload = await req.json()
  } catch {
    return new Response('invalid json', { status: 400 })
  }

  const record = (payload.record ?? payload) as {
    kind?: string
    title?: string
    body?: string
  }
  if (record.kind && record.kind !== 'csam_report') {
    return new Response('ignored', { status: 200 })
  }

  const to = (Deno.env.get('CSAM_ALERT_TO') ?? DEFAULT_TO).trim()
  const from = (Deno.env.get('RESEND_FROM') ?? 'Talk Foot <onboarding@resend.dev>').trim()
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: record.title || 'Signalement CSAM Talk Foot',
      text: record.body || 'Nouveau signalement contenu sexuel / mineur.',
    }),
  })

  if (!res.ok) {
    const detail = await res.text()
    return new Response(detail || 'resend_failed', { status: 502 })
  }
  return new Response('sent', { status: 200 })
})
