import { Capacitor } from '@capacitor/core'
import { Card } from '../ui/Card'
import { useAppearance } from '../../contexts/AppearanceContext'
import { cn } from '../../utils/cn'
import { TF_FOCUS_VISIBLE } from '../../theme/designSystem'
import { openExternalUrl } from '../../mobile/openExternalUrl'

const JEU_WEB_HREF = '/jeu'
const JEU_NATIVE_URL = 'https://talk-foot.com/jeu'

export function JoueurMystereCard({ className }: { className?: string }) {
  const { appearance } = useAppearance()
  const L = appearance === 'light'
  const native = Capacitor.isNativePlatform()
  const href = native ? JEU_NATIVE_URL : JEU_WEB_HREF

  return (
    <Card
      className={cn(
        'overflow-hidden border-0 p-0 shadow-[0_20px_50px_rgba(1,30,51,0.1)]',
        className,
      )}
      elevation="soft"
    >
      <div
        className={cn(
          'relative flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5',
          L ? 'bg-white' : 'bg-white/[0.06]',
        )}
      >
        <div
          className="absolute left-0 top-0 h-full w-1.5 sm:w-2"
          style={{ backgroundColor: '#ff3b3b' }}
          aria-hidden
        />
        <div className="min-w-0 flex-1 space-y-1.5 pl-2 sm:pl-3">
          <h2
            className={cn(
              'font-display text-lg font-black uppercase leading-[1.15] tracking-tight sm:text-2xl',
              L ? 'text-[#0a223a]' : 'text-white',
            )}
          >
            Joueur mystère du jour
          </h2>
          <p
            className={cn(
              'text-xs font-semibold leading-snug sm:text-sm',
              L ? 'text-[#3d5670]' : 'text-white/80',
            )}
          >
            Qui porte ce maillot ? Tu as six essais.
          </p>
        </div>
        <a
          href={href}
          className={cn(
            TF_FOCUS_VISIBLE,
            'tf-interactive-press inline-flex w-full shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-rose-600 to-red-700 px-5 py-3 text-center text-xs font-black text-white shadow-lg hover:from-rose-700 hover:to-red-800 sm:w-auto sm:min-w-[140px] sm:px-6 sm:text-sm',
          )}
          onClick={(event) => {
            if (!native) return
            event.preventDefault()
            void openExternalUrl(JEU_NATIVE_URL)
          }}
        >
          Jouer
        </a>
      </div>
    </Card>
  )
}
