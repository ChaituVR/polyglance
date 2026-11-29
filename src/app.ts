import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'
import { renderGlance } from './glasses/chart'
import { Display, type Page } from './glasses/display'
import type { Input } from './glasses/input'
import { fit, percent, shares, signedUsd, usd } from './format'
import { buy, holdingOf, newAccount, sell, valueOf, type Account, type Holding } from './paper/ledger'
import {
  fetchBook,
  fetchHistory,
  fetchMarketsById,
  fetchMidpoint,
  fetchTrending,
  fetchWalletPositions,
  isWalletAddress,
  searchMarkets,
} from './polymarket/api'
import { fillBuy, fillSell } from './polymarket/fill'
import type { Market, PricePoint, WalletPosition } from './polymarket/types'
import { MENU, accountCard, chartLabel, marketCard, note, ticket, walletCard } from './screens/pages'
import { Store } from './store'
import { parseIntent, type Intent } from './voice/intent'
import type { Voice } from './voice/voice'

export const STAKES = [5, 10, 25, 50, 100] as const

export interface Settings {
  stake: number
  wallet: string
  watchlist: string[]
}

type DeckKind = 'trending' | 'watchlist' | 'positions' | 'search'

type Item =
  | { kind: 'market'; market: Market }
  | { kind: 'account' }
  | { kind: 'wallet'; position: WalletPosition }
  | { kind: 'empty'; title: string; body: string }

interface Row {
  label: string
  run: () => void | Promise<void>
}

type Mode = 'card' | 'ticket' | 'receipt' | 'listening'

const REFRESH_MS = 5000
const RECEIPT_MS = 3500
const HISTORY_TTL_MS = 120000

export class App {
  settings: Settings = { stake: 10, wallet: '', watchlist: [] }
  account: Account = newAccount()
  onChange: () => void = () => {}

  private readonly display: Display
  private readonly store: Store
  private deckKind: DeckKind = 'trending'
  private deckTitle = 'Trending'
  private items: Item[] = []
  private index = 0
  private mode: Mode = 'card'
  private rows: Row[] = []
  private prices = new Map<string, number>()
  private histories = new Map<string, { at: number; points: PricePoint[] }>()
  private chartKey = ''
  private receiptTimer: number | undefined
  private renderToken = 0

  constructor(
    bridge: EvenAppBridge,
    private readonly voice: Voice,
  ) {
    this.display = new Display(bridge)
    this.store = new Store(bridge)
  }

  async start(): Promise<void> {
    await this.show(note('PolyGlance', 'Loading live odds...', ' '))
    this.settings = { ...this.settings, ...(await this.store.read<Partial<Settings>>('settings', {})) }
    this.account = { ...newAccount(), ...(await this.store.read<Partial<Account>>('account', {})) }
    await this.openDeck(this.settings.watchlist.length > 0 ? 'watchlist' : 'trending')
    window.setInterval(() => void this.refreshLive(), REFRESH_MS)
    this.onChange()
  }

  get valuation() {
    return valueOf(this.account, tokenId => this.prices.get(tokenId))
  }

  priceOf(tokenId: string): number | undefined {
    return this.prices.get(tokenId)
  }

  handle(input: Input): void {
    if (input.type === 'audio') {
      this.voice.push(input.pcm)
      return
    }
    if (input.type === 'exit') return
    if (input.type === 'holdStart') return void this.startListening()
    if (input.type === 'holdEnd') return void this.stopListening()
    if (input.type === 'menu') return void this.handleMenu(input.id)

    if (this.mode === 'ticket') {
      if (input.type === 'select') void this.rows[input.index]?.run()
      if (input.type === 'doubleTap') void this.showCard()
      return
    }
    if (this.mode === 'receipt') {
      if (input.type === 'tap' || input.type === 'doubleTap') void this.showCard()
      return
    }
    if (this.mode !== 'card') return
    if (input.type === 'doubleTap') return void this.display.exit()
    if (input.type === 'down') return void this.step(1)
    if (input.type === 'up') return void this.step(-1)
    if (input.type === 'tap') void this.openTicket()
  }

