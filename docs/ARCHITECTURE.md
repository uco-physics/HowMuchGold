# GoldDigs — Architecture Document

> Next developer: read this first. It covers every key design decision and how the pieces fit together.

---

## Table of Contents

1. [Overview](#overview)
2. [Directory Structure](#directory-structure)
3. [Data Flow](#data-flow)
4. [Module Descriptions](#module-descriptions)
5. [Design Decisions](#design-decisions)
6. [State Management](#state-management)
7. [Gold-Normalization Math](#gold-normalization-math)
8. [API Layer](#api-layer)
9. [Chart Layer](#chart-layer)
10. [i18n System](#i18n-system)
11. [Performance Considerations](#performance-considerations)

---

## Overview

GoldDigs is a **fully static** (no server, no backend, no build step) GitHub Pages web application that displays financial assets expressed in **gold milligrams** (mg Au).

**Core concept:**
Every asset's price is divided by the current gold price per milligram to yield a "gold-mg value." This lets a user ask: *"Is this asset gaining or losing purchasing power relative to gold?"*

**Tech stack:**
| Concern | Technology |
|---|---|
| Charts | TradingView Lightweight Charts v4 (CDN) |
| Data (stocks/forex/futures) | Yahoo Finance v8 API (unofficial, via CORS proxy) |
| Data (crypto) | CoinGecko v3 API (official free tier) |
| i18n | Custom lightweight JSON-based system |
| Styling | Pure CSS with Custom Properties |
| JS | Vanilla ES Modules (no bundler) |

---

## Directory Structure

```
golddigs/
│
├── index.html                  Main entry point — HTML scaffold only
│
├── assets/
│   ├── css/
│   │   └── main.css            All styles (design tokens, layout, components)
│   └── js/
│       ├── config.js           ★ ALL asset/timeframe/API configuration
│       ├── api.js              Data fetching layer (Yahoo + CoinGecko)
│       ├── normalize.js        Gold-mg conversion math
│       ├── chart.js            TradingView chart wrapper (ChartManager class)
│       ├── calculator.js       Cross-asset calculator (Calculator class)
│       ├── i18n.js             Internationalization (locale loader + t() fn)
│       ├── ui.js               UI builders + DOM event emitters
│       └── app.js              ★ Main orchestrator — boots everything
│
├── locales/
│   ├── en.json                 English strings
│   ├── ja.json                 Japanese strings
│   ├── zh.json                 Simplified Chinese strings
│   └── ko.json                 Korean strings
│
└── docs/
    ├── ARCHITECTURE.md         (this file)
    ├── API_REFERENCE.md        Per-module function reference
    └── ADDING_ASSETS.md        Step-by-step guide to add a new asset
```

---

## Data Flow

```
Boot
 └─ initI18n()              detect lang, fetch locales/xx.json
 └─ buildUI()               render asset selector, timeframe bar, lang switcher
 └─ ChartManager()          create TradingView chart
 └─ Calculator()            build calculator panel
 └─ loadAllData()
     ├─ refreshFXRates()    fetch USDJPY, USDKRW, etc. from Yahoo
     ├─ fetchHistory(GOLD)  → api.js → Yahoo → OHLCCandle[]
     └─ for each selected asset:
         ├─ fetchHistory(asset) → api.js → Yahoo/CoinGecko → OHLCCandle[]
         ├─ normalizeHistory()  → normalize.js → NormCandle[] (in mg Au)
         └─ chart.setSeries()   → chart.js → TradingView series

Live polling (every 60 s)
 └─ fetchQuotes(all selected) → Map<assetId, price>
 └─ calcTickerValues()        → update header ticker
 └─ calculator.update()       → recalculate cross-rate

User interactions
 ├─ assetToggle   → load/remove series in chart
 ├─ timeframeSet  → full data reload
 ├─ chartType     → redraw same data as candle/line
 └─ perfMode      → re-normalise with rebase-100
```

---

## Module Descriptions

### `config.js`
The **single source of truth** for:
- `ASSETS` — all ~50 asset definitions
- `TIMEFRAMES` — available time frames (1m → 1M)
- `CATEGORIES` — grouping metadata for UI tabs
- `FX_SYMBOLS` — map from currency code → Yahoo symbol for FX conversion
- `API_CONFIG` — endpoint URLs, polling interval, timeout
- `CHART_THEME` — colour scheme passed to TradingView

**To add a new asset: only edit this file.** See `ADDING_ASSETS.md`.

### `api.js`
Fetches raw OHLCV data. Returns arrays of `{ time, open, high, low, close }` (time in Unix seconds).

- Yahoo Finance: `_fetchYahooHistory()` + `_fetchYahooQuotes()`
- CoinGecko: `_fetchCGHistory()` + `_fetchCGQuotes()`
- CORS proxy fallback chain: direct → corsproxy.io → allorigins.win
- FX cache: `_fxCache` refreshed every 30 s

### `normalize.js`
Pure math, no network calls. Converts raw OHLCV to gold-mg values.

Key functions:
- `toUSD(price, def)` — convert native-currency price to USD
- `usdToGoldMg(usdAmount, goldPriceUSDPerOz)` — core formula
- `normalizeHistory(candles, def, goldCandles, perfMode)` — full history
- `calcTickerValues(goldUSDPerOz, usdJpyRate)` — header ticker
- `crossCalc(...)` — calculator conversion

### `chart.js`
Wraps TradingView Lightweight Charts. Exposes `ChartManager` class.

- Manages multiple series (line or candlestick)
- Handles ResizeObserver for responsive sizing
- Renders legend overlay with live values on crosshair hover
- Fires `chart:typechange` and `chart:perfmode` DOM events when toggled

### `calculator.js`
Stateless calculation; rebuilds DOM when available assets change.

- `setAvailableAssets(ids)` — update dropdowns
- `update(quotes, goldPrice)` — recalculate and display result

### `i18n.js`
- `initI18n()` — auto-detect language from localStorage or browser
- `setLanguage(lang)` — fetch JSON, walk DOM for `[data-i18n]` attributes
- `t(key, vars)` — translate with `{{placeholder}}` interpolation

### `ui.js`
Builds DOM components and fires DOM events. Does **not** own state.

Events it fires (on `document`):
| Event | Payload |
|---|---|
| `gd:assetToggle` | `{ assetId, selected }` |
| `gd:timeframeSet` | `{ index }` |
| `gd:langChange` | `{ lang }` |

### `app.js`
Owns the global application state object `_state`. Listens to UI events and coordinates all modules. Entry point: `boot()` called on `DOMContentLoaded`.

---

## Design Decisions

### Why no build step?
GitHub Pages serves static files. A bundler would add complexity. ES Modules are natively supported in all modern browsers and work fine on GitHub Pages (HTTPS).

### Why Yahoo Finance (unofficial API)?
It's free, requires no API key, and supports stocks, forex, futures, and indices in one place. The CORS proxy fallback chain adds resilience. For production, replace with a licensed provider.

### Why corsproxy.io?
Yahoo Finance blocks direct browser CORS requests. corsproxy.io is a well-maintained public proxy. The fallback chain (direct → corsproxy.io → allorigins.win) ensures maximum uptime.

### Why TradingView Lightweight Charts?
- Purpose-built for financial data
- Handles thousands of OHLCV points efficiently (WebGL-accelerated)
- Tiny bundle size (100 KB standalone)
- Free and MIT-licensed

### Why gold milligrams (not ounces)?
1 troy oz ≈ 31,103 mg. At ~$3000/oz, 1 mg ≈ $0.096. This gives human-readable values for most assets:
- BTC ≈ 300,000 mg Au
- 1 USD ≈ 10.4 mg Au
- 1 JPY ≈ 0.069 mg Au

Using ounces would give sub-1 values for most assets which is harder to read.

---

## State Management

All mutable state lives in `_state` in `app.js`:

```javascript
{
  selectedIds:   string[],          // currently-charted asset IDs
  timeframeIdx:  number,            // index into TIMEFRAMES
  perfMode:      boolean,           // rebased-100 mode
  chartType:     'line'|'candle',   // chart render type
  goldHistory:   OHLCCandle[],      // raw gold history (shared normalizer)
  assetHistory:  Map<id, OHLCCandle[]>,
  quotes:        Map<id, number>,   // latest live prices
  goldPriceUSD:  number,
  usdJpyRate:    number,
  pollTimer:     number|null,
}
```

No external state library is used. The state object is the single source of truth. All modules receive data as function arguments — they don't import `_state` directly (except `app.js`).

---

## Gold-Normalization Math

```
goldPricePerMg = goldPriceUSD_per_oz / 31103.5

assetInGoldMg  = assetPriceInUSD / goldPricePerMg

# For assets in non-USD currencies:
assetPriceUSD  = assetPriceNative * (USD per unit of native currency)

# For inverse forex (e.g., JPY=X → rate = JPY per 1 USD):
assetPriceUSD  = 1 / rate

# For direct forex (e.g., EURUSD=X → rate = USD per 1 EUR):
assetPriceUSD  = rate

# For USD itself:
assetPriceUSD  = 1   (constant)
→ goldMg value = 1 / goldPricePerMg  (reflects gold price change only)
```

---

## API Layer

### Yahoo Finance v8 Chart Endpoint

```
GET https://query1.finance.yahoo.com/v8/finance/chart/{symbol}
    ?interval={interval}
    &range={range}
    &includePrePost=false
```

Response path: `chart.result[0].timestamp[]` + `chart.result[0].indicators.quote[0].{open,high,low,close}[]`

Supported intervals: `1m, 2m, 5m, 15m, 30m, 60m, 90m, 1d, 5d, 1wk, 1mo, 3mo`

Note: Intraday intervals (1m, 5m) are only available for recent periods. Yahoo does not guarantee historical availability.

### CoinGecko OHLC Endpoint

```
GET https://api.coingecko.com/api/v3/coins/{id}/ohlc
    ?vs_currency=usd
    &days={days}
```

Response: `[[timestamp_ms, open, high, low, close], ...]`

Free tier: 30 requests/minute. With ~5 crypto assets and 60 s polling, we stay well within limits.

---

## i18n System

Keys are defined in `locales/en.json`. Each language file must have the same keys. Missing keys fall back to English → raw key string.

The `data-i18n` attribute system automatically re-translates DOM elements when the language changes.

```html
<span data-i18n="ticker_mg_jpy">Gold 1mg =</span>
```

Dynamic text (charts, calculator results) calls `t()` directly in JavaScript.

---

## Performance Considerations

1. **Batch Yahoo quotes** — the `/v7/finance/quote?symbols=A,B,C` endpoint fetches multiple symbols in one request.
2. **FX cache TTL** — FX rates are cached for 30 s to avoid redundant requests.
3. **Deduplication** — candle arrays are deduped by timestamp before passing to TradingView.
4. **No full reload on asset toggle** — when a new asset is added, only that asset's history is fetched (gold history is reused).
5. **ResizeObserver** — chart resizes are handled via `ResizeObserver`, avoiding `window.resize` event storms.
