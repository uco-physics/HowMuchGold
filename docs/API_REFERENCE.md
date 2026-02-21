# GoldDigs — API Reference

Function-level reference for all public exports. Grouped by module.

---

## `config.js`

All exports are constants (no functions).

| Export | Type | Description |
|---|---|---|
| `TROY_OZ_TO_MG` | `number` | 31103.5 — troy oz → milligrams |
| `ASSETS` | `Object<string, AssetDef>` | All asset definitions |
| `TIMEFRAMES` | `Timeframe[]` | Available time frames |
| `CATEGORIES` | `Object<string, CategoryMeta>` | Category display metadata |
| `DEFAULT_SELECTED` | `string[]` | Asset IDs selected on first load |
| `DEFAULT_TIMEFRAME_IDX` | `number` | Index into TIMEFRAMES |
| `FX_SYMBOLS` | `Object<string, string>` | Currency → Yahoo symbol map |
| `API_CONFIG` | `Object` | Endpoint URLs, poll interval, timeout |
| `CHART_THEME` | `Object` | TradingView chart colors |

### `AssetDef` type

```typescript
{
  id:             string;   // Unique key
  name:           string;   // English display name
  source:         'yahoo' | 'coingecko' | 'internal';
  symbol:         string;   // Provider symbol
  priceUnit:      string;   // ISO currency
  color:          string;   // CSS hex color
  category:       string;   // Category key
  isBase?:        boolean;  // Gold only
  pricePerOz?:    boolean;  // Metals futures
  isForexInv?:    boolean;  // XXX=X pairs
  isForexDirect?: boolean;  // XXXUSD=X pairs
  isYield?:       boolean;  // Bond yield instruments
}
```

---

## `api.js`

### `fetchHistory(asset, timeframe) → Promise<OHLCCandle[]>`

Fetch OHLCV history for one asset. Returns candles sorted ascending by time.

- `asset` — `AssetDef` from config.js
- `timeframe` — `Timeframe` from config.js
- Throws on network error after all proxies fail

### `fetchQuotes(assetIds) → Promise<Map<string, number>>`

Fetch latest prices for multiple assets. Batches Yahoo and CoinGecko requests.

- `assetIds` — array of asset ID strings
- Returns: Map of `assetId → price in native priceUnit`
- Calls `refreshFXRates()` internally

### `refreshFXRates() → Promise<void>`

Refresh the FX rate cache (USD/XXX rates). No-op if cache is fresh (< 30 s old).

### `getFXRate(currency) → number`

Returns USD value of 1 unit of `currency` from the internal cache.

- `'USD'` always returns `1`
- Unknown currencies return `1` (fallback)

### `OHLCCandle` type

```typescript
{
  time:  number;  // Unix seconds
  open:  number;
  high:  number;
  low:   number;
  close: number;
}
```

---

## `normalize.js`

### `toUSD(price, def) → number`

Convert a raw price in native currency to USD.

Handles: direct USD, inverse forex (JPY=X), direct forex (EURUSD=X), and FX-rate lookup for other currencies.

### `usdToGoldMg(usdAmount, goldPriceUSDPerOz) → number`

Core formula: `usdAmount / (goldPriceUSDPerOz / TROY_OZ_TO_MG)`

### `toGoldMg(rawPrice, def, goldPriceUSDPerOz) → number`

Convenience: `toUSD(rawPrice, def) → usdToGoldMg()`

### `normalizeHistory(candles, def, goldCandles, perfMode?) → NormCandle[]`

Normalise a full history array to gold-mg. Aligns by timestamp with gold history.

- `perfMode = true` — rebase first close to 100 (percentage-change view)

### `calcTickerValues(goldUSDPerOz, usdJpyRate) → TickerValues`

Returns all four header ticker values:

