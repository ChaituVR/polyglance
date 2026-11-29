import type { Book, BookLevel, Market, PricePoint, WalletPosition } from './types'

const GAMMA = 'https://gamma-api.polymarket.com'
const CLOB = 'https://clob.polymarket.com'
const DATA = 'https://data-api.polymarket.com'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new ApiError(`${res.status} from ${new URL(url).host}`, res.status)
  return res.json() as Promise<T>
}

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function toNumber(value: unknown): number | null {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(num) ? num : null
}

export function parseMarket(raw: Record<string, unknown>): Market | null {
  const outcomes = parseList(raw.outcomes)
  const tokenIds = parseList(raw.clobTokenIds)
  const prices = parseList(raw.outcomePrices).map(Number)
  if (outcomes.length !== 2 || tokenIds.length !== 2 || prices.length !== 2) return null
  if (!prices.every(Number.isFinite)) return null
  const events = Array.isArray(raw.events) ? (raw.events as Record<string, unknown>[]) : []
  return {
    id: String(raw.id),
    conditionId: String(raw.conditionId ?? ''),
    slug: String(raw.slug ?? ''),
    question: String(raw.question ?? ''),
    outcomes: [outcomes[0], outcomes[1]],
    tokenIds: [tokenIds[0], tokenIds[1]],
    prices: [prices[0], prices[1]],
    change24h: toNumber(raw.oneDayPriceChange),
    volume24h: toNumber(raw.volume24hr) ?? 0,
    endDate: typeof raw.endDate === 'string' ? raw.endDate : null,
    eventId: events[0]?.id !== undefined ? String(events[0].id) : null,
    isTradable: raw.acceptingOrders === true && raw.enableOrderBook !== false && raw.closed !== true,
  }
}

function parseMarkets(rows: unknown): Market[] {
  if (!Array.isArray(rows)) return []
  return rows.map(row => parseMarket(row as Record<string, unknown>)).filter((m): m is Market => m !== null)
}

function isOpenQuestion(market: Market): boolean {
  return market.isTradable && market.prices[0] >= 0.03 && market.prices[0] <= 0.97
}

export async function fetchTrending(limit = 8, signal?: AbortSignal): Promise<Market[]> {
  const url = `${GAMMA}/markets?limit=60&active=true&closed=false&order=volume24hr&ascending=false`
  const markets = parseMarkets(await getJson<unknown>(url, signal)).filter(isOpenQuestion)
  const seenEvents = new Set<string>()
  const picked: Market[] = []
  for (const market of markets) {
    const key = market.eventId ?? market.id
    if (seenEvents.has(key)) continue
    seenEvents.add(key)
    picked.push(market)
    if (picked.length === limit) break
  }
  return picked
}

export async function fetchMarketsById(ids: string[], signal?: AbortSignal): Promise<Market[]> {
  if (ids.length === 0) return []
  const query = ids.map(id => `id=${encodeURIComponent(id)}`).join('&')
  const markets = parseMarkets(await getJson<unknown>(`${GAMMA}/markets?${query}`, signal))
  const byId = new Map(markets.map(market => [market.id, market]))
  return ids.map(id => byId.get(id)).filter((m): m is Market => m !== undefined)
}

export async function searchMarkets(query: string, limit = 8, signal?: AbortSignal): Promise<Market[]> {
  const url = `${GAMMA}/public-search?q=${encodeURIComponent(query)}&limit_per_type=10&events_status=active`
  const body = await getJson<{ events?: { id?: unknown; markets?: unknown }[] }>(url, signal)
  const found: Market[] = []
  for (const event of body.events ?? []) {
    const markets = parseMarkets(event.markets)
      .filter(market => market.isTradable)
      .sort((a, b) => b.volume24h - a.volume24h)
    for (const market of markets.slice(0, 2)) {
      found.push({ ...market, eventId: event.id !== undefined ? String(event.id) : null })
    }
  }
  return found.sort((a, b) => b.volume24h - a.volume24h).slice(0, limit)
}

export async function fetchMidpoint(tokenId: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const body = await getJson<{ mid?: string }>(`${CLOB}/midpoint?token_id=${tokenId}`, signal)
    return toNumber(body.mid)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

function parseLevels(rows: unknown): BookLevel[] {
  if (!Array.isArray(rows)) return []
  return rows
    .map(row => {
      const level = row as { price?: unknown; size?: unknown }
      return { price: toNumber(level.price) ?? NaN, size: toNumber(level.size) ?? NaN }
    })
    .filter(level => Number.isFinite(level.price) && level.size > 0)
}

export async function fetchBook(tokenId: string, signal?: AbortSignal): Promise<Book> {
  const body = await getJson<{ bids?: unknown; asks?: unknown }>(`${CLOB}/book?token_id=${tokenId}`, signal)
  return {
    bids: parseLevels(body.bids).sort((a, b) => b.price - a.price),
    asks: parseLevels(body.asks).sort((a, b) => a.price - b.price),
  }
}

export async function fetchHistory(tokenId: string, signal?: AbortSignal): Promise<PricePoint[]> {
  const url = `${CLOB}/prices-history?market=${tokenId}&interval=1d&fidelity=15`
  const body = await getJson<{ history?: { t?: unknown; p?: unknown }[] }>(url, signal)
  return (body.history ?? [])
    .map(point => ({ t: toNumber(point.t) ?? NaN, p: toNumber(point.p) ?? NaN }))
    .filter(point => Number.isFinite(point.t) && Number.isFinite(point.p))
}

export function isWalletAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim())
}

export async function fetchWalletPositions(address: string, signal?: AbortSignal): Promise<WalletPosition[]> {
  const url = `${DATA}/v2/positions?user=${address.trim()}&limit=50`
  const body = await getJson<{ data?: Record<string, unknown>[] }>(url, signal)
  return (body.data ?? [])
    .map(row => ({
      tokenId: String(row.token_id ?? ''),
      title: String(row.title ?? ''),
      outcome: String(row.outcome ?? ''),
      size: toNumber(row.current_size) ?? 0,
      avgPrice: toNumber(row.avg_price) ?? 0,
      value: toNumber(row.current_value) ?? 0,
      pnl: toNumber(row.unrealized_pnl) ?? 0,
    }))
    .filter(position => position.size > 0)
    .sort((a, b) => b.value - a.value)
}
