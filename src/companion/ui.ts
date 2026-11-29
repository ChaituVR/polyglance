import './style.css'
import { STAKES, type App } from '../app'
import { money, percent, shares, signedUsd, usd } from '../format'
import { fetchMarketsById, isWalletAddress, searchMarkets } from '../polymarket/api'
import type { Market } from '../polymarket/types'
import type { LocalVoice, VoiceStatus } from '../voice/voice'

const VOICE_LABEL: Record<VoiceStatus, string> = {
  idle: '',
  loading: 'Getting voice ready...',
  ready: 'Voice is ready. Hold the temple and speak.',
  unavailable: 'Voice model is missing. Typing still works.',
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

export function mountCompanion(root: HTMLElement, app: App, voice: LocalVoice): void {
  let results: Market[] = []
  let saved: Market[] = []
  let savedKey = ''
  let status = ''

  const equity = el('div', { className: 'equity' })
  const pnl = el('div', { className: 'pnl' })
  const commandInput = el('input', { placeholder: 'ten on yes', autocomplete: 'off', enterKeyHint: 'send' })
  commandInput.setAttribute('aria-label', 'Command')
  const commandStatus = el('p', { className: 'status' })
  const holdings = el('ul')
  const searchInput = el('input', { placeholder: 'bitcoin, fed, election', autocomplete: 'off', enterKeyHint: 'search' })
  searchInput.setAttribute('aria-label', 'Search markets')
  const resultList = el('ul')
  const savedList = el('ul')
  const chips = el('div', { className: 'chips' })
  const walletInput = el('input', { placeholder: '0x wallet address', autocomplete: 'off', spellcheck: false })
  walletInput.setAttribute('aria-label', 'Polymarket wallet address')
  const walletStatus = el('p', { className: 'status' })

  const commandForm = el('form', {}, [commandInput, el('button', { className: 'primary', textContent: 'Send' })])
  commandForm.addEventListener('submit', async event => {
    event.preventDefault()
    const spoken = commandInput.value.trim()
    if (!spoken) return
    commandInput.value = ''
    status = `Sent "${spoken}" to the glasses`
    render()
    await app.command(spoken)
  })

  const searchForm = el('form', {}, [searchInput, el('button', { textContent: 'Search' })])
  searchForm.addEventListener('submit', async event => {
    event.preventDefault()
    const query = searchInput.value.trim()
    if (!query) return
    results = await searchMarkets(query).catch(() => [])
    render()
    await app.openDeck('search', query)
  })

  const walletForm = el('form', {}, [walletInput, el('button', { textContent: 'Save' })])
  walletForm.addEventListener('submit', async event => {
    event.preventDefault()
    const wallet = walletInput.value.trim()
    if (wallet && !isWalletAddress(wallet)) {
      walletStatus.textContent = 'That is not a wallet address.'
      return
    }
    await app.updateSettings({ wallet })
    walletStatus.textContent = wallet ? 'Its positions now show under Positions on the glasses.' : ''
  })

  const resetButton = el('button', { textContent: 'Reset to $1,000' })
  resetButton.addEventListener('click', () => void app.resetAccount())

  root.replaceChildren(
    el('header', {}, [el('h1', { textContent: 'PolyGlance paper account' }), pnl]),
    equity,
    el('section', {}, [el('h2', { textContent: 'Say it or type it' }), commandForm, commandStatus]),
    el('section', {}, [el('div', { className: 'row' }, [el('h2', { textContent: 'Positions' }), resetButton]), holdings]),
    el('section', {}, [el('h2', { textContent: 'Find markets' }), searchForm, resultList]),
    el('section', {}, [el('h2', { textContent: 'Watchlist' }), savedList]),
    el('section', {}, [el('h2', { textContent: 'Default stake' }), chips]),
    el('section', {}, [el('h2', { textContent: 'Read-only wallet' }), walletForm, walletStatus]),
  )

  function marketRow(market: Market): HTMLLIElement {
    const isSaved = app.settings.watchlist.includes(market.id)
    const toggle = el('button', { textContent: isSaved ? 'Saved' : 'Save' })
    toggle.setAttribute('aria-pressed', String(isSaved))
    toggle.addEventListener('click', () => void app.toggleSaved(market.id))
    const price = app.priceOf(market.tokenIds[0]) ?? market.prices[0]
    return el('li', {}, [
      el('div', { className: 'title' }, [market.question, el('small', { textContent: `${market.outcomes[0]} ${percent(price)}` })]),
      toggle,
    ])
  }

  async function refreshSaved(): Promise<void> {
    const key = app.settings.watchlist.join(',')
    if (key === savedKey) return
    savedKey = key
    saved = await fetchMarketsById(app.settings.watchlist).catch(() => saved)
    render()
  }

  function render(): void {
    const value = app.valuation
    equity.textContent = money(value.equity)
    pnl.textContent = signedUsd(value.pnl)
    pnl.className = `pnl ${value.pnl < 0 ? 'loss' : 'gain'}`
    commandStatus.textContent = status || VOICE_LABEL[voice.status]

    holdings.replaceChildren(
      ...app.account.holdings.map(holding => {
        const price = app.priceOf(holding.tokenId)
        const gain = price === undefined ? 0 : holding.shares * price - holding.cost
        return el('li', {}, [
          el('div', { className: 'title' }, [
            holding.question,
            el('small', { textContent: `${shares(holding.shares)} ${holding.outcome} for ${usd(holding.cost)}` }),
          ]),
          el('span', { className: `figure ${gain < 0 ? 'loss' : 'gain'}`, textContent: signedUsd(gain) }),
        ])
      }),
    )
    if (app.account.holdings.length === 0) {
      holdings.replaceChildren(el('p', { className: 'empty', textContent: 'No bets yet. Tap a market on the glasses.' }))
    }

    resultList.replaceChildren(...results.map(marketRow))
    savedList.replaceChildren(...saved.map(marketRow))
    if (saved.length === 0) {
      savedList.replaceChildren(el('p', { className: 'empty', textContent: 'Nothing saved yet.' }))
    }

    chips.replaceChildren(
      ...STAKES.map(stake => {
        const chip = el('button', { textContent: usd(stake) })
        chip.setAttribute('aria-pressed', String(app.settings.stake === stake))
        chip.addEventListener('click', () => void app.updateSettings({ stake }))
        return chip
      }),
    )
    if (document.activeElement !== walletInput) walletInput.value = app.settings.wallet
    void refreshSaved()
  }

  app.onChange = render
  voice.onStatus = render
  render()
}
