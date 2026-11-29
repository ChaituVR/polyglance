export type Intent =
  | { type: 'buy'; outcomeIndex: 0 | 1 | null; amount: number | null }
  | { type: 'sell' }
  | { type: 'search'; query: string }
  | { type: 'deck'; deck: 'trending' | 'watchlist' | 'positions' }
  | { type: 'step'; direction: 1 | -1 }
  | { type: 'save' }
  | { type: 'confirm' }
  | { type: 'cancel' }
  | { type: 'unknown' }

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}
const SEARCH_LEAD = /^(?:find|search(?: for)?|show(?: me)?|look up|odds (?:on|for|of)|what about|what are the odds (?:on|of|for))\s+(.+)$/
const BUY_WORDS = /\b(buy|bet|put|wager|long|back)\b/
const SELL_WORDS = /\b(sell|close|cash out|exit position|dump)\b/
const FILLER = new Set(['the', 'a', 'an', 'on', 'of', 'for', 'to', 'please', 'market', 'markets', 'me'])

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[$,]/g, ' ')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(then|tin|den) (?=on|dollars|bucks|yes|no)/, 'ten ')
    .replace(/^(sale|cell|sel|sell it|cash out)$/, 'sell')
}

export function parseAmount(text: string): number | null {
  const digits = text.match(/\b(\d+(?:\.\d+)?)\s*(k|grand|thousand)?\b/)
  if (digits) {
    const value = Number(digits[1]) * (digits[2] ? 1000 : 1)
    return value > 0 ? value : null
  }
  let total = 0
  let current = 0
  let hasNumber = false
  for (const word of text.split(' ')) {
    if (word in UNITS) {
      current += UNITS[word]
      hasNumber = true
    } else if (word in TENS) {
      current += TENS[word]
      hasNumber = true
    } else if (word === 'hundred' && (hasNumber || current === 0)) {
      current = (current || 1) * 100
      hasNumber = true
    } else if ((word === 'thousand' || word === 'grand') && (hasNumber || current === 0)) {
      total += (current || 1) * 1000
      current = 0
      hasNumber = true
    } else if (hasNumber && word !== 'and') {
      break
    }
  }
  const value = total + current
  return hasNumber && value > 0 ? value : null
}

function matchOutcome(text: string, outcomes: readonly string[]): 0 | 1 | null {
  const words = new Set(text.split(' '))
  const names = outcomes.map(normalize)
  for (const index of [0, 1] as const) {
    if (names[index] && text.includes(names[index])) return index
  }
  if (words.has('yes') || words.has('yeah') || words.has('yep')) return names.indexOf('yes') === 1 ? 1 : 0
  if (words.has('no') || words.has('nope')) return names.indexOf('no') === 0 ? 0 : 1
  for (const index of [0, 1] as const) {
    const parts = names[index].split(' ').filter(part => part.length > 3)
    if (parts.some(part => words.has(part))) return index
  }
  return null
}

export function parseIntent(spoken: string, outcomes: readonly string[] = ['Yes', 'No']): Intent {
  const text = normalize(spoken)
  if (!text) return { type: 'unknown' }

  const place = text.replace(/^(?:show|open|go to|see|view|check)\s+/, '').replace(/^(?:me |my |the )+/, '')
  if (/^(positions?|portfolio|bets|holdings|balance|account)$/.test(place)) return { type: 'deck', deck: 'positions' }
  if (/^(trending|top markets|popular)$/.test(place)) return { type: 'deck', deck: 'trending' }
  if (/^(watch ?list|saved|favou?rites)$/.test(place)) return { type: 'deck', deck: 'watchlist' }

  const search = text.match(SEARCH_LEAD)
  if (search) return { type: 'search', query: stripFiller(search[1]) }

  if (/^(confirm|do it|go|place it|send it|okay|ok)$/.test(text)) return { type: 'confirm' }
  if (/^(cancel|never mind|nevermind|stop|go back|back)$/.test(text)) return { type: 'cancel' }
  if (/^(next|skip|next one|next market)$/.test(text)) return { type: 'step', direction: 1 }
  if (/^(previous|last one|previous market|before)$/.test(text)) return { type: 'step', direction: -1 }
  if (/^(save|watch|follow|star|unsave|unwatch|remove)( this| it| market)*$/.test(text)) return { type: 'save' }
  if (SELL_WORDS.test(text)) return { type: 'sell' }

  const amount = parseAmount(text)
  const outcomeIndex = matchOutcome(text, outcomes)
  if (BUY_WORDS.test(text) || outcomeIndex !== null || amount !== null) {
    return { type: 'buy', outcomeIndex, amount }
  }

  const query = stripFiller(text)
  return query ? { type: 'search', query } : { type: 'unknown' }
}

function stripFiller(text: string): string {
  return text
    .split(' ')
    .filter(word => !FILLER.has(word))
    .join(' ')
}
