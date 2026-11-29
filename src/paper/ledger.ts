import type { Fill } from '../polymarket/fill'
import type { Market } from '../polymarket/types'

export const STARTING_CASH = 1000

export interface Holding {
  tokenId: string
  marketId: string
  question: string
  outcome: string
  shares: number
  cost: number
}

export interface Trade {
  time: number
  side: 'buy' | 'sell'
  tokenId: string
  question: string
  outcome: string
  shares: number
  price: number
  cash: number
}

export interface Account {
  cash: number
  realized: number
  holdings: Holding[]
  trades: Trade[]
}

export function newAccount(): Account {
  return { cash: STARTING_CASH, realized: 0, holdings: [], trades: [] }
}

export function holdingOf(account: Account, tokenId: string): Holding | undefined {
  return account.holdings.find(holding => holding.tokenId === tokenId)
}

export function buy(account: Account, market: Market, outcomeIndex: 0 | 1, fill: Fill, time = Date.now()): Account {
  if (fill.shares <= 0 || fill.cash > account.cash + 1e-9) return account
  const tokenId = market.tokenIds[outcomeIndex]
  const outcome = market.outcomes[outcomeIndex]
  const existing = holdingOf(account, tokenId)
  const holding: Holding = {
    tokenId,
    marketId: market.id,
    question: market.question,
    outcome,
    shares: (existing?.shares ?? 0) + fill.shares,
    cost: (existing?.cost ?? 0) + fill.cash,
  }
  return {
    ...account,
    cash: account.cash - fill.cash,
    holdings: [...account.holdings.filter(item => item.tokenId !== tokenId), holding],
    trades: [
      ...account.trades,
      { time, side: 'buy', tokenId, question: market.question, outcome, shares: fill.shares, price: fill.avgPrice, cash: fill.cash },
    ],
  }
}

export function sell(account: Account, tokenId: string, fill: Fill, time = Date.now()): Account {
  const existing = holdingOf(account, tokenId)
  if (!existing || fill.shares <= 0 || fill.shares > existing.shares + 1e-9) return account
  const costSold = existing.cost * (fill.shares / existing.shares)
  const remaining = existing.shares - fill.shares
  const others = account.holdings.filter(item => item.tokenId !== tokenId)
  return {
    cash: account.cash + fill.cash,
    realized: account.realized + fill.cash - costSold,
    holdings: remaining > 1e-6 ? [...others, { ...existing, shares: remaining, cost: existing.cost - costSold }] : others,
    trades: [
      ...account.trades,
      {
        time,
        side: 'sell',
        tokenId,
        question: existing.question,
        outcome: existing.outcome,
        shares: fill.shares,
        price: fill.avgPrice,
        cash: fill.cash,
      },
    ],
  }
}

export interface Valuation {
  invested: number
  equity: number
  pnl: number
}

export function valueOf(account: Account, priceOf: (tokenId: string) => number | undefined): Valuation {
  let invested = 0
  for (const holding of account.holdings) {
    const price = priceOf(holding.tokenId)
    invested += price === undefined ? holding.cost : holding.shares * price
  }
  const equity = account.cash + invested
  return { invested, equity, pnl: equity - STARTING_CASH }
}
