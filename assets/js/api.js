/**
 * @module api
 * @description Unified data-fetching layer for GoldDigs.
 *
 * Responsibilities
 * ────────────────
 * • Fetch OHLCV history from Yahoo Finance (via CORS proxy fallback chain).
 * • Fetch OHLCV history from CoinGecko for crypto assets.
 * • Fetch live spot prices (quotes) for the header ticker and calculator.
 * • Maintain an in-memory FX rate cache used by normalize.js.
 * • Abstract away source differences so the rest of the app sees a uniform
 *   { time, open, high, low, close } candle array.
 *
 * Adding a new data source
 * ────────────────────────
 * 1. Write a private fetch function following the pattern of _fetchYahoo / _fetchCG.
 * 2. Return an array of {time, open, high, low, close} objects.
 * 3. Register the source key in fetchHistory() and fetchQuote().
 */

'use strict';

import { API_CONFIG, FX_SYMBOLS, TROY_OZ_TO_MG, ASSETS } from './config.js';

// ─── Internal state ────────────────────────────────────────────────────────────

/** @type {Map<string, number>}  currency → USD exchange rate cache */
const _fxCache = new Map();
/** @type {number} Timestamp of last FX cache refresh */
let _fxCacheTime = 0;
const FX_TTL_MS = 30_000; // refresh FX every 30 s

// ─── Utilities ─────────────────────────────────────────────────────────────────

/**
 * Fetch with timeout + retry logic.
 * @param {string} url
 * @param {number} [timeoutMs]
 * @returns {Promise<Response>}
 */
