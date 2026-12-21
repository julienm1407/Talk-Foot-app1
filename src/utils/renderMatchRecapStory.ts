import { SHARE_STORY_HEIGHT, SHARE_STORY_WIDTH } from './renderPronoShareCard'
import { formatScorersLine, type MatchRecapModel } from './matchRecap'
import { APP_ONELINK_URL } from '../config/appStores'

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function fillRound(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) {
      current = next
      continue
    }
    if (current) lines.push(current)
    current = word
    if (lines.length === maxLines - 1) break
  }
  if (current && lines.length < maxLines) lines.push(current)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1] ?? ''
    lines[maxLines - 1] = `${last.replace(/\s+\S*$/, '')}…`
  }
  return lines
}

export async function renderMatchRecapStory(model: MatchRecapModel): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_STORY_WIDTH
  canvas.height = SHARE_STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const { match, scorers, bestBettorName, topMessages, correctPronos } = model
  const h = match.score?.home ?? 0
  const a = match.score?.away ?? 0

  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height)
  bg.addColorStop(0, '#0b2744')
  bg.addColorStop(0.45, '#071a32')
  bg.addColorStop(1, '#041018')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#e11d2e'
  ctx.fillRect(0, 0, canvas.width, 16)

  ctx.fillStyle = '#8fb4d6'
  ctx.font = '800 34px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('TALK FOOT', canvas.width / 2, 92)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 28px system-ui, sans-serif'
  ctx.fillText('RÉCAP DU MATCH', canvas.width / 2, 136)

  fillRound(ctx, 72, 180, canvas.width - 144, 56, 28, 'rgba(255,255,255,0.08)')
  ctx.fillStyle = '#d7e8f8'
  ctx.font = '800 28px system-ui, sans-serif'
  ctx.fillText(match.competition.name.toUpperCase(), canvas.width / 2, 218)

  fillRound(ctx, 64, 270, canvas.width - 128, 430, 36, 'rgba(8, 28, 52, 0.92)')
  ctx.strokeStyle = 'rgba(143, 180, 214, 0.28)'
  ctx.lineWidth = 2
  roundRect(ctx, 64, 270, canvas.width - 128, 430, 36)
  ctx.stroke()

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 42px system-ui, sans-serif'
  ctx.fillText(match.home.shortName, canvas.width / 2, 360)
  ctx.font = '900 120px system-ui, sans-serif'
  ctx.fillText(`${h}  –  ${a}`, canvas.width / 2, 500)
  ctx.font = '900 42px system-ui, sans-serif'
  ctx.fillText(match.away.shortName, canvas.width / 2, 590)

  const scorersLine = formatScorersLine(scorers)
  if (scorersLine) {
    ctx.fillStyle = '#9ec4e4'
    ctx.font = '700 28px system-ui, sans-serif'
    const lines = wrapText(ctx, scorersLine, canvas.width - 200, 2)
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 650 + i * 36))
  }

  let y = 760
  if (bestBettorName || correctPronos > 0) {
    fillRound(ctx, 64, y, canvas.width - 128, bestBettorName && correctPronos > 0 ? 168 : 112, 28, 'rgba(255,255,255,0.06)')
    ctx.textAlign = 'left'
    ctx.fillStyle = '#8fb4d6'
    ctx.font = '800 24px system-ui, sans-serif'
    ctx.fillText('TRIBUNE', 104, y + 46)
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 32px system-ui, sans-serif'
    if (bestBettorName) ctx.fillText(`Meilleur prono · ${bestBettorName}`, 104, y + 92)
    if (correctPronos > 0) {
      ctx.fillStyle = '#d7e8f8'
      ctx.font = '700 28px system-ui, sans-serif'
      ctx.fillText(`${correctPronos} prono${correctPronos > 1 ? 's' : ''} juste${correctPronos > 1 ? 's' : ''}`, 104, y + (bestBettorName ? 138 : 92))
    }
    y += bestBettorName && correctPronos > 0 ? 196 : 140
  }

  if (topMessages.length > 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#8fb4d6'
    ctx.font = '800 24px system-ui, sans-serif'
    ctx.fillText('MESSAGES LES PLUS LIKÉS', 80, y + 10)
    y += 36
    for (const msg of topMessages.slice(0, 3)) {
      fillRound(ctx, 64, y, canvas.width - 128, 118, 24, 'rgba(255,255,255,0.06)')
      ctx.fillStyle = '#ffffff'
      ctx.font = '800 26px system-ui, sans-serif'
      ctx.fillText(`@${msg.username}`, 96, y + 42)
      ctx.fillStyle = '#d7e8f8'
      ctx.font = '600 24px system-ui, sans-serif'
      const lines = wrapText(ctx, msg.text, canvas.width - 200, 2)
      lines.forEach((line, i) => ctx.fillText(line, 96, y + 78 + i * 28))
      y += 134
    }
  }

  fillRound(ctx, 80, canvas.height - 250, canvas.width - 160, 92, 24, '#e11d2e')
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 34px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Télécharge Talk Foot', canvas.width / 2, canvas.height - 192)
  ctx.fillStyle = '#8fb4d6'
  ctx.font = '700 26px system-ui, sans-serif'
  ctx.fillText(APP_ONELINK_URL.replace(/^https?:\/\//, ''), canvas.width / 2, canvas.height - 110)

  return await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png')
  })
}
