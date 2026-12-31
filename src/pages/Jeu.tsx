import { useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext'

type RankReply = {
  type: 'talkfoot-jeu-rank-status'
  ok: boolean
  error?: string
  points?: number
  alreadySaved?: boolean
}

/** Page /jeu : Clerk reste actif, le jeu lui-même reste dans /jeu/play.html. */
export function JeuPage() {
  const { isReady, user, clerkSessionId } = useAuth()
  const authRef = useRef({ isReady, user, clerkSessionId })
  const pendingRef = useRef<MessageEvent | null>(null)
  authRef.current = { isReady, user, clerkSessionId }

  useEffect(() => {
    const reply = (source: MessageEventSource | null, payload: RankReply) => {
      if (!source || typeof (source as Window).postMessage !== 'function') return
      ;(source as Window).postMessage(payload, window.location.origin)
    }

    const save = async (event: MessageEvent) => {
      const auth = authRef.current
      if (!auth.isReady || (auth.user && !auth.user.isAnonymous && !auth.clerkSessionId)) {
        pendingRef.current = event
        return
      }

      const signedIn = Boolean(auth.user && !auth.user.isAnonymous && auth.clerkSessionId)
      try {
        const res = await fetch('/api/jeu-rank', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dayNo: Number(event.data?.dayNo),
            attempts: Number(event.data?.attempts),
            won: event.data?.won === true,
            clerkUserId: signedIn ? auth.user?.id ?? '' : '',
            clerkSessionId: signedIn ? auth.clerkSessionId ?? '' : '',
          }),
        })
        const data = await res.json()
        reply(event.source, {
          type: 'talkfoot-jeu-rank-status',
          ok: Boolean(res.ok && data?.ok),
          error: res.status === 401 ? 'not_authenticated' : String(data?.error || ''),
          points: typeof data?.points === 'number' ? data.points : undefined,
          alreadySaved: Boolean(data?.alreadySaved),
        })
      } catch {
        reply(event.source, {
          type: 'talkfoot-jeu-rank-status',
          ok: false,
          error: 'save_failed',
        })
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type !== 'talkfoot-jeu-result') return
      void save(event)
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (!isReady) return
    if (user && !user.isAnonymous && !clerkSessionId) return
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    window.dispatchEvent(
      new MessageEvent('message', {
        data: pending.data,
        origin: pending.origin,
        source: pending.source,
      }),
    )
  }, [isReady, user, clerkSessionId])

  return (
    <iframe
      title="Qui porte ce maillot ?"
      src="/jeu/play.html"
      style={{
        display: 'block',
        width: '100%',
        height: '100dvh',
        border: 0,
        background: '#041424',
      }}
    />
  )
}
