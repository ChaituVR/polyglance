import type { BookLevel } from './types'

export interface Fill {
  shares: number
  cash: number
  avgPrice: number
  isComplete: boolean
}

const EMPTY: Fill = { shares: 0, cash: 0, avgPrice: 0, isComplete: false }

export function fillBuy(asks: BookLevel[], spend: number): Fill {
  if (spend <= 0) return EMPTY
  let remaining = spend
  let shares = 0
  for (const level of asks) {
    if (remaining <= 1e-9) break
    const cost = Math.min(remaining, level.price * level.size)
    shares += cost / level.price
    remaining -= cost
  }
  const cash = spend - remaining
  if (shares === 0) return EMPTY
  return { shares, cash, avgPrice: cash / shares, isComplete: remaining <= 1e-6 }
}

export function fillSell(bids: BookLevel[], sharesToSell: number): Fill {
  if (sharesToSell <= 0) return EMPTY
  let remaining = sharesToSell
  let cash = 0
  for (const level of bids) {
    if (remaining <= 1e-9) break
    const size = Math.min(remaining, level.size)
    cash += size * level.price
    remaining -= size
  }
  const shares = sharesToSell - remaining
  if (shares === 0) return EMPTY
  return { shares, cash, avgPrice: cash / shares, isComplete: remaining <= 1e-6 }
}
