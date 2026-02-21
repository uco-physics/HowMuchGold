/**
 * @module chart
 * @description TradingView Lightweight Charts wrapper for GoldDigs.
 *
 * Architecture
 * ────────────
 * ChartManager wraps a single LightweightCharts instance and manages:
 *   • Multiple line or candlestick series (one per selected asset)
 *   • Auto-switching between line (multi-asset) and candlestick (single-asset)
 *   • Performance/absolute value mode toggle
 *   • Responsive resize via ResizeObserver
 *   • Legend overlay with live values
 *   • Series colour theming from ASSETS config
 *
 * Dependencies (loaded via CDN in index.html)
 * ───────────────────────────────────────────
 *   LightweightCharts v4  →  window.LightweightCharts
 */

'use strict';

import { CHART_THEME, ASSETS } from './config.js';
import { t } from './i18n.js';

// ─── ChartManager class ────────────────────────────────────────────────────────

export class ChartManager {
  /**
   * @param {HTMLElement} container  The DOM element to mount the chart into
   */
  constructor(container) {
    /** @type {HTMLElement} */
    this._container = container;

    /** @type {ReturnType<LightweightCharts.createChart>|null} */
    this._chart = null;

    /** @type {Map<string, { series: any, lastValue: number|null }>} */
    this._series = new Map();

    /** @type {'line'|'candle'} */
    this._chartType = 'line';

    /** @type {boolean} */
    this._perfMode = false;

    /** @type {HTMLElement|null} */
    this._legend = null;

    /** @type {ResizeObserver|null} */
    this._resizeObserver = null;

    this._init();
  }

  // ── Initialisation ──────────────────────────────────────────────────────────

  _init() {
    const LC = window.LightweightCharts;
    if (!LC) throw new Error('LightweightCharts library not found. Check CDN link in index.html.');

    this._chart = LC.createChart(this._container, {
      layout: {
        background: { type: 'solid', color: CHART_THEME.background },
        textColor:  CHART_THEME.text,
        fontFamily: "'Inter', sans-serif",
        fontSize:   12,
      },
      grid: {
        vertLines:  { color: CHART_THEME.grid },
        horzLines:  { color: CHART_THEME.grid },
      },
      crosshair: {
        mode: LC.CrosshairMode.Normal,
        vertLine: { color: CHART_THEME.crosshair, labelBackgroundColor: '#2a3050' },
        horzLine: { color: CHART_THEME.crosshair, labelBackgroundColor: '#2a3050' },
      },
      rightPriceScale: {
        borderColor: CHART_THEME.border,
        textColor:   CHART_THEME.text,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor:       CHART_THEME.border,
        timeVisible:       true,
        secondsVisible:    false,
        tickMarkFormatter: _tickMarkFormatter,
      },
      handleScroll: { vertTouchDrag: true },
      handleScale:  true,
    });

    this._buildLegend();
    this._startResizeObserver();

    // Update legend on crosshair move
    this._chart.subscribeCrosshairMove(param => this._onCrosshairMove(param));
  }

  // ── Legend ──────────────────────────────────────────────────────────────────

  _buildLegend() {
    this._legend = document.createElement('div');
    this._legend.className = 'chart-legend';
    this._container.style.position = 'relative';
    this._container.appendChild(this._legend);
  }

  _updateLegend(values) {
    if (!this._legend) return;

    const items = [...this._series.entries()].map(([id, s]) => {
      const def   = ASSETS[id];
      const val   = values?.[id] ?? s.lastValue;
      const color = def?.color ?? '#ffffff';
      const label = def?.name ?? id;
      const unit  = this._perfMode ? '%' : 'mg';
      const fmt   = val != null ? `${_fmtNum(val)} ${unit}` : '—';
      return `<span class="legend-item" style="border-color:${color}">
                <span class="legend-dot" style="background:${color}"></span>
                <span class="legend-name">${label}</span>
                <span class="legend-val">${fmt}</span>
              </span>`;
    });

    this._legend.innerHTML = items.join('');
  }

  _onCrosshairMove(param) {
    if (!param?.point) {
      this._updateLegend(null);
      return;
    }

    const values = {};
    for (const [id, { series }] of this._series) {
      const data = param.seriesData?.get(series);
      if (data) values[id] = data.close ?? data.value ?? null;
    }
    this._updateLegend(values);
  }

  // ── Series management ───────────────────────────────────────────────────────

