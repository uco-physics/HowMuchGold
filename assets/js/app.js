/**
 * @module app
 * @description Main application orchestrator for GoldDigs.
 *
 * Boot sequence
 * ─────────────
 * 1. initI18n()            → detect / load language
 * 2. buildUI()             → render asset-selector, timeframe bar, lang switcher
 * 3. ChartManager.init()   → create TradingView chart
 * 4. Calculator.init()     → build calculator panel
 * 5. loadAllData()         → fetch gold + selected-asset histories; normalise; render
 * 6. startPolling()        → refresh live quotes every API_CONFIG.pollMs ms
 *
 * State
 * ─────
 * The single source of truth lives in this module:
 *   _state.selectedIds    — which assets are charted
 *   _state.timeframeIdx   — active timeframe
 *   _state.perfMode       — perf-chart vs. gold-mg mode
 *   _state.chartType      — 'line' | 'candle'
 *   _state.goldHistory    — raw gold OHLCV (used as normalisation denominator)
 *   _state.quotes         — latest live quotes (Map<id, price>)
 *   _state.goldPriceUSD   — latest gold spot (USD/oz)
 *   _state.usdJpyRate     — latest USD/JPY rate
 *
 * Event wiring
 * ────────────
 * ui.js fires DOM CustomEvents; app.js listens and mutates state → redraws.
 */

'use strict';

import { ASSETS, TIMEFRAMES, DEFAULT_SELECTED, DEFAULT_TIMEFRAME_IDX, API_CONFIG } from './config.js';
import { fetchHistory, fetchQuotes, refreshFXRates, getFXRate } from './api.js';
import { normalizeHistory, liveGoldMg, calcTickerValues } from './normalize.js';
import { ChartManager } from './chart.js';
import { Calculator } from './calculator.js';
import {
  buildAssetSelector, buildTimeframeSelector, buildLangSwitcher,
  updateTicker, setLoading, toast,
  getSelectedAssets, getActiveTimeframeIdx, refreshSelectedBar,
} from './ui.js';
import { initI18n, t } from './i18n.js';

// ─── Application state ─────────────────────────────────────────────────────────

const _state = {
  /** @type {string[]} */
  selectedIds:   [...DEFAULT_SELECTED],

  /** @type {number} */
  timeframeIdx:  DEFAULT_TIMEFRAME_IDX,

  /** @type {boolean} */
  perfMode:      false,

  /** @type {'line'|'candle'} */
  chartType:     'line',

  /** @type {import('./api.js').OHLCCandle[]} */
  goldHistory:   [],

  /** @type {Map<string, import('./api.js').OHLCCandle[]>} */
  assetHistory:  new Map(),

  /** @type {Map<string, number>}  assetId → live price in native currency */
  quotes:        new Map(),

  /** @type {number} */
  goldPriceUSD:  0,

  /** @type {number} */
  usdJpyRate:    150,

  /** @type {number|null} */
  pollTimer:     null,

  /** @type {boolean} */
  loading:       false,
};

// ─── Module-level references ───────────────────────────────────────────────────

/** @type {ChartManager|null} */
let _chart = null;

/** @type {Calculator|null} */
let _calc  = null;

// ─── Boot ──────────────────────────────────────────────────────────────────────

/**
 * Application entry point. Called once when the DOM is ready.
 */
export async function boot() {
  // 1. Language
  await initI18n();

  // 2. UI scaffolding
  buildUI();

  // 3. Chart
  const chartEl = document.getElementById('chart-container');
  if (!chartEl) { console.error('[app] #chart-container not found'); return; }
  _chart = new ChartManager(chartEl);

  // 4. Calculator
  const calcEl = document.getElementById('calculator-container');
  if (calcEl) {
    _calc = new Calculator(calcEl);
    _calc.setAvailableAssets(['GOLD', ..._state.selectedIds]);
  }

  // 5. Wire chart-internal events
  chartEl.addEventListener('chart:typechange', e => {
    _state.chartType = e.detail.type;
    _refreshChartSeries();
  });
  chartEl.addEventListener('chart:perfmode', e => {
    _state.perfMode = e.detail.perfMode;
    _refreshChartSeries();
    _updatePerfBtn(e.detail.perfMode);
  });

  // 6. Wire toolbar buttons
  _wireToolbar();

  // 7. Initial data load
  await _loadAllData();

  // 8. Start live polling
  _startPolling();
}

// ─── UI builder ────────────────────────────────────────────────────────────────

function buildUI() {
  const selectorEl   = document.getElementById('asset-selector');
  const timeframeEl  = document.getElementById('timeframe-bar');
  const langEl       = document.getElementById('lang-switcher');

  if (selectorEl)  buildAssetSelector(selectorEl,  new Set(_state.selectedIds));
  if (timeframeEl) buildTimeframeSelector(timeframeEl, _state.timeframeIdx);
  if (langEl)      buildLangSwitcher(langEl);

  // Wire UI events
  document.addEventListener('gd:assetToggle', async e => {
    const { assetId, selected } = e.detail;
    if (selected) {
      if (!_state.selectedIds.includes(assetId)) _state.selectedIds.push(assetId);
    } else {
      _state.selectedIds = _state.selectedIds.filter(id => id !== assetId);
      _chart?.removeSeries(assetId);
      _state.assetHistory.delete(assetId);
    }
    refreshSelectedBar();  // keep selected-bar in sync with state
    _updateCalcAssets();

    if (selected) {
      await _loadAsset(assetId);
    }
  });

  document.addEventListener('gd:timeframeSet', async e => {
    _state.timeframeIdx = e.detail.index;
    await _loadAllData();
  });

  document.addEventListener('gd:langChange', () => {
    // Re-render dynamic text (chart legend etc. handled by their own modules)
    _calc?.setAvailableAssets(['GOLD', ..._state.selectedIds]);
  });
}

