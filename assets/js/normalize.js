/**
 * @module normalize
 * @description Gold-milligram normalisation mathematics.
 *
 * Core concept
 * ────────────
 * Every asset's value is expressed as "how many milligrams of gold is it worth?"
 *
 *   goldMg(asset, t) = assetPriceUSD(t) / goldPricePerMg(t)
 *
 * Where:
 *   goldPricePerMg(t) = goldPriceUSD_per_oz(t) / TROY_OZ_TO_MG
 *
 * For non-USD assets (e.g., Samsung priced in KRW):
 *   assetPriceUSD(t) = assetPriceKRW(t) * (USD per KRW at t)
 *
 * For per-ounce metals (Gold, Silver…):
 *   The raw Yahoo price is already in USD/oz, so no unit conversion needed
 *   beyond dividing by goldPricePerMg.
 *
 * For forex inverse pairs (JPY=X → rate = JPY per USD):
 *   1 JPY = (1/rate) USD
 *
 * For forex direct pairs (EURUSD=X → rate = USD per EUR):
 *   1 EUR = rate USD
 *
 * For USD itself:
 *   1 USD = goldPricePerMg⁻¹ gold-mg (varies only as gold price changes)
 *
 * Percentage-change mode ("perf mode")
 * ─────────────────────────────────────
 * When enabled, each series is rebased so that its first data point = 100.
 * This allows visually comparing growth rates across assets with very
 * different nominal gold-mg values (e.g., BTC vs JPY).
 */

'use strict';

import { TROY_OZ_TO_MG, ASSETS } from './config.js';
import { getFXRate } from './api.js';

// ─── Core conversion helpers ───────────────────────────────────────────────────

/**
 * Convert a raw exchange price to USD.
 * @param {number} price           Raw price as returned by the data source
 * @param {import('./config.js').AssetDef} def  Asset definition
 * @returns {number}  Price in USD
 */
export function toUSD(price, def) {
  if (def.source === 'internal') return price; // USD always 1

  if (def.isForexInv) {
    // Symbol like 'JPY=X': rate = JPY per 1 USD  →  1 JPY = 1/rate USD
    return price === 0 ? 0 : 1 / price;
  }

  if (def.isForexDirect) {
    // Symbol like 'EURUSD=X': rate is already USD per 1 unit
    return price;
  }

  const fxRate = getFXRate(def.priceUnit);  // USD per 1 unit of priceUnit
  return price * fxRate;
}

/**
 * Convert USD amount to gold milligrams given the current gold price per oz.
 * @param {number} usdAmount
 * @param {number} goldPriceUSDPerOz
 * @returns {number}
 */
export function usdToGoldMg(usdAmount, goldPriceUSDPerOz) {
  if (goldPriceUSDPerOz <= 0) return 0;
  const goldPerMg = goldPriceUSDPerOz / TROY_OZ_TO_MG;
  return usdAmount / goldPerMg;
}

/**
 * Convenience: raw asset price → gold-mg.
 * @param {number} rawPrice
 * @param {import('./config.js').AssetDef} def
 * @param {number} goldPriceUSDPerOz
 * @returns {number}
 */
export function toGoldMg(rawPrice, def, goldPriceUSDPerOz) {
  const usd = toUSD(rawPrice, def);
  return usdToGoldMg(usd, goldPriceUSDPerOz);
}

// ─── History normalisation ─────────────────────────────────────────────────────

/**
 * @typedef {Object} NormCandle
 * @property {number} time   Unix timestamp in seconds
 * @property {number} open   Value in gold-mg (or % if perfMode)
 * @property {number} high
 * @property {number} low
 * @property {number} close
 */

/**
 * Align two candle arrays by timestamp, returning only timestamps present
 * in both. Used to align asset history against gold history.
 * @param {import('./api.js').OHLCCandle[]} arrA
 * @param {import('./api.js').OHLCCandle[]} arrB
 * @returns {{ a: import('./api.js').OHLCCandle[], b: import('./api.js').OHLCCandle[] }}
 */
function _alignByTime(arrA, arrB) {
  const mapB = new Map(arrB.map(c => [c.time, c]));
  const out = { a: [], b: [] };

  for (const ca of arrA) {
    const cb = mapB.get(ca.time);
    if (cb) {
      out.a.push(ca);
      out.b.push(cb);
    }
  }
  return out;
}

/**
 * Normalise a raw OHLCV candle array to gold-milligram values.
 *
 * @param {import('./api.js').OHLCCandle[]} candles   Raw asset OHLCV (native currency)
 * @param {import('./config.js').AssetDef}  def        Asset definition
 * @param {import('./api.js').OHLCCandle[]} goldCandles Gold OHLCV (USD/oz)
 * @param {boolean} [perfMode=false]  If true, rebase first close to 100
 * @returns {NormCandle[]}
 */
export function normalizeHistory(candles, def, goldCandles, perfMode = false) {
  // For USD (internal), we use inverse of gold price
  if (def.source === 'internal') {
    return _normalizeUSD(goldCandles, perfMode);
  }

  // Align timestamps
  const { a: assetArr, b: goldArr } = _alignByTime(candles, goldCandles);

  const result = [];
  for (let i = 0; i < assetArr.length; i++) {
    const ac = assetArr[i];
    const gc = goldArr[i];
    const goldPriceOz = gc.close;  // use close price for gold reference

    const norm = (rawPrice) => toGoldMg(rawPrice, def, goldPriceOz);

    const o = norm(ac.open);
    const h = norm(ac.high);
    const l = norm(ac.low);
    const c = norm(ac.close);

    result.push({ time: ac.time, open: o, high: h, low: l, close: c });
  }

  if (perfMode && result.length > 0) {
    return _rebase100(result);
  }
  return result;
}

