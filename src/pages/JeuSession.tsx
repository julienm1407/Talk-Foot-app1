import { useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'

/** Pont invisible : /jeu lit la session Clerk déjà ouverte sur le site. */
export function JeuSessionPage() {
  const { isReady, user, clerkSessionId } = useAuth()

  useEffect(() => {
    if (!isReady) return
    if (user && !user.isAnonymous && !clerkSessionId) return
    const signedIn = Boolean(user && !user.isAnonymous && clerkSessionId)
    window.parent.postMessage(
      {
        type: 'talkfoot-jeu-session',
        clerkUserId: signedIn ? user?.id ?? null : null,
        clerkSessionId: signedIn ? clerkSessionId : null,
      },
      window.location.origin,
    )
  }, [isReady, user, clerkSessionId])

  return null
}
