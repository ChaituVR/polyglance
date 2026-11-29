import type { PricePoint } from '../polymarket/types'

export const CHART = { width: 288, height: 144 } as const

const NUMBER_HEIGHT = 92
const FONT = '-apple-system, "Helvetica Neue", Roboto, Arial, sans-serif'

export async function renderGlance(label: string, history: PricePoint[]): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = CHART.width
  canvas.height = CHART.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, CHART.width, CHART.height)
  drawNumber(ctx, label)
  drawSparkline(ctx, history)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => (result ? resolve(result) : reject(new Error('toBlob failed'))), 'image/png')
  })
  return new Uint8Array(await blob.arrayBuffer())
}

function drawNumber(ctx: CanvasRenderingContext2D, label: string): void {
  let size = 96
  ctx.font = `700 ${size}px ${FONT}`
  const width = ctx.measureText(label).width
  if (width > CHART.width - 4) {
    size = Math.floor((size * (CHART.width - 4)) / width)
    ctx.font = `700 ${size}px ${FONT}`
  }
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(label, 0, NUMBER_HEIGHT - 10)
}

function drawSparkline(ctx: CanvasRenderingContext2D, history: PricePoint[]): void {
  if (history.length < 2) return
  const top = NUMBER_HEIGHT + 6
  const bottom = CHART.height - 6
  const right = CHART.width - 8
  const prices = history.map(point => point.p)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const span = max - min || 1
  const x = (i: number) => 2 + (i / (history.length - 1)) * (right - 2)
  const y = (p: number) => (max === min ? (top + bottom) / 2 : bottom - ((p - min) / span) * (bottom - top))

  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  history.forEach((point, i) => (i === 0 ? ctx.moveTo(x(i), y(point.p)) : ctx.lineTo(x(i), y(point.p))))
  ctx.stroke()

  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x(history.length - 1), y(prices[prices.length - 1]), 5, 0, Math.PI * 2)
  ctx.fill()
}
