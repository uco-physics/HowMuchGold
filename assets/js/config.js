/**
 * @module config
 * @description Central configuration hub for GoldDigs.
 *
 * HOW TO ADD A NEW ASSET
 * ──────────────────────
 * 1. Add an entry to the ASSETS object below.
 * 2. Choose `source: 'yahoo'` or `source: 'coingecko'`.
 * 3. Set `symbol` to the provider's symbol string.
 * 4. Set `priceUnit` to the currency the exchange quotes in ('USD','JPY','KRW','SAR'…).
 * 5. If the symbol is a forex pair of the form "XXX=X" (e.g., JPY=X, CNY=X),
 *    set `isForexInverse: true` — Yahoo returns USD→XXX rate, so the price of
 *    1 unit of XXX in USD is 1/rate.
 * 6. If the symbol is a cross-rate already in USD (EURUSD=X, GBPUSD=X),
 *    set `isForexDirect: true` and `priceUnit: 'USD'`.
 * 7. (Optional) add a display name to each locale file under locales/.
 *
 * The rest of the app (api.js, normalize.js, chart.js, ui.js) is driven by
 * this config — no other files need to be modified for a typical new asset.
 */

'use strict';

// ─── Physical constants ────────────────────────────────────────────────────────

/** Troy ounces → milligrams. Used to convert oz-based commodity prices. */
export const TROY_OZ_TO_MG = 31_103.5;

/** 1 Saudi Riyal in USD (pegged, but we still fetch live to be safe) */
export const SAR_PEG_USD = 1 / 3.75;

// ─── Asset catalog ─────────────────────────────────────────────────────────────

/**
 * @typedef {Object} AssetDef
 * @property {string}  id             - Unique key (matches object key)
 * @property {string}  name           - English display name
 * @property {string}  source         - 'yahoo' | 'coingecko'
 * @property {string}  symbol         - Provider symbol
 * @property {string}  priceUnit      - ISO currency of quoted price
 * @property {boolean} [isBase]       - True for Gold (the reference asset)
 * @property {boolean} [pricePerOz]   - True if price is per troy-ounce (metals futures)
 * @property {boolean} [isForexInv]   - True for XXX=X pairs (price = 1/rate USD)
 * @property {boolean} [isForexDirect]- True for XXXUSD=X pairs (price already USD)
 * @property {boolean} [isYield]      - True for yield-based instruments (bonds)
 * @property {string}  color          - Default chart line colour
 * @property {string}  category       - Category key (see CATEGORIES)
 */

