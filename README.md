# Solana Narrative Rotation

**Which story is the money chasing this week?**

A dashboard that tracks rotation across Solana-ecosystem sectors — AI, DePIN,
RWA, memecoins, DeFi, gaming, payments, liquid staking — and turns it into an
insight a writer can share: sector market share and its 7-day change, a
rotation score (momentum + volume expansion + share gain), a TradingView-style
candlestick chart per sector (top token by market cap, 1D/7D/30D, crosshair +
OHLC tooltip, last price polling every 20s so the final candle moves live;
BTC/SOL/XRP included as a small majors benchmark for context),
top movers,
trending Solana DEX pools, and an auto-generated **weekly note** you can copy
straight into a thread.

Built for the **Long Tail hackathon (CoinGecko × Superteam)**, Analytics, Data
& Media track. Market & onchain data powered by the **CoinGecko API**.

![Overview](screenshots/01-overview.png)
![Solana pools and weekly note](screenshots/02-pools-note.png)

## Run it (30 seconds, no build step)

Sample-data mode — works offline, clearly labelled in the UI:

```bash
python3 server.py
# open http://localhost:8787
```

Live-data mode — with a CoinGecko Analyst key (hackathon complimentary access):

```bash
COINGECKO_API_KEY=CG-your-analyst-key python3 server.py
# open http://localhost:8787 — badge switches to "LIVE · COINGECKO API"
```

No dependencies beyond Python 3 for local dev; the frontend is vanilla
HTML/CSS/JS.

## Deploy (live demo)

Live demo: https://solana-narrative-rotation.yetimuliawati90.workers.dev/ (currently showing a labelled live snapshot captured from the CoinGecko Analyst API; set the Worker secret for continuously live data).

Cloudflare Workers, key as a server-side secret — it never reaches the browser:

```bash
npx wrangler deploy
npx wrangler secret put COINGECKO_API_KEY
```

`worker.js` serves the static dashboard and answers `/api/rotation`,
`/api/chart` and `/api/price` by calling CoinGecko with the secret
(cached 5 min / 5 min / 20 s). Without the secret the UI falls back to the
labelled live snapshot, including captured snapshot candles.

## How CoinGecko API is used

Base URL `https://pro-api.coingecko.com/api/v3`, auth header
`x-cg-pro-api-key` (Analyst plan: 500 calls/min, 500k calls/month — this app
uses ~10 calls per refresh (categories + 8 sector markets + pools), cached 5 min).

| Endpoint | Used for |
|---|---|
| `GET /coins/categories` | Sector market cap, 24h volume, 24h market-cap change for the 8 tracked Solana-ecosystem sectors |
| `GET /coins/markets?category=<id>&price_change_percentage=7d,30d` | Market-cap-weighted 7d/30d sector momentum and top movers per sector |
| `GET /onchain/networks/solana/trending_pools?include=base_token,dex` | Trending Solana DEX pools: price, 24h change, volume, liquidity (reserve), buy/sell counts |
| `GET /coins/{id}/ohlc?vs_currency=usd&days=1\|7\|30` | Candlesticks for the chart panel (top token per sector, switchable) |
| `GET /simple/price?ids=<id>&vs_currencies=usd` | Last-price polling every 20s (proxy-cached 20s) so the final candle moves live |

The rotation score is computed in the browser from those inputs:
45% 7-day momentum + 35% volume expansion + 20% market-share gain, each
min-max normalized across sectors to 0–100. The weekly note is generated from
the same numbers — no hand-written figures.

Without a key the dashboard falls back to **clearly-labelled sample data**
(`sample-data.js`, realistic magnitudes, invented values) so the UI can be
judged offline. The badge in the header always says which mode you are in.
API keys are never committed: see `.env.example` and `.gitignore`.

Attribution: "Data by CoinGecko API" in the header and footer, per the
CoinGecko attribution guide.

## How Solana is used

Solana is the subject and a data source, not a logo:

- The tracked sectors are the Solana ecosystem's narratives (Solana memecoins,
  DeFi, AI, DePIN, RWA, gaming, payments, liquid staking).
- The **Solana onchain movers** panel is live DEX data from CoinGecko's
  Onchain API for network `solana` — trending pools across Raydium, Orca,
  Meteora and other Solana DEXes, with liquidity and buy/sell pressure.
- The weekly note is written for Solana writers/creators: it answers "what
  rotated this week" in one copyable block.

## Project layout

```
index.html       dashboard shell
style.css        dark theme, responsive
app.js           data fetch (proxy → sample fallback), charts, score, weekly note
sample-data.js   labelled sample dataset
server.py        local dev server + /api/rotation proxy (env key)
worker.js        Cloudflare Worker: static assets + /api/rotation (secret key)
wrangler.toml    Worker config
.env.example     key placeholder (never commit a real key)
screenshots/     dashboard previews
```

## Status / roadmap to submission

- [x] Dashboard UI, rotation score, weekly-note generator, sample fallback
- [x] Server-side proxy design (local Python + Cloudflare Worker)
- [x] Hackathon Analyst key verified live; real-data snapshot (`live-snapshot.json`) embedded as labelled fallback
- [x] Real 7d/30d category momentum + movers in live snapshot and proxy (Payments = `payment-solutions` category)
- [x] Set Worker secret → continuously live data instead of labelled snapshot
- [x] TradingView-style candlestick chart (sector + top-token switcher, 1D/7D/30D, crosshair, 20s last-price polling)
- [x] Deploy live demo (Cloudflare Worker)
- [ ] Recapture screenshots from the live build
- [ ] Demo video ≤ 3 minutes
- [ ] Submit on Superteam Earn before the deadline

Not financial advice.
