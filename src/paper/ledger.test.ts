import { describe, expect, it } from 'vitest'
import type { Market } from '../polymarket/types'
import { STARTING_CASH, buy, holdingOf, newAccount, sell, valueOf } from './ledger'

const market: Market = {
  id: '1',
  conditionId: '0xabc',
  slug: 'rain',
  question: 'Will it rain?',
  outcomes: ['Yes', 'No'],
  tokenIds: ['yes-token', 'no-token'],
  prices: [0.5, 0.5],
  change24h: null,
  volume24h: 0,
  endDate: null,
  eventId: null,
  isTradable: true,
}

const fill = (shares: number, cash: number) => ({ shares, cash, avgPrice: cash / shares, isComplete: true })

describe('paper ledger', () => {
  it('buys and tracks cost', () => {
    const account = buy(newAccount(), market, 0, fill(20, 10))
    expect(account.cash).toBe(STARTING_CASH - 10)
    expect(holdingOf(account, 'yes-token')).toMatchObject({ shares: 20, cost: 10, outcome: 'Yes' })
  })

  it('adds to an existing holding', () => {
    let account = buy(newAccount(), market, 0, fill(20, 10))
    account = buy(account, market, 0, fill(10, 6))
    expect(holdingOf(account, 'yes-token')).toMatchObject({ shares: 30, cost: 16 })
    expect(account.holdings).toHaveLength(1)
  })

  it('refuses a buy larger than the cash balance', () => {
    const account = newAccount()
    expect(buy(account, market, 0, fill(5000, 2000))).toBe(account)
  })

  it('books profit when selling', () => {
    let account = buy(newAccount(), market, 1, fill(20, 10))
    account = sell(account, 'no-token', fill(20, 14))
    expect(account.cash).toBe(STARTING_CASH + 4)
    expect(account.realized).toBeCloseTo(4)
    expect(account.holdings).toHaveLength(0)
    expect(account.trades.map(trade => trade.side)).toEqual(['buy', 'sell'])
  })

  it('keeps the remaining cost after a partial sale', () => {
    let account = buy(newAccount(), market, 0, fill(20, 10))
    account = sell(account, 'yes-token', fill(5, 3))
    expect(holdingOf(account, 'yes-token')).toMatchObject({ shares: 15, cost: 7.5 })
    expect(account.realized).toBeCloseTo(0.5)
  })

  it('values holdings at live prices', () => {
    const account = buy(newAccount(), market, 0, fill(20, 10))
    const value = valueOf(account, () => 0.75)
    expect(value.invested).toBeCloseTo(15)
    expect(value.pnl).toBeCloseTo(5)
  })
})
