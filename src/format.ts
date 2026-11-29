export function percent(price: number): string {
  if (!Number.isFinite(price)) return '--'
  const value = price * 100
  if (value < 1) return '<1%'
  if (value > 99) return '>99%'
  if (value < 10 || value > 90) return `${trim(value, 1)}%`
  return `${Math.round(value)}%`
}

export function cents(price: number): string {
  if (!Number.isFinite(price)) return '--'
  return `${trim(price * 100, 1)}c`
}

export function usd(amount: number): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}$${trim(abs / 1e9, 1)}B`
  if (abs >= 1e6) return `${sign}$${trim(abs / 1e6, 1)}M`
  if (abs >= 1e4) return `${sign}$${Math.round(abs / 1e3)}K`
  if (abs >= 100 || Number.isInteger(abs)) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
  return `${sign}$${abs.toFixed(2)}`
}

export function money(amount: number): string {
  const abs = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${amount < 0 ? '-' : ''}$${abs}`
}

export function signedUsd(amount: number): string {
  const rounded = Math.round(amount * 100) / 100
  if (rounded === 0) return '$0.00'
  return `${rounded > 0 ? '+' : '-'}$${Math.abs(rounded).toFixed(2)}`
}

export function points(change: number | null): string {
  if (change === null || !Number.isFinite(change)) return ''
  const value = Math.abs(change * 100)
  if (value < 0.05) return 'flat today'
  return `${change > 0 ? '▲' : '▼'} ${trim(value, 1)} today`
}

export function shares(count: number): string {
  if (count >= 1000) return Math.round(count).toLocaleString('en-US')
  return trim(count, 1)
}

export function ends(endDate: string | null, now = Date.now()): string {
  if (!endDate) return ''
  const end = Date.parse(endDate)
  if (!Number.isFinite(end)) return ''
  const hours = (end - now) / 36e5
  if (hours <= 0) return 'Ending now'
  if (hours < 1) return `Ends in ${Math.max(1, Math.round(hours * 60))}m`
  if (hours < 48) return `Ends in ${Math.round(hours)}h`
  const date = new Date(end)
  const month = date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  const sameYear = date.getUTCFullYear() === new Date(now).getUTCFullYear()
  return `Ends ${month} ${date.getUTCDate()}${sameYear ? '' : `, ${date.getUTCFullYear()}`}`
}

export function fit(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 3).trimEnd()}...`
}

function trim(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.0+$/, '')
}
