export interface Market {
  id: string
  conditionId: string
  slug: string
  question: string
  outcomes: [string, string]
  tokenIds: [string, string]
  prices: [number, number]
  change24h: number | null
  volume24h: number
  endDate: string | null
  eventId: string | null
  isTradable: boolean
}

export interface BookLevel {
  price: number
  size: number
}

export interface Book {
  bids: BookLevel[]
  asks: BookLevel[]
}

export interface PricePoint {
  t: number
  p: number
}

export interface WalletPosition {
  tokenId: string
  title: string
  outcome: string
  size: number
  avgPrice: number
  value: number
  pnl: number
}