/** @type {Object.<string, AssetDef>} */
export const ASSETS = {

  // ── Precious Metals ────────────────────────────────────────────────────────
  GOLD: {
    id: 'GOLD', name: 'Gold', symbol: 'GC=F',
    source: 'yahoo', priceUnit: 'USD', pricePerOz: true,
    color: '#f0a500', category: 'metals', isBase: true,
  },
  SILVER: {
    id: 'SILVER', name: 'Silver', symbol: 'SI=F',
    source: 'yahoo', priceUnit: 'USD', pricePerOz: true,
    color: '#c0c0c0', category: 'metals',
  },
  PLATINUM: {
    id: 'PLATINUM', name: 'Platinum', symbol: 'PL=F',
    source: 'yahoo', priceUnit: 'USD', pricePerOz: true,
    color: '#e5e4e2', category: 'metals',
  },
  PALLADIUM: {
    id: 'PALLADIUM', name: 'Palladium', symbol: 'PA=F',
    source: 'yahoo', priceUnit: 'USD', pricePerOz: true,
    color: '#ceb44d', category: 'metals',
  },
  COPPER: {
    id: 'COPPER', name: 'Copper', symbol: 'HG=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#b87333', category: 'metals',
  },
  URANIUM: {
    id: 'URANIUM', name: 'Uranium (URA ETF)', symbol: 'URA',
    source: 'yahoo', priceUnit: 'USD',
    color: '#7fff00', category: 'metals',
  },

  // ── Currencies ─────────────────────────────────────────────────────────────
  USD: {
    id: 'USD', name: 'US Dollar', symbol: '__USD__',
    source: 'internal', priceUnit: 'USD',
    color: '#82cfff', category: 'forex',
  },
  JPY: {
    id: 'JPY', name: 'Japanese Yen', symbol: 'JPY=X',
    source: 'yahoo', priceUnit: 'JPY', isForexInv: true,
    color: '#ff6b6b', category: 'forex',
  },
  EUR: {
    id: 'EUR', name: 'Euro', symbol: 'EURUSD=X',
    source: 'yahoo', priceUnit: 'USD', isForexDirect: true,
    color: '#4ecdc4', category: 'forex',
  },
  GBP: {
    id: 'GBP', name: 'British Pound', symbol: 'GBPUSD=X',
    source: 'yahoo', priceUnit: 'USD', isForexDirect: true,
    color: '#3742fa', category: 'forex',
  },
  CNY: {
    id: 'CNY', name: 'Chinese Yuan', symbol: 'CNY=X',
    source: 'yahoo', priceUnit: 'CNY', isForexInv: true,
    color: '#ff4757', category: 'forex',
  },
  KRW: {
    id: 'KRW', name: 'Korean Won', symbol: 'KRW=X',
    source: 'yahoo', priceUnit: 'KRW', isForexInv: true,
    color: '#2ed573', category: 'forex',
  },
  AUD: {
    id: 'AUD', name: 'Australian Dollar', symbol: 'AUDUSD=X',
    source: 'yahoo', priceUnit: 'USD', isForexDirect: true,
    color: '#ffa502', category: 'forex',
  },
  CHF: {
    id: 'CHF', name: 'Swiss Franc', symbol: 'CHFUSD=X',
    source: 'yahoo', priceUnit: 'USD', isForexDirect: true,
    color: '#eccc68', category: 'forex',
  },
  CAD: {
    id: 'CAD', name: 'Canadian Dollar', symbol: 'CADUSD=X',
    source: 'yahoo', priceUnit: 'USD', isForexDirect: true,
    color: '#ff6348', category: 'forex',
  },
  SGD: {
    id: 'SGD', name: 'Singapore Dollar', symbol: 'SGD=X',
    source: 'yahoo', priceUnit: 'SGD', isForexInv: true,
    color: '#70a1ff', category: 'forex',
  },

  // ── Crypto ─────────────────────────────────────────────────────────────────
  BTC: {
    id: 'BTC', name: 'Bitcoin', symbol: 'bitcoin',
    source: 'coingecko', priceUnit: 'USD',
    color: '#f7931a', category: 'crypto',
  },
  ETH: {
    id: 'ETH', name: 'Ethereum', symbol: 'ethereum',
    source: 'coingecko', priceUnit: 'USD',
    color: '#627eea', category: 'crypto',
  },
  BNB: {
    id: 'BNB', name: 'BNB', symbol: 'binancecoin',
    source: 'coingecko', priceUnit: 'USD',
    color: '#f3ba2f', category: 'crypto',
  },
  SOL: {
    id: 'SOL', name: 'Solana', symbol: 'solana',
    source: 'coingecko', priceUnit: 'USD',
    color: '#9945ff', category: 'crypto',
  },
  XRP: {
    id: 'XRP', name: 'XRP', symbol: 'ripple',
    source: 'coingecko', priceUnit: 'USD',
    color: '#346aa9', category: 'crypto',
  },
  ADA: {
    id: 'ADA', name: 'Cardano', symbol: 'cardano',
    source: 'coingecko', priceUnit: 'USD',
    color: '#0033ad', category: 'crypto',
  },

  // ── Indices ────────────────────────────────────────────────────────────────
  SP500: {
    id: 'SP500', name: 'S&P 500', symbol: '^GSPC',
    source: 'yahoo', priceUnit: 'USD',
    color: '#1e90ff', category: 'indices',
  },
  NASDAQ: {
    id: 'NASDAQ', name: 'NASDAQ Composite', symbol: '^IXIC',
    source: 'yahoo', priceUnit: 'USD',
    color: '#00ced1', category: 'indices',
  },
  DJI: {
    id: 'DJI', name: 'Dow Jones', symbol: '^DJI',
    source: 'yahoo', priceUnit: 'USD',
    color: '#32cd32', category: 'indices',
  },
  NIKKEI: {
    id: 'NIKKEI', name: 'Nikkei 225', symbol: '^N225',
    source: 'yahoo', priceUnit: 'JPY',
    color: '#ff69b4', category: 'indices',
  },
  HANGSENG: {
    id: 'HANGSENG', name: 'Hang Seng', symbol: '^HSI',
    source: 'yahoo', priceUnit: 'HKD',
    color: '#ff4444', category: 'indices',
  },
  DAX: {
    id: 'DAX', name: 'DAX (Germany)', symbol: '^GDAXI',
    source: 'yahoo', priceUnit: 'EUR',
    color: '#4040ff', category: 'indices',
  },

  // ── Bonds ──────────────────────────────────────────────────────────────────
  US10Y: {
    id: 'US10Y', name: 'US 10Y Treasury Yield', symbol: '^TNX',
    source: 'yahoo', priceUnit: 'USD', isYield: true,
    color: '#ff8c00', category: 'bonds',
  },
  US30Y: {
    id: 'US30Y', name: 'US 30Y Treasury Yield', symbol: '^TYX',
    source: 'yahoo', priceUnit: 'USD', isYield: true,
    color: '#ffd700', category: 'bonds',
  },
  US2Y: {
    id: 'US2Y', name: 'US 2Y Treasury Yield', symbol: '^IRX',
    source: 'yahoo', priceUnit: 'USD', isYield: true,
    color: '#daa520', category: 'bonds',
  },
  TLT: {
    id: 'TLT', name: 'US Bond ETF (TLT)', symbol: 'TLT',
    source: 'yahoo', priceUnit: 'USD',
    color: '#b8860b', category: 'bonds',
  },
  JP10Y: {
    id: 'JP10Y', name: 'Japan 10Y Bond (ETF)', symbol: '2621.T',
    source: 'yahoo', priceUnit: 'JPY',
    color: '#ff6347', category: 'bonds',
  },

  // ── US Stocks ──────────────────────────────────────────────────────────────
  TSLA: {
    id: 'TSLA', name: 'Tesla', symbol: 'TSLA',
    source: 'yahoo', priceUnit: 'USD',
    color: '#cc0000', category: 'stocks_us',
  },
  GOOGL: {
    id: 'GOOGL', name: 'Alphabet (Google)', symbol: 'GOOGL',
    source: 'yahoo', priceUnit: 'USD',
    color: '#4285f4', category: 'stocks_us',
  },
  NVDA: {
    id: 'NVDA', name: 'NVIDIA', symbol: 'NVDA',
    source: 'yahoo', priceUnit: 'USD',
    color: '#76b900', category: 'stocks_us',
  },
  BLK: {
    id: 'BLK', name: 'BlackRock', symbol: 'BLK',
    source: 'yahoo', priceUnit: 'USD',
    color: '#4169e1', category: 'stocks_us',
  },
  AAPL: {
    id: 'AAPL', name: 'Apple', symbol: 'AAPL',
    source: 'yahoo', priceUnit: 'USD',
    color: '#a2aaad', category: 'stocks_us',
  },
  MSFT: {
    id: 'MSFT', name: 'Microsoft', symbol: 'MSFT',
    source: 'yahoo', priceUnit: 'USD',
    color: '#00a4ef', category: 'stocks_us',
  },
  AMZN: {
    id: 'AMZN', name: 'Amazon', symbol: 'AMZN',
    source: 'yahoo', priceUnit: 'USD',
    color: '#ff9900', category: 'stocks_us',
  },
  META: {
    id: 'META', name: 'Meta Platforms', symbol: 'META',
    source: 'yahoo', priceUnit: 'USD',
    color: '#1877f2', category: 'stocks_us',
  },
  COIN: {
    id: 'COIN', name: 'Coinbase', symbol: 'COIN',
    source: 'yahoo', priceUnit: 'USD',
    color: '#0052ff', category: 'stocks_us',
  },

  // ── International Stocks ───────────────────────────────────────────────────
  TM: {
    id: 'TM', name: 'Toyota (NYSE ADR)', symbol: 'TM',
    source: 'yahoo', priceUnit: 'USD',
    color: '#eb0a1e', category: 'stocks_intl',
  },
  ARAMCO: {
    id: 'ARAMCO', name: 'Saudi Aramco', symbol: '2222.SR',
    source: 'yahoo', priceUnit: 'SAR',
    color: '#006c35', category: 'stocks_intl',
  },
  SAMSUNG: {
    id: 'SAMSUNG', name: 'Samsung Electronics', symbol: '005930.KS',
    source: 'yahoo', priceUnit: 'KRW',
    color: '#1428a0', category: 'stocks_intl',
  },
  SONY: {
    id: 'SONY', name: 'Sony (NYSE ADR)', symbol: 'SONY',
    source: 'yahoo', priceUnit: 'USD',
    color: '#003087', category: 'stocks_intl',
  },
  BABA: {
    id: 'BABA', name: 'Alibaba (NYSE ADR)', symbol: 'BABA',
    source: 'yahoo', priceUnit: 'USD',
    color: '#ff6a00', category: 'stocks_intl',
  },
  HSBC: {
    id: 'HSBC', name: 'HSBC', symbol: 'HSBC',
    source: 'yahoo', priceUnit: 'USD',
    color: '#db0011', category: 'stocks_intl',
  },

  // ── Energy & Commodities ───────────────────────────────────────────────────
  OIL: {
    id: 'OIL', name: 'Crude Oil (WTI)', symbol: 'CL=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#8b4513', category: 'commodities',
  },
  BRENT: {
    id: 'BRENT', name: 'Brent Crude', symbol: 'BZ=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#a0522d', category: 'commodities',
  },
  GAS: {
    id: 'GAS', name: 'Natural Gas', symbol: 'NG=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#20b2aa', category: 'commodities',
  },
  WHEAT: {
    id: 'WHEAT', name: 'Wheat', symbol: 'ZW=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#f5deb3', category: 'commodities',
  },
  CORN: {
    id: 'CORN', name: 'Corn', symbol: 'ZC=F',
    source: 'yahoo', priceUnit: 'USD',
    color: '#ffd700', category: 'commodities',
  },
};

