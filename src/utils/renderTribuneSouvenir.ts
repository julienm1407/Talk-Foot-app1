import { APP_ONELINK_URL } from '../config/appStores'
import { TALKFOOT_LOGO_URL } from '../layout/LogoMark'
import { SHARE_STORY_HEIGHT, SHARE_STORY_WIDTH } from './renderPronoShareCard'
import { hubTeamLabel } from './teamCardLabel'
import { resolveTeamLogoUrl } from './catalogLogos'
import type { Match } from '../types/match'
import type { TribuneCamp } from './liveTribuneCamp'
import { matchWhenLabel } from './tribuneShareLinks'

const TF_BLUE = '#0b2741'
const TF_NAVY = '#071428'
const CTA = '#e11d2e'
const WHITE = '#ffffff'
const MUTED = '#9db6ce'

export type TribuneSouvenirModel = {
  match: Match
  camp: TribuneCamp
  campCount: number
  /** Messages envoyés / vus dans la tribune (soirée). */
  messageCount?: number
  /** Fumigènes / FX smoke. */
  smokeCount?: number
  scorersLine?: string
  pronoLabel?: string | null
  pronoWon?: boolean | null
  bestMoment?: string | null
  motmLabel?: string | null
  nextMatchLabel?: string | null
  nextMatchWhen?: string | null
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function loadImage(src: string, timeoutMs: number, cors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    let done = false
    const finish = (value: HTMLImageElement | null) => {
      if (done) return
      done = true
      resolve(value)
    }
    const t = window.setTimeout(() => finish(null), timeoutMs)
    if (cors) img.crossOrigin = 'anonymous'
    img.onload = () => {
      window.clearTimeout(t)
      finish(img)
    }
    img.onerror = () => {
      window.clearTimeout(t)
      finish(null)
    }
    img.src = src
  })
}

function isSameOrigin(src: string): boolean {
  try {
    if (src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:')) return true
    return new URL(src, window.location.href).origin === window.location.origin
  } catch {
    return false
  }
}

async function safeLogo(src: string | null | undefined): Promise<HTMLImageElement | null> {
  const u = src?.trim()
  if (!u) return null
  const same = isSameOrigin(u)
  return loadImage(u, same ? 1200 : 800, !same)
}

function drawContained(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.min(size / iw, size / ih)
  ctx.drawImage(img, cx - (iw * scale) / 2, cy - (ih * scale) / 2, iw * scale, ih * scale)
}

function drawStripes(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 16
  for (let x = -h; x < w + h; x += 44) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + h, h)
    ctx.stroke()
  }
  ctx.restore()
}

function supportersLabel(n: number): string {
  const v = Math.max(0, Math.round(n))
  return v <= 1 ? `${v} supporter` : `${v} supporters`
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1)
  return `${t}…`
}

function campAccent(match: Match, camp: TribuneCamp): string {
  if (camp === 'home') return match.home.colors.primary || '#2563eb'
  if (camp === 'away') return match.away.colors.primary || '#2563eb'
  return '#2563eb'
}

function campLabel(match: Match, camp: TribuneCamp): string {
  if (camp === 'home') return hubTeamLabel(match.home)
  if (camp === 'away') return hubTeamLabel(match.away)
  return 'NEUTRE'
}

