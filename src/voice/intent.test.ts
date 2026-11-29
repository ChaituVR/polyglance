import { describe, expect, it } from 'vitest'
import { parseAmount, parseIntent } from './intent'

describe('parseAmount', () => {
  it.each([
    ['10 on yes', 10],
    ['$25', 25],
    ['ten on no', 10],
    ['bet twenty five on yes', 25],
    ['fifty bucks', 50],
    ['a hundred on yes', 100],
    ['two hundred and fifty', 250],
    ['1k on no', 1000],
    ['buy yes', null],
  ])('%s -> %s', (text, expected) => {
    expect(parseAmount(text)).toBe(expected)
  })
})

describe('parseIntent', () => {
  it('reads a stake and a side', () => {
    expect(parseIntent('Bet twenty five on yes.')).toEqual({ type: 'buy', outcomeIndex: 0, amount: 25 })
    expect(parseIntent('ten on no')).toEqual({ type: 'buy', outcomeIndex: 1, amount: 10 })
  })

  it('leaves the stake and side open when they are not said', () => {
    expect(parseIntent('buy')).toEqual({ type: 'buy', outcomeIndex: null, amount: null })
    expect(parseIntent('no')).toEqual({ type: 'buy', outcomeIndex: 1, amount: null })
  })

  it('recovers a misheard ten', () => {
    expect(parseIntent('Then on no')).toEqual({ type: 'buy', outcomeIndex: 1, amount: 10 })
  })

  it('matches named outcomes', () => {
    const outcomes = ['PVISION', 'DENDELE CS']
    expect(parseIntent('twenty on dendele', outcomes)).toEqual({ type: 'buy', outcomeIndex: 1, amount: 20 })
    expect(parseIntent('buy pvision', outcomes)).toEqual({ type: 'buy', outcomeIndex: 0, amount: null })
  })

  it('searches', () => {
    expect(parseIntent('Find bitcoin.')).toEqual({ type: 'search', query: 'bitcoin' })
    expect(parseIntent('Show me the Fed.')).toEqual({ type: 'search', query: 'fed' })
    expect(parseIntent('odds on the election')).toEqual({ type: 'search', query: 'election' })
    expect(parseIntent('ethereum')).toEqual({ type: 'search', query: 'ethereum' })
  })

  it('switches decks and steps through markets', () => {
    expect(parseIntent('Positions')).toEqual({ type: 'deck', deck: 'positions' })
    expect(parseIntent('show my portfolio')).toEqual({ type: 'deck', deck: 'positions' })
    expect(parseIntent('trending')).toEqual({ type: 'deck', deck: 'trending' })
    expect(parseIntent('watchlist')).toEqual({ type: 'deck', deck: 'watchlist' })
    expect(parseIntent('next')).toEqual({ type: 'step', direction: 1 })
    expect(parseIntent('previous')).toEqual({ type: 'step', direction: -1 })
  })

  it('sells, saves, confirms and cancels', () => {
    expect(parseIntent('sell')).toEqual({ type: 'sell' })
    expect(parseIntent('cash out')).toEqual({ type: 'sell' })
    expect(parseIntent('save this')).toEqual({ type: 'save' })
    expect(parseIntent('confirm')).toEqual({ type: 'confirm' })
    expect(parseIntent('never mind')).toEqual({ type: 'cancel' })
  })

  it('returns unknown for silence', () => {
    expect(parseIntent('  ')).toEqual({ type: 'unknown' })
  })
})
