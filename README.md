# PolyGlance

Polymarket on Even G2 glasses. One market on screen, the live odds as a big number, and a bet placed in two taps or one short phrase.

Built for **Heads Up: Even Realities Hackathon**, track 02 Crypto & DeFi (Polymarket).

## Demo

[Watch the demo video](https://cdn.jsdelivr.net/gh/ChaituVR/polyglance@42131cd/demo/polyglance-demo.mp4), 72 seconds. It was recorded in the Even Hub simulator with live Polymarket data. The file is `demo/polyglance-demo.mp4`.

<p>
  <img src="docs/market.png" width="32%" alt="Market card with live odds and a 24 hour sparkline">
  <img src="docs/ticket.png" width="32%" alt="Bet ticket quoted from the live order book">
  <img src="docs/voice.png" width="32%" alt="Bet ticket opened by a spoken order">
</p>

The video is rendered with [Remotion](https://www.remotion.dev) from simulator captures. The source is in `video/`. To render it again, run `cd video && npm install && npm run render`.

## What it does

| Moment | On the glasses |
| --- | --- |
| Glance | The question, live odds as a large number, a 24 hour sparkline, today's move, volume and end date. Swipe for the next market. |
| Bet | Tap a market, tap again to buy. The ticket shows the shares and average price you would get from the real order book. Once you hold a position it also has a Sell row, priced from the live bids. |
| Speak | Hold the temple and say "ten on no", "find bitcoin" or "positions". The order appears ready to confirm with one tap. |
| Track | Paper positions and their profit update against live prices, and you can sell them from the ticket. Add a wallet address on the phone to see its real Polymarket positions, read only. |

Bets are paper trades. PolyGlance never holds funds, never asks for a key and never signs anything. Prices, order books and wallet positions are real and live.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run voice      # downloads the 28 MB speech model into public/, once
npm run dev        # terminal 1
npm run simulate   # terminal 2, opens the G2 simulator
```

In the simulator: Up and Down switch markets, Click opens the bet ticket, hold Long Press to talk, Double Click exits.

No microphone? Type a command in the companion page shown next to the glasses, or send one from a terminal:

```bash
curl "http://localhost:5173/__say?text=ten%20on%20no"
```

`curl http://localhost:5173/__reset` puts the paper account back to $1,000. Both endpoints exist only on the dev server.

On real glasses, run `npx evenhub qr --url "http://<your-lan-ip>:5173"` and scan it in the Even Realities app.

```bash
npm test           # unit tests
npm run build      # typecheck and production build
npm run pack       # build polyglance.ehpk
```

## Controls

| Input | Market | Bet ticket |
| --- | --- | --- |
| Swipe | Next or previous market | Move through the orders |
| Tap | Open the bet ticket | Place the highlighted order |
| Double tap | Exit, with the system dialog | Back to the market |
| Hold | Talk | Talk |
| Glasses menu | Trending, Watchlist, Positions, Save | |

## Voice

Speech is recognised on the phone by [Moonshine tiny](https://huggingface.co/onnx-community/moonshine-tiny-ONNX) running in WebAssembly through transformers.js. Audio never leaves the device and there is no speech server or API key to set up. A small rule based parser turns the words into an order, a search or a screen change, so a short phrase is enough and nothing is sent to an LLM.

| Say | Result |
| --- | --- |
| "ten on yes", "bet twenty five on no", "fifty bucks on PVISION" | Bet ticket with that order first |
| "sell", "cash out" | Ticket for closing the position |
| "find bitcoin", "odds on the election" | Search results as a new deck |
| "positions", "trending", "watchlist" | Switch deck |
| "next", "previous", "save this" | Move or save |

## How it works

```
src/
  polymarket/   typed clients for the Gamma, CLOB and Data APIs, order book fill maths
  paper/        paper trading ledger, pure functions
  glasses/      display layer over the Even Hub SDK, input mapping, chart renderer
  screens/      page layouts for the 576 x 288 display
  voice/        microphone capture, on-device speech to text, intent parser
  companion/    phone page: account, watchlist, stake, wallet, typed commands
  app.ts        state and navigation
```

- **Data.** Markets and search come from `gamma-api.polymarket.com`, live midpoints, order books and price history from `clob.polymarket.com`, wallet positions from `data-api.polymarket.com`. All three are public and need no key, so the app calls them directly and there is no backend.
- **Fills.** A buy walks the live asks until the stake is spent, a sell walks the bids. The ticket quotes that fill and the order is filled again against a fresh book when you confirm.
- **Display.** The odds are drawn to a canvas and sent as an image container, because the glasses font has one size. Text updates use `textContainerUpgrade`, so swiping between markets does not flicker.
- **Storage.** The paper account, watchlist and settings are saved with the SDK local storage and survive a restart.

## Safety

- Paper trading and read-only data only. No custody, no private keys, no signing.
- The wallet address is used only to read public positions.
- No secrets in the repository or the bundle. There are none to keep.
- Not financial advice.

## What existed before Nov 23

Nothing in the app. It was started during the hackathon from the structure of the official `minimal` template. Third party code: `@evenrealities/even_hub_sdk`, `@huggingface/transformers` with the Moonshine tiny model, Vite, TypeScript and Vitest.

The demo video was also made during the hackathon, with Remotion. Its three sound effects and its music come from the generator scripts of my earlier Tab Doctor video. The spoken commands in it are macOS `say` clips, sent through the same on-device speech model the app uses.