// ─── Timeframes ────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} Timeframe
 * @property {string} label    - Display label
 * @property {string} interval - Yahoo Finance / CoinGecko interval string
 * @property {string} range    - Yahoo Finance range string
 * @property {string} cgDays  - CoinGecko `days` param ('1','7','30','365','max')
 */

/** @type {Timeframe[]} */
export const TIMEFRAMES = [
  { label: '1m',  interval: '1m',  range: '1d',  cgDays: '1'   },
  { label: '5m',  interval: '5m',  range: '5d',  cgDays: '1'   },
  { label: '15m', interval: '15m', range: '5d',  cgDays: '7'   },
  { label: '30m', interval: '30m', range: '1mo', cgDays: '14'  },
  { label: '1H',  interval: '60m', range: '1mo', cgDays: '14'  },
  { label: '4H',  interval: '4h',  range: '3mo', cgDays: '90'  },
  { label: '1D',  interval: '1d',  range: '6mo', cgDays: '180' },
  { label: '1W',  interval: '1wk', range: '2y',  cgDays: '365' },
  { label: '1Y',  interval: '1d',  range: '1y',  cgDays: '365' }, // 1-year daily view
  { label: '5Y',  interval: '1wk', range: '5y',  cgDays: 'max' },
  { label: 'ALL', interval: '1mo', range: 'max', cgDays: 'max' },
];

