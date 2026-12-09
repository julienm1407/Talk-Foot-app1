import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { playerPathForId } from '../../utils/playerRoute'
import { resolvePlayerIdByName } from '../../data/playerSearchIndex'

export function PlayerNameLink({
  playerId,
  name,
  className,
  children,
}: {
  playerId?: number | null
  name: string
  className?: string
  children?: React.ReactNode
}) {
  const id = playerId && playerId > 0 ? playerId : resolvePlayerIdByName(name)
  const label = children ?? name
  if (!id) {
    return <span className={className}>{label}</span>
  }
  return (
    <Link
      to={playerPathForId(id)}
      className={cn('underline decoration-white/25 underline-offset-2 hover:decoration-white/70', className)}
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </Link>
  )
}
