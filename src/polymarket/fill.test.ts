import { describe, expect, it } from 'vitest'
import { fillBuy, fillSell } from './fill'

const asks = [
  { price: 0.5, size: 10 },
  { price: 0.6, size: 10 },
]
const bids = [
  { price: 0.4, size: 10 },
  { price: 0.3, size: 10 },
]

describe('fillBuy', () => {
  it('fills inside the best level', () => {
    const fill = fillBuy(asks, 2.5)
    expect(fill.shares).toBeCloseTo(5)
    expect(fill.avgPrice).toBeCloseTo(0.5)
    expect(fill.isComplete).toBe(true)
  })

  it('walks the book and reports the average price', () => {
    const fill = fillBuy(asks, 8)
    expect(fill.shares).toBeCloseTo(15)
    expect(fill.cash).toBeCloseTo(8)
    expect(fill.avgPrice).toBeCloseTo(8 / 15)
  })

  it('stops when the book runs out', () => {
    const fill = fillBuy(asks, 100)
    expect(fill.shares).toBeCloseTo(20)
    expect(fill.cash).toBeCloseTo(11)
    expect(fill.isComplete).toBe(false)
  })

  it('returns nothing for an empty book', () => {
    expect(fillBuy([], 10).shares).toBe(0)
  })
})

describe('fillSell', () => {
  it('sells into the best bids first', () => {
    const fill = fillSell(bids, 15)
    expect(fill.cash).toBeCloseTo(5.5)
    expect(fill.avgPrice).toBeCloseTo(5.5 / 15)
    expect(fill.isComplete).toBe(true)
  })

  it('sells only what the book can take', () => {
    const fill = fillSell(bids, 50)
    expect(fill.shares).toBeCloseTo(20)
    expect(fill.isComplete).toBe(false)
  })
})