  /**
   * Add or replace a series for the given asset.
   * @param {string} assetId
   * @param {import('./normalize.js').NormCandle[]} candles
   */
  setSeries(assetId, candles) {
    // Remove existing series for this asset if present
    this.removeSeries(assetId);

    if (candles.length === 0) return;

    const def   = ASSETS[assetId];
    const color = def?.color ?? '#ffffff';

    const useCandle = (this._series.size === 0) && (this._chartType === 'candle');

    let series;
    if (useCandle) {
      series = this._chart.addCandlestickSeries({
        upColor:     CHART_THEME.upColor,
        downColor:   CHART_THEME.downColor,
        wickUpColor:   CHART_THEME.wickUpColor,
        wickDownColor: CHART_THEME.wickDownColor,
        borderVisible: false,
      });
    } else {
      series = this._chart.addLineSeries({
        color,
        lineWidth:   2,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius:  4,
        lastValueVisible:       true,
        priceLineVisible:       false,
      });
    }

    // Lightweight Charts requires data sorted ascending by time
    const sorted = [...candles].sort((a, b) => a.time - b.time);

    // Remove duplicate timestamps (keep last)
    const deduped = [];
    const seen    = new Set();
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (!seen.has(sorted[i].time)) {
        seen.add(sorted[i].time);
        deduped.unshift(sorted[i]);
      }
    }

    // Lightweight Charts line series needs { time, value } not OHLC
    const chartData = useCandle
      ? deduped
      : deduped.map(c => ({ time: c.time, value: c.close }));

    series.setData(chartData);

    const lastCandle = deduped[deduped.length - 1];
    this._series.set(assetId, { series, lastValue: lastCandle?.close ?? null });

    this._fitContent();
    this._updateLegend(null);
  }

  /**
   * Append a single new candle (or update the last one) for live updates.
   * @param {string} assetId
   * @param {import('./normalize.js').NormCandle} candle
   */
  updateLastCandle(assetId, candle) {
    const entry = this._series.get(assetId);
    if (!entry) return;

    const { series } = entry;
    const useCandle  = this._chartType === 'candle' && this._series.size === 1;
    const data       = useCandle ? candle : { time: candle.time, value: candle.close };

    series.update(data);
    entry.lastValue = candle.close;
    this._updateLegend(null);
  }

  /** Remove a series by asset ID. */
  removeSeries(assetId) {
    const entry = this._series.get(assetId);
    if (!entry) return;
    try { this._chart.removeSeries(entry.series); } catch {}
    this._series.delete(assetId);
    this._updateLegend(null);
  }

  /** Remove all series. */
  clearAll() {
    for (const id of [...this._series.keys()]) {
      this.removeSeries(id);
    }
  }

  // ── Mode toggles ────────────────────────────────────────────────────────────

  /**
   * Rebuild all series in a new chart type (triggers full data reload via app.js).
   * @param {'line'|'candle'} type
   */
  setChartType(type) {
    this._chartType = type;
    // Full reload handled by app.js listening to 'chart:typechange' event
    this._container.dispatchEvent(new CustomEvent('chart:typechange', { bubbles: true, detail: { type } }));
  }

  /** Toggle performance (rebased-100) vs absolute gold-mg mode. */
  togglePerfMode() {
    this._perfMode = !this._perfMode;
    this._container.dispatchEvent(new CustomEvent('chart:perfmode', { bubbles: true, detail: { perfMode: this._perfMode } }));
    return this._perfMode;
  }

  get perfMode() { return this._perfMode; }
  get chartType() { return this._chartType; }

  // ── Layout ──────────────────────────────────────────────────────────────────

  _fitContent() {
    this._chart.timeScale().fitContent();
  }

  resize(width, height) {
    this._chart.applyOptions({ width, height });
  }

  _startResizeObserver() {
    this._resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        this.resize(width, height);
      }
    });
    this._resizeObserver.observe(this._container);
  }

  /** Clean up: remove chart and observers. */
  destroy() {
    this._resizeObserver?.disconnect();
    this._chart?.remove();
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Format a number with adaptive decimal places.
 * Very small numbers (crypto) get more decimals; large get fewer.
 * @param {number} n
 * @returns {string}
 */
function _fmtNum(n) {
  if (n == null || isNaN(n)) return '—';
  if (Math.abs(n) < 0.0001)  return n.toExponential(3);
  if (Math.abs(n) < 0.01)    return n.toPrecision(4);
  if (Math.abs(n) < 1)       return n.toFixed(4);
  if (Math.abs(n) < 1000)    return n.toFixed(3);
  if (Math.abs(n) < 1_000_000) return n.toFixed(2);
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

/**
 * Custom tick formatter for the time axis.
 * Shows time of day for intraday, date for longer frames.
 * @param {number} time    Unix seconds
 * @param {LightweightCharts.TickMarkType} type
 * @param {string} locale
 * @returns {string}
 */
function _tickMarkFormatter(time, type, locale) {
  const d   = new Date(time * 1000);
  const LC  = window.LightweightCharts;
  const TM  = LC?.TickMarkType;

  if (TM && (type === TM.Time || type === TM.TimeWithSeconds)) {
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  }
  if (TM && type === TM.DayOfMonth) {
    return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  }
  if (TM && (type === TM.Month)) {
    return d.toLocaleDateString(locale, { year: '2-digit', month: 'short' });
  }
  return d.toLocaleDateString(locale);
}

export { _fmtNum as formatNumber };
