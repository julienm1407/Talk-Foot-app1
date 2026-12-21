import { useNavigate } from 'react-router-dom'
import { routerNavigateTo } from '../../utils/hardNavigate'
import { cn } from '../../utils/cn'

const LINKS = [
  { to: '/', label: 'Accueil' },
  { to: '/match', label: 'Matchs' },
  { to: '/pronostic', label: 'Pronos' },
  { to: '/groups', label: 'Tribune' },
] as const

function isNativeShell(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('tf-native-shell')
  )
}

/** Sortie visible dans le profil natif : logo, flèche et onglets restent utilisables. */
export function ProfileMobileNavEscape({ className }: { className?: string }) {
  const navigate = useNavigate()
  if (!isNativeShell()) return null

  return (
    <nav
      className={cn('grid grid-cols-4 gap-1.5 lg:hidden', className)}
      aria-label="Quitter le profil"
    >
      {LINKS.map(({ to, label }) => (
        <button
          key={to}
          type="button"
          onClick={() => routerNavigateTo(navigate, to)}
          className="min-h-11 rounded-xl border border-sky-400/30 bg-sky-950/40 px-1 text-[11px] font-black text-sky-50"
        >
          {label}
        </button>
      ))}
    </nav>
  )
}