/**
 * Normalise USD history (= inverse gold price).
 * 1 USD = 1 / goldPricePerMg gold-mg
 * @param {import('./api.js').OHLCCandle[]} goldCandles
 * @param {boolean} perfMode
 * @returns {NormCandle[]}
 */
function _normalizeUSD(goldCandles, perfMode) {
  const result = goldCandles.map(gc => {
    const goldPerMg = gc.close / TROY_OZ_TO_MG;
    const val = goldPerMg > 0 ? 1 / goldPerMg : 0;
    // For OHLC: when gold is high, USD is low — invert gold OHLC
    const openVal  = (gc.open  > 0) ? 1 / (gc.open  / TROY_OZ_TO_MG) : 0;
    const highVal  = (gc.low   > 0) ? 1 / (gc.low   / TROY_OZ_TO_MG) : 0; // inverted
    const lowVal   = (gc.high  > 0) ? 1 / (gc.high  / TROY_OZ_TO_MG) : 0;
    const closeVal = val;
    return { time: gc.time, open: openVal, high: highVal, low: lowVal, close: closeVal };
  });

  if (perfMode && result.length > 0) return _rebase100(result);
  return result;
}

/**
 * Rebase a normalised candle array so the first close = 100.
 * @param {NormCandle[]} candles
 * @returns {NormCandle[]}
 */
function _rebase100(candles) {
  const base = candles[0].close;
  if (base === 0) return candles;
  return candles.map(c => ({
    time:  c.time,
    open:  (c.open  / base) * 100,
    high:  (c.high  / base) * 100,
    low:   (c.low   / base) * 100,
    close: (c.close / base) * 100,
  }));
}

// ─── Live quote normalisation ──────────────────────────────────────────────────

/**
 * Calculate the current gold-mg value of an asset given live quote prices.
 *
 * @param {string} assetId          Asset ID key from ASSETS
 * @param {Map<string, number>} quotes  Map of assetId → raw price
 * @param {number} goldPriceUSDPerOz    Current gold price (USD/oz)
 * @returns {number|null}
 */
export function liveGoldMg(assetId, quotes, goldPriceUSDPerOz) {
  const def   = ASSETS[assetId];
  if (!def) return null;

  if (def.source === 'internal') {
    // 1 USD in gold mg
    return usdToGoldMg(1, goldPriceUSDPerOz);
  }

  const raw = quotes.get(assetId);
  if (raw == null) return null;

  return toGoldMg(raw, def, goldPriceUSDPerOz);
}

// ─── Header ticker values ──────────────────────────────────────────────────────

/**
 * Compute all ticker values shown in the page header.
 * Returns null for any value that cannot be computed safely (zero divisor etc).
 * @param {number} goldUSDPerOz   Gold spot price in USD per troy oz
 * @param {number} usdJpyRate     USD/JPY rate (JPY per 1 USD)
 * @returns {{ goldMgToJpy: number|null, jpyToGoldMg: number|null, goldMgToUsd: number|null, usdToGoldMg: number|null, usdJpy: number|null }}
 */
export function calcTickerValues(goldUSDPerOz, usdJpyRate) {
  // numerator も 0 以下なら無効（APIが返してくる前の初期値 0 を弾く）
  const safe = (numerator, denominator) =>
    (numerator > 0 && denominator > 0 && isFinite(numerator / denominator))
      ? numerator / denominator
      : null;

  const goldUSDPerMg = safe(goldUSDPerOz, TROY_OZ_TO_MG);
  const goldJPYPerMg = goldUSDPerMg != null ? goldUSDPerMg * usdJpyRate : null;

  return {
    goldMgToJpy:  goldJPYPerMg,                          // 金1mg = X円
    jpyToGoldMg:  goldJPYPerMg ? safe(1, goldJPYPerMg) : null, // 1円 = Ymg金
    goldMgToUsd:  goldUSDPerMg,                          // 金1mg = $Z
    usdToGoldMg:  goldUSDPerMg ? safe(1, goldUSDPerMg) : null, // $1 = Wmg金
    usdJpy:       usdJpyRate > 0 ? usdJpyRate : null,   // USD/JPY rate
  };
}

// ─── Cross-asset calculator ────────────────────────────────────────────────────

/**
 * Calculate how many units of assetB equal `amountA` units of assetA,
 * given live quotes and current gold price.
 *
 * @param {string}  assetAId
 * @param {string}  assetBId
 * @param {number}  amountA
 * @param {Map<string, number>} quotes
 * @param {number}  goldPriceUSDPerOz
 * @returns {number|null}
 */
export function crossCalc(assetAId, assetBId, amountA, quotes, goldPriceUSDPerOz) {
  const mgA = liveGoldMg(assetAId, quotes, goldPriceUSDPerOz);
  const mgB = liveGoldMg(assetBId, quotes, goldPriceUSDPerOz);

  if (mgA == null || mgB == null || mgB === 0) return null;

  return (amountA * mgA) / mgB;
}