async function _fetch(url, timeoutMs = API_CONFIG.timeoutMs) {
  const ctrl = new AbortController();
  const id    = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Try a URL directly, then through each CORS proxy in succession.
 * Returns the first successful JSON parse.
 * @param {string} url  Full URL to the target endpoint
 * @returns {Promise<any>}
 */
async function _fetchWithFallback(url) {
  let lastErr;
  for (const proxy of API_CONFIG.corsProxies) {
    const attempt = proxy
      ? `${proxy}${encodeURIComponent(url)}`
      : url;
    try {
      const res  = await _fetch(attempt);
      // Guard against HTML error pages returned by proxies
      const text = await res.text();
      if (text.trimStart().startsWith('<')) {
        throw new Error('Received HTML instead of JSON (proxy error page)');
      }
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
      // Try next proxy
    }
  }
  throw new Error(`All fetch attempts failed for ${url}: ${lastErr?.message}`);
}

// ─── Yahoo Finance helpers ─────────────────────────────────────────────────────

/**
 * @typedef {Object} OHLCCandle
 * @property {number} time  - Unix timestamp (seconds)
 * @property {number} open
 * @property {number} high
 * @property {number} low
 * @property {number} close
 */

/**
 * Fetch OHLCV history from Yahoo Finance v8 chart endpoint.
 * @param {string} symbol    Yahoo Finance symbol, e.g. 'TSLA', '^GSPC', 'JPY=X'
 * @param {string} interval  '1m','5m','15m','30m','60m','4h','1d','1wk','1mo'
 * @param {string} range     '1d','5d','1mo','3mo','6mo','1y','2y','5y','max'
 * @returns {Promise<OHLCCandle[]>}
 */
async function _fetchYahooHistory(symbol, interval, range) {
  const url = `${API_CONFIG.yahooBase}/${encodeURIComponent(symbol)}` +
    `?interval=${interval}&range=${range}&includePrePost=false`;

  const json = await _fetchWithFallback(url);

  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Yahoo: no data for ${symbol}`);

  const timestamps = result.timestamp ?? [];
  const ohlcv      = result.indicators?.quote?.[0] ?? {};

  const { open = [], high = [], low = [], close = [] } = ohlcv;

  /** @type {OHLCCandle[]} */
  const candles = [];
  for (let i = 0; i < timestamps.length; i++) {
    if (
      open[i]  == null || high[i] == null ||
      low[i]   == null || close[i] == null
    ) continue;
    candles.push({
      time:  timestamps[i],   // already in seconds
      open:  open[i],
      high:  high[i],
      low:   low[i],
      close: close[i],
    });
  }

  return candles;
}

/**
 * Fetch current spot price(s) from Yahoo Finance v7 quote endpoint.
 * If v7 fails or returns empty, falls back to fetching recent chart data (v8).
 * @param {string[]} symbols
 * @returns {Promise<Map<string, number>>}
 */
async function _fetchYahooQuotes(symbols) {
  if (symbols.length === 0) return new Map();

  const map = new Map();

  // ── Attempt 1: v7 batch quote (fast) ──────────────────────────────────────
  try {
    const url  = `${API_CONFIG.yahooQuote}?symbols=${symbols.map(encodeURIComponent).join(',')}`;
    const json = await _fetchWithFallback(url);
    const items = json?.quoteResponse?.result ?? [];

    for (const item of items) {
      const price = item.regularMarketPrice ?? item.bid ?? item.ask;
      if (price != null && price > 0) map.set(item.symbol, price);
    }

    if (map.size >= symbols.length * 0.5) return map; // Good-enough result
  } catch {
    // Fall through to v8 chart fallback
  }

  // ── Attempt 2: v8 chart endpoint (last close price, one-by-one) ───────────
  // More reliable since v7 sometimes requires cookies/crumb authentication.
  const missing = symbols.filter(s => !map.has(s));
  if (missing.length === 0) return map;

  await Promise.allSettled(missing.map(async sym => {
    try {
      const candles = await _fetchYahooHistory(sym, '1d', '5d');
      if (candles.length > 0) {
        map.set(sym, candles[candles.length - 1].close);
      }
    } catch {
      // Skip this symbol
    }
  }));

  return map;
}

// ─── CoinGecko helpers ─────────────────────────────────────────────────────────

/**
 * Fetch OHLCV history from CoinGecko.
 * CoinGecko /coins/{id}/ohlc returns [[timestamp_ms, o, h, l, c], ...]
 * @param {string} coinId  CoinGecko coin ID, e.g. 'bitcoin'
 * @param {string} days    '1','7','14','30','90','180','365','max'
 * @returns {Promise<OHLCCandle[]>}
 */
async function _fetchCGHistory(coinId, days) {
  const url  = `${API_CONFIG.cgBase}/coins/${coinId}/ohlc?vs_currency=usd&days=${days}`;
  const data = await _fetchWithFallback(url);

  if (!Array.isArray(data)) throw new Error(`CoinGecko: bad data for ${coinId}`);

  return data.map(([ts, o, h, l, c]) => ({
    time:  Math.floor(ts / 1000),  // ms → s
    open:  o,
    high:  h,
    low:   l,
    close: c,
  }));
}

/**
 * Fetch live prices for a list of CoinGecko coin IDs.
 * @param {string[]} ids
 * @returns {Promise<Map<string, number>>}  coinId → USD price
 */
async function _fetchCGQuotes(ids) {
  if (ids.length === 0) return new Map();

  const url  = `${API_CONFIG.cgBase}/simple/price?ids=${ids.join(',')}&vs_currencies=usd`;
  const data = await _fetchWithFallback(url);
  const map  = new Map();

  for (const [id, prices] of Object.entries(data)) {
    if (prices?.usd != null) map.set(id, prices.usd);
  }
  return map;
}

// ─── FX rate management ────────────────────────────────────────────────────────

/**
 * Returns the current USD value of 1 unit of `currency`.
 * Result is sourced from the internal cache; call refreshFXRates() first.
 * @param {string} currency  ISO currency code
 * @returns {number}  Price of 1 unit in USD (1.0 for 'USD')
 */
export function getFXRate(currency) {
  if (currency === 'USD') return 1;
  return _fxCache.get(currency) ?? 1;  // fallback: assume parity
}

/**
 * Refresh the FX cache if stale.
 * Called automatically before every data fetch cycle.
 * @returns {Promise<void>}
 */
export async function refreshFXRates() {
  const now = Date.now();
  if (now - _fxCacheTime < FX_TTL_MS) return;  // still fresh

  try {
    const symbols = Object.values(FX_SYMBOLS);
    const quotes  = await _fetchYahooQuotes(symbols);

    for (const [currency, yahooSym] of Object.entries(FX_SYMBOLS)) {
      const rate = quotes.get(yahooSym);
      if (rate == null) continue;

      // 'JPY=X' means "how many JPY per 1 USD" → 1 JPY = 1/rate USD
      // 'EURUSD=X' means "how many USD per 1 EUR" → already USD/EUR
      if (yahooSym.endsWith('USD=X')) {
        // Direct rate: 1 EUR = rate USD
        _fxCache.set(currency, rate);
      } else {
        // Inverse rate: 1 USD = rate XXX  →  1 XXX = 1/rate USD
        _fxCache.set(currency, 1 / rate);
      }
    }

    _fxCacheTime = now;
  } catch (err) {
    console.warn('[api] FX refresh failed, using stale cache:', err.message);
  }
}

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Fetch OHLCV history for a single asset definition.
 * Returns candles in ASCENDING time order (oldest first).
 * Prices are in the asset's native priceUnit currency (NOT gold-normalised).
 *
 * @param {import('./config.js').AssetDef} asset
 * @param {import('./config.js').Timeframe} timeframe
 * @returns {Promise<OHLCCandle[]>}
 */
export async function fetchHistory(asset, timeframe) {
  // Internal pseudo-asset: USD is always 1 USD, no history to fetch
  if (asset.source === 'internal') {
    return _syntheticUSDHistory(timeframe);
  }

  if (asset.source === 'coingecko') {
    return _fetchCGHistory(asset.symbol, timeframe.cgDays);
  }

  if (asset.source === 'yahoo') {
    return _fetchYahooHistory(asset.symbol, timeframe.interval, timeframe.range);
  }

  throw new Error(`Unknown asset source: ${asset.source}`);
}

/**
 * Fetch live spot prices for a set of asset IDs.
 * Returns a Map: assetId → price in native priceUnit.
 *
 * @param {string[]} assetIds
 * @returns {Promise<Map<string, number>>}
 */
export async function fetchQuotes(assetIds) {
  await refreshFXRates();

  const result    = new Map();
  const yahooSyms = [];
  const cgIds     = [];

  for (const id of assetIds) {
    const def = ASSETS[id];
    if (!def) continue;
    if (def.source === 'internal') {
      result.set(id, 1);   // 1 USD always
    } else if (def.source === 'yahoo') {
      yahooSyms.push({ id, symbol: def.symbol });
    } else if (def.source === 'coingecko') {
      cgIds.push({ id, symbol: def.symbol });
    }
  }

  // Yahoo batch
  if (yahooSyms.length > 0) {
    try {
      const quotes = await _fetchYahooQuotes(yahooSyms.map(x => x.symbol));
      for (const { id, symbol } of yahooSyms) {
        const price = quotes.get(symbol);
        if (price != null) result.set(id, price);
      }
    } catch (err) {
      console.warn('[api] Yahoo quotes failed:', err.message);
    }
  }

  // CoinGecko batch
  if (cgIds.length > 0) {
    try {
      const quotes = await _fetchCGQuotes(cgIds.map(x => x.symbol));
      for (const { id, symbol } of cgIds) {
        const price = quotes.get(symbol);
        if (price != null) result.set(id, price);
      }
    } catch (err) {
      console.warn('[api] CoinGecko quotes failed:', err.message);
    }
  }

  return result;
}

// ─── Synthetic USD history ─────────────────────────────────────────────────────

/**
 * USD is always 1 USD, so its "gold-mg" value changes only with gold price.
 * We can't fetch historical USD-in-gold-mg without gold history, so this
 * returns an empty array; normalize.js handles it as a special case when
 * computing the chart series.
 * @param {import('./config.js').Timeframe} _tf  (unused)
 * @returns {OHLCCandle[]}
 */
function _syntheticUSDHistory(_tf) {
  return [];
}