```typescript
{
  goldMgToJpy:  number;  // 金1mg = X円
  jpyToGoldMg:  number;  // 1円 = Ymg金
  goldMgToUsd:  number;  // 金1mg = $Z
  usdToGoldMg:  number;  // $1 = Wmg金
}
```

### `liveGoldMg(assetId, quotes, goldPriceUSDPerOz) → number | null`

Calculate current gold-mg value of an asset from live quotes.

### `crossCalc(assetAId, assetBId, amountA, quotes, goldPriceUSDPerOz) → number | null`

Calculate how many units of B equal `amountA` units of A.

Formula: `(amountA × goldMg(A)) / goldMg(B)`

---

## `chart.js`

### `ChartManager` class

#### `constructor(container: HTMLElement)`

Creates and mounts a TradingView chart inside `container`.

#### `setSeries(assetId, candles: NormCandle[]) → void`

Add or replace the chart series for `assetId`. Handles deduplication and sorting.

#### `updateLastCandle(assetId, candle: NormCandle) → void`

Append or update the last candle for live data.

#### `removeSeries(assetId) → void`

Remove a single series.

#### `clearAll() → void`

Remove all series.

#### `setChartType(type: 'line' | 'candle') → void`

Fires `chart:typechange` event; app.js handles the full redraw.

#### `togglePerfMode() → boolean`

Toggle percentage mode. Returns new mode.

#### `resize(width, height) → void`

Manually resize (called by ResizeObserver automatically).

#### `destroy() → void`

Clean up all resources.

### `formatNumber(n: number) → string`

Adaptive number formatter: exponential for very small, locale-formatted for large.

---

## `calculator.js`

### `Calculator` class

#### `constructor(container: HTMLElement)`

Renders the calculator UI inside `container`.

#### `setAvailableAssets(assetIds: string[]) → void`

Rebuild dropdowns with a new set of assets.

#### `update(quotes: Map<string, number>, goldPriceUSDPerOz: number) → void`

Recalculate and display the result using current prices.

---

## `i18n.js`

### `initI18n() → Promise<string>`

Auto-detect language, load locale, apply to DOM. Returns detected language code.

### `setLanguage(lang: string) → Promise<void>`

Load locale JSON and re-translate all `[data-i18n]` DOM elements.

### `t(key: string, vars?: Record<string, string|number>) → string`

Translate a key. `vars` supports `{{name}}` interpolation.

### `getCurrentLang() → string`

Returns current language code.

### `getSupportedLangs() → Array<{code, label}>`

Returns all registered languages.

### `detectLanguage() → string`

Check `localStorage('gd-lang')`, then browser `navigator.language`, then default `'en'`.

---

## `ui.js`

### `buildAssetSelector(container, initialSelected?) → void`

Render category tabs + asset chips into `container`.

### `buildTimeframeSelector(container, initialIdx?) → void`

Render timeframe buttons.

### `buildLangSwitcher(container) → void`

Render language buttons.

### `updateTicker(vals: TickerValues) → void`

Update the four ticker values in the header DOM.

### `setLoading(visible: boolean) → void`

Show/hide the loading overlay.

### `toast(message, type?) → void`

Show a toast notification. `type` = `'info' | 'warn' | 'error'`.

### `getSelectedAssets() → string[]`

Returns current UI selection (may differ from `_state.selectedIds` briefly).

### `getActiveTimeframeIdx() → number`

Returns current UI timeframe index.

---

## DOM Events (fired on `document`)

| Event name | Detail | Fired by |
|---|---|---|
| `gd:assetToggle` | `{ assetId: string, selected: boolean }` | `ui.js` chip click |
| `gd:timeframeSet` | `{ index: number }` | `ui.js` timeframe click |
| `gd:langChange` | `{ lang: string }` | `ui.js` lang button click |
| `chart:typechange` | `{ type: 'line' \| 'candle' }` | `chart.js` setChartType |
| `chart:perfmode` | `{ perfMode: boolean }` | `chart.js` togglePerfMode |

All listened to in `app.js`.