export async function renderTribuneSouvenir(model: TribuneSouvenirModel): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_STORY_WIDTH
  canvas.height = SHARE_STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')

  const {
    match,
    camp,
    campCount,
    messageCount = 0,
    smokeCount = 0,
    scorersLine,
    pronoLabel,
    pronoWon,
    bestMoment,
    motmLabel,
    nextMatchLabel,
    nextMatchWhen,
  } = model

  const home = hubTeamLabel(match.home)
  const away = hubTeamLabel(match.away)
  const h = match.score?.home ?? 0
  const a = match.score?.away ?? 0
  const accent = campAccent(match, camp)
  const myCamp = campLabel(match, camp)
  const competition =
    match.competition.shortName?.trim() ||
    match.competition.name?.trim() ||
    'Match'

  const homeLogoUrl =
    resolveTeamLogoUrl(match.home.id, {
      apiLogoUrl: match.home.logoUrl,
      sportMonksTeamId: match.home.sportMonksTeamId,
    }) ?? match.home.logoUrl
  const awayLogoUrl =
    resolveTeamLogoUrl(match.away.id, {
      apiLogoUrl: match.away.logoUrl,
      sportMonksTeamId: match.away.sportMonksTeamId,
    }) ?? match.away.logoUrl

  const [tfLogo, homeLogo, awayLogo] = await Promise.all([
    safeLogo(TALKFOOT_LOGO_URL),
    safeLogo(homeLogoUrl),
    safeLogo(awayLogoUrl),
  ])

  const g = ctx.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, TF_NAVY)
  g.addColorStop(0.55, TF_BLUE)
  g.addColorStop(1, '#050b14')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  drawStripes(ctx, canvas.width, canvas.height)

  // Bandeau camp (neutre = bleu TF, sinon couleur club)
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.22
  ctx.fillRect(0, 0, canvas.width, 220)
  ctx.globalAlpha = 1

  // Logo Talk Foot
  if (tfLogo) {
    fillRound(ctx, canvas.width / 2 - 56, 56, 112, 112, 24, WHITE)
    drawContained(ctx, tfLogo, canvas.width / 2, 112, 88)
  } else {
    ctx.fillStyle = WHITE
    ctx.font = '900 42px Manrope, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('TALK FOOT', canvas.width / 2, 120)
  }

  // Pastille camp
  const badge = `J’ÉTAIS EN TRIBUNE · ${myCamp.toUpperCase()}`
  ctx.font = '800 28px Manrope, system-ui, sans-serif'
  const badgeW = Math.min(canvas.width - 120, ctx.measureText(badge).width + 72)
  fillRound(ctx, canvas.width / 2 - badgeW / 2, 190, badgeW, 56, 28, 'rgba(0,0,0,0.45)')
  ctx.beginPath()
  ctx.arc(canvas.width / 2 - badgeW / 2 + 28, 218, 8, 0, Math.PI * 2)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  ctx.fillText(badge, canvas.width / 2 + 8, 228)

  // Logos + score
  const logoY = 360
  fillRound(ctx, 150, logoY - 70, 140, 140, 70, 'rgba(255,255,255,0.08)')
  fillRound(ctx, canvas.width - 290, logoY - 70, 140, 140, 70, 'rgba(255,255,255,0.08)')
  if (homeLogo) drawContained(ctx, homeLogo, 220, logoY, 108)
  if (awayLogo) drawContained(ctx, awayLogo, canvas.width - 220, logoY, 108)

  ctx.fillStyle = WHITE
  ctx.font = '900 110px "Bebas Neue", Impact, system-ui, sans-serif'
  ctx.fillText(`${h}-${a}`, canvas.width / 2, logoY + 28)

  ctx.font = '800 30px Manrope, system-ui, sans-serif'
  ctx.fillText(home, 220, logoY + 110)
  ctx.fillText(away, canvas.width - 220, logoY + 110)

  ctx.fillStyle = MUTED
  ctx.font = '700 28px Manrope, system-ui, sans-serif'
  ctx.fillText(`Terminé · ${competition}`, canvas.width / 2, logoY + 170)

  if (scorersLine?.trim()) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.font = '700 26px Manrope, system-ui, sans-serif'
    ctx.fillText(truncate(ctx, `⚽ ${scorersLine.trim()}`, canvas.width - 120), canvas.width / 2, logoY + 220)
  }

  // Carte stats
  const cardX = 70
  const cardY = 640
  const cardW = canvas.width - 140
  const cardH = 620
  fillRound(ctx, cardX, cardY, cardW, cardH, 28, 'rgba(7, 26, 50, 0.88)')
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 2
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 28)
  ctx.stroke()

  const colW = cardW / 3
  const stats = [
    { value: String(Math.max(0, Math.round(campCount))), label: supportersLabel(campCount).replace(/^\d+\s*/, '') },
    { value: String(Math.max(0, Math.round(messageCount))), label: messageCount <= 1 ? 'message' : 'messages' },
    { value: `🔥 ${Math.max(0, Math.round(smokeCount))}`, label: smokeCount <= 1 ? 'fumigène' : 'fumigènes' },
  ]
  stats.forEach((s, i) => {
    const cx = cardX + colW * i + colW / 2
    ctx.fillStyle = WHITE
    ctx.font = '900 54px Manrope, system-ui, sans-serif'
    ctx.fillText(s.value, cx, cardY + 110)
    ctx.fillStyle = MUTED
    ctx.font = '700 24px Manrope, system-ui, sans-serif'
    ctx.fillText(s.label, cx, cardY + 150)
  })

  const rows: Array<{ label: string; value: string }> = []
  if (pronoLabel?.trim()) {
    const mark = pronoWon === true ? '✅' : pronoWon === false ? '❌' : ''
    rows.push({ label: 'Mon prono', value: `${pronoLabel.trim()}${mark ? ` · ${mark}` : ''}` })
  }
  if (bestMoment?.trim()) {
    rows.push({ label: 'Mon moment', value: `« ${bestMoment.trim()} »` })
  }
  if (motmLabel?.trim()) {
    rows.push({ label: 'Homme du match (vote)', value: motmLabel.trim() })
  }
  if (!rows.length) {
    rows.push({ label: 'Ma tribune', value: myCamp })
  }

  let rowY = cardY + 220
  rows.slice(0, 3).forEach((row) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.moveTo(cardX + 36, rowY - 36)
    ctx.lineTo(cardX + cardW - 36, rowY - 36)
    ctx.stroke()
    ctx.textAlign = 'left'
    ctx.fillStyle = MUTED
    ctx.font = '700 24px Manrope, system-ui, sans-serif'
    ctx.fillText(row.label, cardX + 48, rowY)
    ctx.fillStyle = WHITE
    ctx.font = '800 30px Manrope, system-ui, sans-serif'
    ctx.fillText(truncate(ctx, row.value, cardW - 110), cardX + 48, rowY + 42)
    rowY += 110
    ctx.textAlign = 'center'
  })

  // Prochaine tribune
  let footY = cardY + cardH + 70
  if (nextMatchLabel?.trim()) {
    ctx.fillStyle = MUTED
    ctx.font = '700 26px Manrope, system-ui, sans-serif'
    ctx.fillText('Prochaine tribune :', canvas.width / 2, footY)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = '900 34px Manrope, system-ui, sans-serif'
    ctx.fillText(truncate(ctx, nextMatchLabel.trim(), canvas.width - 120), canvas.width / 2, footY + 48)
    if (nextMatchWhen?.trim()) {
      ctx.fillStyle = MUTED
      ctx.font = '700 26px Manrope, system-ui, sans-serif'
      ctx.fillText(nextMatchWhen.trim(), canvas.width / 2, footY + 90)
      footY += 40
    }
    footY += 120
  } else {
    ctx.fillStyle = MUTED
    ctx.font = '700 26px Manrope, system-ui, sans-serif'
    ctx.fillText(matchWhenLabel(match), canvas.width / 2, footY)
    footY += 70
  }

  // CTA
  fillRound(ctx, 90, footY, canvas.width - 180, 130, 28, CTA)
  ctx.fillStyle = WHITE
  ctx.font = '900 36px Manrope, system-ui, sans-serif'
  ctx.fillText('Rejoins-moi sur Talk Foot', canvas.width / 2, footY + 58)
  ctx.font = '700 26px Manrope, system-ui, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.fillText(`Gratuit · ${APP_ONELINK_URL.replace(/^https?:\/\//, '')}`, canvas.width / 2, footY + 100)

  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = '600 22px Manrope, system-ui, sans-serif'
  ctx.fillText('Pronos en jetons fictifs · sans argent réel', canvas.width / 2, canvas.height - 48)

  return await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png')
  })
}
