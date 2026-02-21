# GoldDigs ⬡

**All value, measured in gold.**

A real-time financial chart web application that expresses every asset's value in **gold milligrams** — the universal store of value — letting you instantly see whether currencies, stocks, crypto, or bonds are gaining or losing purchasing power relative to gold.

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-live-brightgreen)](https://your-github-username.github.io/golddigs/)

---

## Features

| Feature | Detail |
|---|---|
| **Gold-normalized chart** | Every asset expressed in mg Au |
| **50+ assets** | Metals, Forex, Crypto, Indices, Bonds, US & Intl Stocks, Commodities |
| **Multi-asset overlay** | Select multiple assets; lines drawn simultaneously |
| **Timeframes** | 1m · 5m · 15m · 30m · 1H · 4H · 1D · 1W · 1M |
| **Candlestick / Line** | Switch between chart types |
| **% Change mode** | Rebase all assets to 100 for fair comparison |
| **Header ticker** | Live: 金1mg=¥X · 1¥=Ymg · 金1mg=$Z · $1=Wmg |
| **Cross-asset calculator** | "1 Tesla = ? NVIDIA shares?" |
| **Multi-language** | English · 日本語 · 中文 · 한국어 |
| **Responsive** | Mobile-first, works on all screen sizes |
| **Fully static** | No server, no build step, runs on GitHub Pages |

---

## Asset Coverage

| Category | Assets |
|---|---|
| Precious Metals | Gold, Silver, Platinum, Palladium, Copper, Uranium (URA) |
| Currencies | USD, JPY, EUR, GBP, CNY, KRW, AUD, CHF, CAD, SGD |
| Crypto | BTC, ETH, BNB, SOL, XRP, ADA |
| Indices | S&P 500, NASDAQ, Dow Jones, Nikkei 225, Hang Seng, DAX |
| Bonds | US 2Y/10Y/30Y Yield, TLT ETF, Japan 10Y Bond |
| US Stocks | Tesla, Google, NVIDIA, BlackRock, Apple, Microsoft, Amazon, Meta, Coinbase |
| Intl Stocks | Toyota, Saudi Aramco, Samsung, Sony, Alibaba, HSBC |
| Commodities | WTI Oil, Brent Crude, Natural Gas, Wheat, Corn |

---

## Quick Start

```bash
# Clone
git clone https://github.com/your-username/golddigs.git
cd golddigs

# Serve locally (Python)
python -m http.server 8000

# Or with Node
npx serve .
```

Open `http://localhost:8000` in your browser.

**Note:** The app fetches live data from Yahoo Finance and CoinGecko. An internet connection is required. No API keys needed.

---

## Deployment (GitHub Pages)

1. Push the repository to GitHub
2. Go to **Settings → Pages**
3. Set source to **main branch / root**
4. Your site will be at `https://<username>.github.io/<repo>/`

No build step needed — the site is already static.

---

## Project Structure

```
golddigs/
├── index.html          Entry point
├── assets/
│   ├── css/main.css    All styles
│   └── js/
│       ├── config.js   ★ Add/edit assets here
│       ├── api.js      Data fetching
│       ├── normalize.js Gold-mg math
│       ├── chart.js    TradingView wrapper
│       ├── calculator.js Cross-rate calculator
│       ├── i18n.js     Multi-language
│       ├── ui.js       UI components
│       └── app.js      Main orchestrator
├── locales/            Translation JSON files
│   ├── en.json
│   ├── ja.json
│   ├── zh.json
│   └── ko.json
└── docs/
    ├── ARCHITECTURE.md  ← Read this for an overview
    ├── API_REFERENCE.md ← Per-function docs
    └── ADDING_ASSETS.md ← How to add a new asset
```

---

## Adding a New Asset

Edit **`assets/js/config.js`** only:

```javascript
// In the ASSETS object:
MY_STOCK: {
  id:        'MY_STOCK',
  name:      'My Company',
  source:    'yahoo',
  symbol:    'MYCO',
  priceUnit: 'USD',
  color:     '#ff5500',
  category:  'stocks_us',
},
```

See [`docs/ADDING_ASSETS.md`](docs/ADDING_ASSETS.md) for full instructions.

---

## Technical Stack

| Layer | Technology |
|---|---|
| Charts | [TradingView Lightweight Charts v4](https://tradingview.github.io/lightweight-charts/) |
| Stocks/Forex data | Yahoo Finance v8 API (unofficial) |
| Crypto data | [CoinGecko API v3](https://www.coingecko.com/en/api) |
| CORS proxy | [corsproxy.io](https://corsproxy.io) (fallback chain) |
| Fonts | Inter + JetBrains Mono (Google Fonts) |
| JavaScript | Vanilla ES Modules (no framework, no bundler) |

---

## Data Disclaimer

> Data is sourced from Yahoo Finance and CoinGecko. Prices may be delayed. This application is for **informational purposes only** and does not constitute financial advice.

---

## License

MIT — see [LICENSE](LICENSE).