// ─── Categories ────────────────────────────────────────────────────────────────

/** @type {Object.<string, {labelKey: string, icon: string}>} */
export const CATEGORIES = {
  metals:       { labelKey: 'cat_metals',       icon: '⚙' },
  forex:        { labelKey: 'cat_forex',         icon: '💱' },
  crypto:       { labelKey: 'cat_crypto',        icon: '₿' },
  indices:      { labelKey: 'cat_indices',       icon: '📈' },
  bonds:        { labelKey: 'cat_bonds',         icon: '🏛' },
  stocks_us:    { labelKey: 'cat_stocks_us',     icon: '🗽' },
  stocks_intl:  { labelKey: 'cat_stocks_intl',   icon: '🌏' },
  commodities:  { labelKey: 'cat_commodities',   icon: '🌾' },
};

// ─── Defaults ──────────────────────────────────────────────────────────────────

/** Asset IDs selected on first load */
export const DEFAULT_SELECTED = ['SILVER', 'BTC', 'SP500', 'JPY'];

/** Index into TIMEFRAMES array (1D) */
export const DEFAULT_TIMEFRAME_IDX = 6;

// ─── FX dependencies ───────────────────────────────────────────────────────────

/**
 * Maps priceUnit → Yahoo Finance symbol used to fetch USD cross-rate.
 * Key = currency ISO code, Value = Yahoo symbol that gives us (units per 1 USD).
 * Assets priced in USD don't need a mapping.
 * 'SAR' uses a near-fixed peg; we still fetch live for accuracy.
 */
