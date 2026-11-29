import { describe, expect, it } from 'vitest'
import { ends, fit, money, percent, points, signedUsd, usd } from './format'

describe('format', () => {
  it('shows odds with detail only near the edges', () => {
    expect(percent(0.62)).toBe('62%')
    expect(percent(0.033)).toBe('3.3%')
    expect(percent(0.935)).toBe('93.5%')
    expect(percent(0.004)).toBe('<1%')
    expect(percent(0.9995)).toBe('>99%')
  })

  it('compacts large dollar amounts', () => {
    expect(usd(10)).toBe('$10')
    expect(usd(16.13)).toBe('$16.13')
    expect(usd(402_000)).toBe('$402K')
    expect(usd(1_100_349)).toBe('$1.1M')
    expect(money(999.917)).toBe('$999.92')
    expect(signedUsd(-0.084)).toBe('-$0.08')
    expect(signedUsd(4)).toBe('+$4.00')
  })

  it('describes the daily move in points', () => {
    expect(points(0.031)).toBe('▲ 3.1 today')
    expect(points(-0.2)).toBe('▼ 20 today')
    expect(points(0)).toBe('flat today')
    expect(points(null)).toBe('')
  })

  it('describes when a market ends', () => {
    const now = Date.parse('2026-11-24T06:00:00Z')
    expect(ends('2026-11-24T12:00:00Z', now)).toBe('Ends in 6h')
    expect(ends('2026-12-09T23:59:00Z', now)).toBe('Ends Dec 9')
    expect(ends('2028-11-08T00:00:00Z', now)).toBe('Ends Nov 8, 2028')
    expect(ends(null, now)).toBe('')
  })

  it('truncates long text', () => {
    expect(fit('short', 10)).toBe('short')
    expect(fit('a very long question about markets', 12)).toBe('a very lo...')
  })
})
