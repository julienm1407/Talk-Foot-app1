import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { cn } from '../../utils/cn'
import { hasGuestFirstAction } from '../../utils/guestFirstAction'

export function HomeGuestAccountBanner() {
  const { user } = useAuth()
  const guest = !user?.id || Boolean(user.isAnonymous)
  const [show, setShow] = useState(() => guest && hasGuestFirstAction())

  useEffect(() => {
    const sync = () => setShow(guest && hasGuestFirstAction())
    sync()
    window.addEventListener('tf-guest-first-action', sync)
    return () => window.removeEventListener('tf-guest-first-action', sync)
  }, [guest])

  if (!show) return null
  return (
    <Link
      to="/login"
      className={cn(
        'mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[12px] font-bold',
        'bg-sky-500/12 text-tf-app-fg ring-1 ring-sky-400/35',
      )}
    >
      <span>Crée ton compte pour garder tes pronos →</span>
    </Link>
  )
}