export const FX_SYMBOLS = {
  // Inverse pairs: Yahoo returns (units per 1 USD)  →  stored as 1/rate USD per unit
  JPY: 'JPY=X',
  KRW: 'KRW=X',
  CNY: 'CNY=X',
  SAR: 'SAR=X',
  HKD: 'HKD=X',
  SGD: 'SGD=X',
  THB: 'THB=X',
  // Direct pairs: Yahoo returns (USD per 1 unit)  →  stored as-is
  EUR: 'EURUSD=X',
  GBP: 'GBPUSD=X',
  AUD: 'AUDUSD=X',
  CHF: 'CHFUSD=X',
  CAD: 'CADUSD=X',
};

// ─── API / polling ─────────────────────────────────────────────────────────────

export const API_CONFIG = {
  /**
   * Yahoo Finance v8 chart endpoint (more CORS-reliable than v7).
   * NOTE: Unofficial endpoint. For production use a licensed provider.
   */
  yahooBase:   'https://query1.finance.yahoo.com/v8/finance/chart',
  yahooQuote:  'https://query1.finance.yahoo.com/v7/finance/quote',

  /**
   * CORS proxy fallback chain (tried in order).
   * Add/reorder these if the top ones stop working.
   */
  corsProxies: [
    '',                                            // 1. Direct (works if server sends CORS headers)
    'https://corsproxy.io/?url=',                  // 2. corsproxy.io
    'https://api.allorigins.win/raw?url=',         // 3. allorigins.win
    'https://thingproxy.freeboard.io/fetch/',      // 4. thingproxy
  ],

  /** CoinGecko public API (no key required, 30 req/min on free tier) */
  cgBase:      'https://api.coingecko.com/api/v3',

  /** Live-refresh interval (ms). Keep ≥ 30 000 to respect rate limits. */
  pollMs:      60_000,

  /** Request timeout per attempt (ms) */
  timeoutMs:   12_000,
};

// ─── Chart visual theme ────────────────────────────────────────────────────────

export const CHART_THEME = {
  background:     '#0a0e1a',
  grid:           '#151b2e',
  text:           '#7b82a0',
  border:         '#1e2540',
  crosshair:      '#4a5280',
  upColor:        '#26a69a',
  downColor:      '#ef5350',
  wickUpColor:    '#26a69a',
  wickDownColor:  '#ef5350',
};
