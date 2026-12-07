import { APP_ONELINK_URL } from '../config/appStores'
import { SHARE_STORY_HEIGHT, SHARE_STORY_WIDTH } from './renderPronoShareCard'
import { hubTeamLabel } from './teamCardLabel'
import type { Match } from '../types/match'
import type { TribuneCamp } from './liveTribuneCamp'

export type TribuneSouvenirModel = {
  match: Match
  camp: TribuneCamp
  campCount: number
  ambiancePercent: number
}

export async function renderTribuneSouvenir(model: TribuneSouvenirModel): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_STORY_WIDTH
  canvas.height = SHARE_STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const { match, camp, campCount, ambiancePercent } = model
  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const hp = match.home.colors.primary
  const ap = match.away.colors.primary
  const h = match.score?.home ?? 0
  const a = match.score?.away ?? 0
  const campName = camp === 'home' ? home : camp === 'away' ? away : 'Neutres'
  const campColor = camp === 'away' ? ap : hp

  const g = ctx.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, '#071428')
  g.addColorStop(0.45, campColor)
  g.addColorStop(1, '#050b14')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = hp
  ctx.fillRect(0, 0, canvas.width / 2, 28)
  ctx.fillStyle = ap
  ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, 28)

  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.font = '800 36px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('TALK FOOT', canvas.width / 2, 160)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 52px system-ui, sans-serif'
  ctx.fillText(`J’étais dans la tribune ${campName}`, canvas.width / 2, 320)

  ctx.font = '900 72px system-ui, sans-serif'
  ctx.fillText(`${home}  ${h}–${a}  ${away}`, canvas.width / 2, 520)

  ctx.font = '800 40px system-ui, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.fillText(`${campCount} supporters`, canvas.width / 2, 680)
  ctx.fillText(`Ambiance ${ambiancePercent} %`, canvas.width / 2, 760)

  ctx.fillStyle = '#e11d2e'
  ctx.fillRect(80, canvas.height - 280, canvas.width - 160, 100)
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 34px system-ui, sans-serif'
  ctx.fillText('Télécharge Talk Foot', canvas.width / 2, canvas.height - 218)
  ctx.fillStyle = '#dbeafe'
  ctx.font = '700 28px system-ui, sans-serif'
  ctx.fillText(APP_ONELINK_URL.replace(/^https?:\/\//, ''), canvas.width / 2, canvas.height - 120)

  return await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png')
  })
}
