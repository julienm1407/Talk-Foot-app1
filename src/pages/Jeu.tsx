import { useEffect, useRef } from 'react'
import { useSession } from '@clerk/clerk-react'
import { isClerkAuthConfigured, useAuth } from '../contexts/AuthContext'

type RankReply = {
  type: 'talkfoot-jeu-rank-status'
  ok: boolean
  error?: string
  points?: number
  alreadySaved?: boolean
}

type PendingSave = {
  source: MessageEventSource | null
  dayNo: number
  attempts: number
  won: boolean
}

function replyToGame(source: MessageEventSource | null, payload: RankReply) {
  if (!source || typeof (source as Window).postMessage !== 'function') return
  ;(source as Window).postMessage(payload, window.location.origin)
}

async function postScore(pending: PendingSave, clerkUserId: string, clerkSessionId: string, clerkToken: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (clerkToken) headers.Authorization = `Bearer ${clerkToken}`

  const res = await fetch('/api/jeu-rank', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({
      dayNo: pending.dayNo,
      attempts: pending.attempts,
      won: pending.won,
      clerkUserId,
      clerkSessionId,
    }),
  })
  const data = await res.json()
  replyToGame(pending.source, {
    type: 'talkfoot-jeu-rank-status',
    ok: Boolean(res.ok && data?.ok),
    error: res.status === 401 ? 'not_authenticated' : String(data?.error || ''),
    points: typeof data?.points === 'number' ? data.points : undefined,
    alreadySaved: Boolean(data?.alreadySaved),
  })
}

function JeuFrame() {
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

function ClerkJeuPage() {
  const { isReady, user, clerkSessionId } = useAuth()
  const { session } = useSession()
  const authRef = useRef({ isReady, user, clerkSessionId, session })
  const pendingRef = useRef<PendingSave | null>(null)
  const savingRef = useRef(false)
  authRef.current = { isReady, user, clerkSessionId, session }

  useEffect(() => {
    const save = async (pending: PendingSave) => {
      const auth = authRef.current
      if (!auth.isReady || (auth.user && !auth.user.isAnonymous && !auth.clerkSessionId)) {
        pendingRef.current = pending
        return
      }
      if (savingRef.current) return
      savingRef.current = true

      const signedIn = Boolean(auth.user && !auth.user.isAnonymous && auth.clerkSessionId)
      try {
        const clerkToken = signedIn ? String((await auth.session?.getToken()) || '') : ''
        await postScore(
          pending,
          signedIn ? auth.user?.id ?? '' : '',
          signedIn ? auth.clerkSessionId ?? '' : '',
          clerkToken,
        )
      } catch {
        replyToGame(pending.source, {
          type: 'talkfoot-jeu-rank-status',
          ok: false,
          error: 'save_failed',
        })
      } finally {
        savingRef.current = false
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type !== 'talkfoot-jeu-result') return
      void save({
        source: event.source,
        dayNo: Number(event.data?.dayNo),
        attempts: Number(event.data?.attempts),
        won: event.data?.won === true,
      })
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
    const signedIn = Boolean(user && !user.isAnonymous && clerkSessionId)
    void (async () => {
      try {
        const clerkToken = signedIn ? String((await session?.getToken()) || '') : ''
        await postScore(
          pending,
          signedIn ? user?.id ?? '' : '',
          signedIn ? clerkSessionId ?? '' : '',
          clerkToken,
        )
      } catch {
        replyToGame(pending.source, {
          type: 'talkfoot-jeu-rank-status',
          ok: false,
          error: 'save_failed',
        })
      }
    })()
  }, [isReady, user, clerkSessionId, session])

  return <JeuFrame />
}

function PlainJeuPage() {
  const { isReady, user } = useAuth()
  const pendingRef = useRef<PendingSave | null>(null)

  useEffect(() => {
    const save = async (pending: PendingSave) => {
      if (!isReady) {
        pendingRef.current = pending
        return
      }
      try {
        await postScore(pending, '', '', '')
      } catch {
        replyToGame(pending.source, {
          type: 'talkfoot-jeu-rank-status',
          ok: false,
          error: 'save_failed',
        })
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type !== 'talkfoot-jeu-result') return
      void save({
        source: event.source,
        dayNo: Number(event.data?.dayNo),
        attempts: Number(event.data?.attempts),
        won: event.data?.won === true,
      })
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [isReady, user])

  return <JeuFrame />
}

/** Page /jeu : Clerk reste actif, le jeu lui-même reste dans /jeu/play.html. */
export function JeuPage() {
  return isClerkAuthConfigured() ? <ClerkJeuPage /> : <PlainJeuPage />
}
