import { CHART } from '../glasses/chart'
import type { MenuItem, Page } from '../glasses/display'
import { ends, fit, money, percent, points, shares, signedUsd, usd } from '../format'
import type { Account, Holding, Valuation } from '../paper/ledger'
import type { Market, WalletPosition } from '../polymarket/types'

export const MENU = { trending: 1, watchlist: 2, positions: 3, save: 4 } as const

const DECK_MENU: MenuItem[] = [
  { id: MENU.trending, label: 'Trending' },
  { id: MENU.watchlist, label: 'Watchlist' },
  { id: MENU.positions, label: 'Positions' },
  { id: MENU.save, label: 'Save market' },
]

const MARGIN = 12
const WIDTH = 552

export interface CardView {
  market: Market
  change: number | null
  holding: { held: Holding; pnl: number } | null
  position: string
  isSaved: boolean
}

export function marketCard(view: CardView): Page {
  const { market, change, holding } = view
  const stats = [
    fit(market.outcomes[0], 20),
    points(change),
    `${usd(market.volume24h)} today`,
    ends(market.endDate),
    holding ? `You ${shares(holding.held.shares)} ${fit(holding.held.outcome, 8)} ${signedUsd(holding.pnl)}` : '',
  ].filter(Boolean)
  return {
    layout: 'card',
    menu: DECK_MENU,
    images: [{ name: 'chart', x: MARGIN, y: 76, w: CHART.width, h: CHART.height }],
    texts: [
      { name: 'question', x: MARGIN, y: 6, w: WIDTH, h: 60, content: fit(market.question, 98) },
      { name: 'stats', x: 316, y: 76, w: 248, h: 150, content: stats.join('\n') },
      {
        name: 'hint',
        x: MARGIN,
        y: 254,
        w: WIDTH,
        h: 30,
        brightness: 2,
        content: `${view.isSaved ? '★ ' : ''}${view.position}  ·  tap bet  ·  hold talk`,
      },
    ],
  }
}

export function chartLabel(price: number): string {
  return percent(price)
}

export function note(title: string, body: string, hint: string, withMenu = false): Page {
  return {
    layout: withMenu ? 'note-menu' : 'note',
    menu: withMenu ? DECK_MENU : undefined,
    texts: [
      { name: 'title', x: MARGIN, y: 6, w: WIDTH, h: 60, content: fit(title, 98) },
      { name: 'body', x: MARGIN, y: 76, w: WIDTH, h: 168, content: body },
      { name: 'hint', x: MARGIN, y: 254, w: WIDTH, h: 30, brightness: 2, content: hint },
    ],
  }
}

export function accountCard(account: Account, value: Valuation, position: string): Page {
  const count = account.holdings.length
  return note(
    `Paper account ${money(value.equity)}`,
    [
      `${signedUsd(value.pnl)} overall`,
      `${money(account.cash)} cash`,
      `${usd(value.invested)} in ${count} ${count === 1 ? 'position' : 'positions'}`,
    ].join('\n'),
    `${position}  ·  swipe for positions`,
    true,
  )
}

export function walletCard(item: WalletPosition, position: string): Page {
  return note(
    item.title,
    [
      `${shares(item.size)} ${fit(item.outcome, 20)}`,
      `Worth ${usd(item.value)}  ${signedUsd(item.pnl)}`,
      `Bought at ${percent(item.avgPrice)}`,
    ].join('\n'),
    `${position}  ·  wallet, read only`,
    true,
  )
}

export function ticket(market: Market, summary: string, rows: string[]): Page {
  return {
    layout: 'ticket',
    texts: [
      { name: 'question', x: MARGIN, y: 6, w: WIDTH, h: 30, content: fit(market.question, 50) },
      { name: 'summary', x: MARGIN, y: 36, w: WIDTH, h: 30, brightness: 2, content: summary },
    ],
    list: { name: 'actions', x: 4, y: 70, w: 568, h: 216, items: rows.map(row => fit(row, 60)) },
  }
}