// ─── Toolbar wiring ────────────────────────────────────────────────────────────

function _wireToolbar() {
  const btnLine   = document.getElementById('btn-chart-line');
  const btnCandle = document.getElementById('btn-chart-candle');
  const btnPerf   = document.getElementById('btn-perf-mode');

  // ── Chart type toggle
  // IMPORTANT: call _chart.setChartType() — this updates the ChartManager's
  // internal _chartType property (used in setSeries to decide candle vs line).
  // The 'chart:typechange' event it fires will update _state and call _refreshChartSeries.
  btnLine?.addEventListener('click', () => {
    if (_state.chartType === 'line') return;
    btnLine?.classList.add('active');
    btnCandle?.classList.remove('active');
    _chart?.setChartType('line');   // ← updates _chart._chartType + fires event
  });

  btnCandle?.addEventListener('click', () => {
    if (_state.chartType === 'candle') return;
    btnCandle?.classList.add('active');
    btnLine?.classList.remove('active');
    _chart?.setChartType('candle'); // ← updates _chart._chartType + fires event
  });

  // ── Perf mode toggle (rebased-100 / gold-mg absolute)
  btnPerf?.addEventListener('click', () => {
    _state.perfMode = !_state.perfMode;
    _updatePerfBtn(_state.perfMode);
    _refreshChartSeries();
  });
}

function _updatePerfBtn(active) {
  document.getElementById('btn-perf-mode')?.classList.toggle('active', active);
}

// ─── Data loading ──────────────────────────────────────────────────────────────

/**
 * Full reload: fetch gold history + all selected assets.
 */
async function _loadAllData() {
  if (_state.loading) return;
  _state.loading = true;
  setLoading(true);
  _chart?.clearAll();
  _state.assetHistory.clear();

  try {
    await refreshFXRates();

    const tf = TIMEFRAMES[_state.timeframeIdx];

    // Always load gold first (normalisation denominator)
    _state.goldHistory = await fetchHistory(ASSETS.GOLD, tf);

    // Load all selected assets in parallel
    await Promise.all(_state.selectedIds.map(id => _loadAsset(id)));

    // Refresh live quotes & ticker
    await _refreshQuotes();

  } catch (err) {
    console.error('[app] Data load error:', err);
    toast(t('error_data_load'), 'error');
  } finally {
    _state.loading = false;
    setLoading(false);
  }
}

/**
 * Load and render a single asset's history.
 * @param {string} assetId
 */
async function _loadAsset(assetId) {
  try {
    const def = ASSETS[assetId];
    if (!def) return;

    const tf = TIMEFRAMES[_state.timeframeIdx];

    let raw;
    if (def.isBase) {
      raw = _state.goldHistory;
    } else {
      raw = await fetchHistory(def, tf);
      _state.assetHistory.set(assetId, raw);
    }

    const normalised = normalizeHistory(
      raw, def, _state.goldHistory, _state.perfMode,
    );

    _chart?.setSeries(assetId, normalised);

  } catch (err) {
    console.warn(`[app] Failed to load asset ${assetId}:`, err.message);
    toast(`${t('error_asset_load')}: ${assetId}`, 'warn');
  }
}

/**
 * Re-normalise and redraw all existing series without re-fetching.
 */
function _refreshChartSeries() {
  _chart?.clearAll();

  for (const assetId of _state.selectedIds) {
    const def = ASSETS[assetId];
    if (!def) continue;

    const raw        = def.isBase ? _state.goldHistory : (_state.assetHistory.get(assetId) ?? []);
    const normalised = normalizeHistory(raw, def, _state.goldHistory, _state.perfMode);
    _chart?.setSeries(assetId, normalised);
  }
}

// ─── Live polling ──────────────────────────────────────────────────────────────

async function _refreshQuotes() {
  try {
    const allIds = ['GOLD', 'JPY', ..._state.selectedIds];
    const quotes = await fetchQuotes([...new Set(allIds)]);

    _state.quotes      = quotes;
    _state.goldPriceUSD = quotes.get('GOLD') ?? _state.goldPriceUSD;

    // JPY=X gives rate = JPY per USD
    // getFXRate('JPY') returns USD per JPY (1/rate) — we need JPY per USD
    _state.usdJpyRate   = 1 / (getFXRate('JPY') || (1 / 150));

    // Update header ticker
    const tickerVals = calcTickerValues(_state.goldPriceUSD, _state.usdJpyRate);
    updateTicker(tickerVals);

    // Update calculator
    _calc?.update(_state.quotes, _state.goldPriceUSD);

    // Update clock
    _updateClock();

  } catch (err) {
    console.warn('[app] Quote refresh failed:', err.message);
  }
}

function _startPolling() {
  // Clear any existing timer
  if (_state.pollTimer != null) clearInterval(_state.pollTimer);

  _state.pollTimer = setInterval(async () => {
    await _refreshQuotes();
  }, API_CONFIG.pollMs);
}

// ─── Calculator sync ───────────────────────────────────────────────────────────

function _updateCalcAssets() {
  _calc?.setAvailableAssets(['GOLD', ..._state.selectedIds]);
  _calc?.update(_state.quotes, _state.goldPriceUSD);
}

// ─── Clock ────────────────────────────────────────────────────────────────────

function _updateClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString();
}

// ─── Clock (1-second interval, independent of data polling) ─────────────────

function _startClock() {
  _updateClock();
  setInterval(_updateClock, 1000);
}

// ─── Init on DOM ready ────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { _startClock(); boot(); });
} else {
  _startClock();
  boot();
}