  async command(spoken: string): Promise<void> {
    const market = this.currentMarket()
    await this.act(parseIntent(spoken, market?.outcomes), spoken)
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch }
    await this.store.write('settings', this.settings)
    if (this.mode === 'card') await this.showCard()
    this.onChange()
  }

  async toggleSaved(marketId: string): Promise<void> {
    const isSaved = this.settings.watchlist.includes(marketId)
    const watchlist = isSaved
      ? this.settings.watchlist.filter(id => id !== marketId)
      : [...this.settings.watchlist, marketId]
    await this.updateSettings({ watchlist })
    if (this.deckKind === 'watchlist') await this.openDeck('watchlist')
  }

  async resetAccount(): Promise<void> {
    this.account = newAccount()
    await this.store.write('account', this.account)
    if (this.mode === 'card') await this.showCard()
    this.onChange()
  }

  async openDeck(kind: DeckKind, query = ''): Promise<void> {
    const token = ++this.renderToken
    try {
      const { title, items } = await this.loadDeck(kind, query)
      if (token !== this.renderToken) return
      this.deckKind = kind
      this.deckTitle = title
      this.items = items
      this.index = 0
      for (const item of items) {
        if (item.kind === 'market') this.seedPrices(item.market)
      }
    } catch (err) {
      console.error('[app] deck failed', err)
      this.items = [{ kind: 'empty', title: 'No connection', body: 'Could not reach Polymarket.\nTap to try again.' }]
      this.deckKind = kind
      this.deckTitle = 'Offline'
      this.index = 0
    }
    await this.showCard()
    this.onChange()
  }

  private async loadDeck(kind: DeckKind, query: string): Promise<{ title: string; items: Item[] }> {
    if (kind === 'trending') {
      return { title: 'Trending', items: (await fetchTrending()).map(market => ({ kind: 'market', market })) }
    }
    if (kind === 'watchlist') {
      const markets = await fetchMarketsById(this.settings.watchlist)
      const items: Item[] = markets.map(market => ({ kind: 'market', market }))
      if (items.length === 0) {
        items.push({ kind: 'empty', title: 'Watchlist is empty', body: 'Open the menu on any market\nand pick Save.' })
      }
      return { title: 'Watchlist', items }
    }
    if (kind === 'search') {
      const markets = await searchMarkets(query)
      const items: Item[] = markets.map(market => ({ kind: 'market', market }))
      if (items.length === 0) {
        items.push({ kind: 'empty', title: `Nothing for "${fit(query, 40)}"`, body: 'Hold and say another topic.' })
      }
      return { title: fit(query, 14), items }
    }
    const marketIds = [...new Set(this.account.holdings.map(holding => holding.marketId))]
    const [markets, wallet] = await Promise.all([
      fetchMarketsById(marketIds),
      isWalletAddress(this.settings.wallet) ? fetchWalletPositions(this.settings.wallet) : Promise.resolve([]),
    ])
    return {
      title: 'Positions',
      items: [
        { kind: 'account' },
        ...markets.map((market): Item => ({ kind: 'market', market })),
        ...wallet.map((position): Item => ({ kind: 'wallet', position })),
      ],
    }
  }

  private seedPrices(market: Market): void {
    market.tokenIds.forEach((tokenId, i) => {
      if (!this.prices.has(tokenId)) this.prices.set(tokenId, market.prices[i])
    })
  }

  private currentMarket(): Market | null {
    const item = this.items[this.index]
    return item?.kind === 'market' ? item.market : null
  }

  private async show(page: Page): Promise<void> {
    const isRebuilt = await this.display.show(page)
    if (isRebuilt) this.chartKey = ''
  }

  private position(): string {
    return `${this.deckTitle} ${this.index + 1}/${this.items.length}`
  }

  private async step(direction: 1 | -1): Promise<void> {
    if (this.items.length < 2) return
    this.index = (this.index + direction + this.items.length) % this.items.length
    await this.showCard()
  }

  private async showCard(): Promise<void> {
    window.clearTimeout(this.receiptTimer)
    this.mode = 'card'
    const token = ++this.renderToken
    const item = this.items[this.index]
    if (!item) return
    if (item.kind === 'empty') return this.show(note(item.title, item.body, this.position(), true))
    if (item.kind === 'account') return this.show(accountCard(this.account, this.valuation, this.position()))
    if (item.kind === 'wallet') return this.show(walletCard(item.position, this.position()))

    const market = item.market
    await this.paintMarket(market)
    const [mid, history] = await Promise.all([
      fetchMidpoint(market.tokenIds[0]).catch(() => null),
      this.loadHistory(market.tokenIds[0]),
    ])
    if (token !== this.renderToken) return
    if (mid !== null) this.setPrice(market, mid)
    await this.paintMarket(market, history)
  }

  private setPrice(market: Market, firstOutcomePrice: number): void {
    this.prices.set(market.tokenIds[0], firstOutcomePrice)
    this.prices.set(market.tokenIds[1], 1 - firstOutcomePrice)
  }

  private async loadHistory(tokenId: string): Promise<PricePoint[]> {
    const cached = this.histories.get(tokenId)
    if (cached && Date.now() - cached.at < HISTORY_TTL_MS) return cached.points
    try {
      const points = await fetchHistory(tokenId)
      this.histories.set(tokenId, { at: Date.now(), points })
      return points
    } catch {
      return cached?.points ?? []
    }
  }

  private async paintMarket(market: Market, history?: PricePoint[]): Promise<void> {
    const price = this.prices.get(market.tokenIds[0]) ?? market.prices[0]
    const points = history ?? this.histories.get(market.tokenIds[0])?.points ?? []
    const change = points.length > 1 ? price - points[0].p : market.change24h
    await this.show(
      marketCard({
        market,
        change,
        holding: this.heldIn(market),
        position: this.position(),
        isSaved: this.settings.watchlist.includes(market.id),
      }),
    )
    const label = chartLabel(price)
    const key = `${market.id}|${label}|${points.length}|${points[points.length - 1]?.t ?? 0}`
    if (key === this.chartKey) return
    this.chartKey = key
    try {
      this.display.setImage('chart', await renderGlance(label, points))
    } catch (err) {
      console.error('[app] chart failed', err)
    }
  }

  private heldIn(market: Market): { held: Holding; pnl: number } | null {
    for (const tokenId of market.tokenIds) {
      const held = holdingOf(this.account, tokenId)
      if (!held) continue
      const price = this.prices.get(tokenId)
      return { held, pnl: price === undefined ? 0 : held.shares * price - held.cost }
    }
    return null
  }

  private async refreshLive(): Promise<void> {
    if (this.mode !== 'card' || document.hidden) return
    const market = this.currentMarket()
    if (!market) return
    const token = this.renderToken
    const mid = await fetchMidpoint(market.tokenIds[0]).catch(() => null)
    if (mid === null || token !== this.renderToken || this.mode !== 'card') return
    if (mid === this.prices.get(market.tokenIds[0])) return
    this.setPrice(market, mid)
    await this.paintMarket(market)
    this.onChange()
  }

  private async handleMenu(id: number): Promise<void> {
    if (id === MENU.trending) return this.openDeck('trending')
    if (id === MENU.watchlist) return this.openDeck('watchlist')
    if (id === MENU.positions) return this.openDeck('positions')
    if (id === MENU.save) {
      const market = this.currentMarket()
      if (market) await this.toggleSaved(market.id)
    }
  }

  private async openTicket(preferred?: { outcomeIndex: 0 | 1; amount: number }, heard?: string): Promise<void> {
    const item = this.items[this.index]
    if (item?.kind === 'empty') return this.openDeck(this.deckKind === 'search' ? 'trending' : this.deckKind)
    const market = this.currentMarket()
    if (!market) return
    const token = ++this.renderToken
    this.mode = 'ticket'
    const stake = preferred?.amount ?? this.settings.stake
    const books = await Promise.all(market.tokenIds.map(tokenId => fetchBook(tokenId).catch(() => null)))
    if (token !== this.renderToken) return

    const buyRow = (outcomeIndex: 0 | 1): Row => {
      const outcome = fit(market.outcomes[outcomeIndex], 16)
      const book = books[outcomeIndex]
      const quote = book ? fillBuy(book.asks, stake) : null
      if (stake > this.account.cash) {
        return { label: `Buy ${outcome} ${usd(stake)}  ·  not enough cash`, run: () => {} }
      }
      if (!quote || quote.shares === 0) {
        return { label: `Buy ${outcome} ${usd(stake)}  ·  no sellers now`, run: () => {} }
      }
      return {
        label: `Buy ${outcome} ${usd(stake)}  ·  ${shares(quote.shares)} shares at ${percent(quote.avgPrice)}`,
        run: () => this.placeBuy(market, outcomeIndex, stake),
      }
    }

    const first = preferred?.outcomeIndex ?? 0
    const rows: Row[] = [buyRow(first), buyRow(first === 0 ? 1 : 0)]
    market.tokenIds.forEach((tokenId, i) => {
      const held = holdingOf(this.account, tokenId)
      const book = books[i]
      if (!held || !book) return
      const quote = fillSell(book.bids, held.shares)
      if (quote.shares === 0) return
      const proceeds = `${usd(quote.cash)} (${signedUsd(quote.cash - held.cost * (quote.shares / held.shares))})`
      rows.push({
        label: `Sell ${shares(quote.shares)} ${fit(held.outcome, 12)}  ·  ${proceeds}`,
        run: () => this.placeSell(market, tokenId),
      })
    })
    if (!preferred) {
      const next = STAKES[(STAKES.findIndex(value => value === stake) + 1) % STAKES.length]
      rows.push({
        label: `Change stake to ${usd(next)}`,
        run: async () => {
          await this.updateSettings({ stake: next })
          await this.openTicket()
        },
      })
    }
    rows.push({ label: 'Back', run: () => this.showCard() })

    this.rows = rows
    const summary = heard
      ? `Heard "${fit(heard, 30)}"`
      : `Paper cash ${usd(this.account.cash)}  ·  tap to place`
    await this.show(ticket(market, summary, rows.map(row => row.label)))
  }

  private async placeBuy(market: Market, outcomeIndex: 0 | 1, stake: number): Promise<void> {
    try {
      const book = await fetchBook(market.tokenIds[outcomeIndex])
      const fill = fillBuy(book.asks, stake)
      if (fill.shares === 0) return this.receipt('No sellers right now', 'Nothing was bought.')
      this.account = buy(this.account, market, outcomeIndex, fill)
      await this.store.write('account', this.account)
      this.onChange()
      const outcome = market.outcomes[outcomeIndex]
      await this.receipt(
        `Bought ${shares(fill.shares)} ${fit(outcome, 20)}`,
        [
          `${usd(fill.cash)} at ${percent(fill.avgPrice)} average`,
          `Pays ${usd(fill.shares)} if ${fit(outcome, 16)} wins`,
          `Paper cash left ${usd(this.account.cash)}`,
        ].join('\n'),
      )
    } catch (err) {
      console.error('[app] buy failed', err)
      await this.receipt('Order failed', 'Could not reach the order book.')
    }
  }

  private async placeSell(market: Market, tokenId: string): Promise<void> {
    const held = holdingOf(this.account, tokenId)
    if (!held) return this.showCard()
    try {
      const book = await fetchBook(tokenId)
      const fill = fillSell(book.bids, held.shares)
      if (fill.shares === 0) return this.receipt('No buyers right now', 'Nothing was sold.')
      const profit = fill.cash - held.cost * (fill.shares / held.shares)
      this.account = sell(this.account, tokenId, fill)
      await this.store.write('account', this.account)
      this.onChange()
      await this.receipt(
        `Sold ${shares(fill.shares)} ${fit(held.outcome, 20)}`,
        [
          `${usd(fill.cash)} at ${percent(fill.avgPrice)} average`,
          `${signedUsd(profit)} on this position`,
          `Paper cash ${usd(this.account.cash)}`,
        ].join('\n'),
      )
    } catch (err) {
      console.error('[app] sell failed', err, market.id)
      await this.receipt('Order failed', 'Could not reach the order book.')
    }
  }

  private async receipt(title: string, body: string): Promise<void> {
    this.renderToken++
    this.mode = 'receipt'
    await this.show(note(title, body, 'tap to continue'))
    window.clearTimeout(this.receiptTimer)
    this.receiptTimer = window.setTimeout(() => {
      if (this.mode === 'receipt') void this.showCard()
    }, RECEIPT_MS)
  }

  private async startListening(): Promise<void> {
    if (this.mode === 'listening') return
    window.clearTimeout(this.receiptTimer)
    this.renderToken++
    this.mode = 'listening'
    await this.show(note('Listening...', '"ten on yes"\n"find bitcoin"\n"positions"', 'release to send'))
    await this.voice.start()
  }

  async hear(pcm: Uint8Array): Promise<void> {
    window.clearTimeout(this.receiptTimer)
    this.renderToken++
    this.mode = 'listening'
    await this.understand(() => this.voice.transcribe(pcm))
  }

  private async stopListening(): Promise<void> {
    if (this.mode !== 'listening') return
    await this.understand(() => this.voice.stop())
  }

  private async understand(listen: () => Promise<string>): Promise<void> {
    await this.show(note('Got it', 'Working it out...', ' '))
    try {
      const spoken = await listen()
      if (!spoken) return this.receipt('Did not catch that', 'Hold, speak, then release.')
      await this.command(spoken)
    } catch (err) {
      console.error('[app] voice failed', err)
      await this.receipt('Voice is not ready', err instanceof Error ? fit(err.message, 90) : 'Try again.')
    }
  }

  private async act(intent: Intent, heard: string): Promise<void> {
    const market = this.currentMarket()
    switch (intent.type) {
      case 'search':
        return this.openDeck('search', intent.query)
      case 'deck':
        return this.openDeck(intent.deck)
      case 'step':
        this.mode = 'card'
        return this.step(intent.direction)
      case 'save':
        if (market) await this.toggleSaved(market.id)
        return this.showCard()
      case 'cancel':
        return this.showCard()
      case 'confirm':
        if (this.rows.length > 0 && market) return void (await this.rows[0].run())
        return this.showCard()
      case 'sell': {
        const tokenId = market?.tokenIds.find(id => holdingOf(this.account, id))
        if (!market || !tokenId) return this.receipt('Nothing to sell here', `Heard "${fit(heard, 40)}"`)
        return this.openTicket(undefined, heard)
      }
      case 'buy':
        if (!market) return this.receipt('Open a market first', `Heard "${fit(heard, 40)}"`)
        return this.openTicket(
          { outcomeIndex: intent.outcomeIndex ?? 0, amount: intent.amount ?? this.settings.stake },
          heard,
        )
      default:
        return this.receipt('Did not catch that', `Heard "${fit(heard, 60)}"`)
    }
  }
}
