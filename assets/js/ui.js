/**
 * @module ui
 * @description UI component builders and state renderers for GoldDigs.
 *
 * Responsibilities
 * ────────────────
 * • Build the asset-selector panel (category tabs + asset chips)
 * • Build the timeframe selector bar
 * • Update the header gold-price ticker
 * • Show/hide the loading overlay
 * • Render toast notifications
 * • Manage the language switcher
 *
 * This module fires DOM CustomEvents that app.js listens to, keeping
 * UI and application logic decoupled.
 *
 * Events emitted (on document)
 * ────────────────────────────
 *   gd:assetToggle   → { assetId: string, selected: boolean }
 *   gd:timeframeSet  → { index: number }
 *   gd:langChange    → { lang: string }
 *   gd:chartType     → { type: 'line'|'candle' }
 *   gd:perfMode      → { perfMode: boolean }
 */

'use strict';

import { ASSETS, CATEGORIES, TIMEFRAMES, DEFAULT_SELECTED, DEFAULT_TIMEFRAME_IDX } from './config.js';
import { t, setLanguage, getSupportedLangs, getCurrentLang } from './i18n.js';

// ─── Internal state ────────────────────────────────────────────────────────────

let _selectedAssets   = new Set(DEFAULT_SELECTED);
let _activeTimeframe  = DEFAULT_TIMEFRAME_IDX;
let _activeCategory   = Object.keys(CATEGORIES)[0];

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Build the entire asset selector panel inside `container`.
 * @param {HTMLElement} container
 * @param {Set<string>} [initialSelected]
 */
export function buildAssetSelector(container, initialSelected) {
  if (initialSelected) _selectedAssets = new Set(initialSelected);
  _activeCategory = Object.keys(CATEGORIES)[0];
  _renderAssetSelector(container);
}

/**
 * Build the timeframe selector bar inside `container`.
 * @param {HTMLElement} container
 * @param {number} [initialIdx]
 */
export function buildTimeframeSelector(container, initialIdx) {
  if (initialIdx != null) _activeTimeframe = initialIdx;
  _renderTimeframeSelector(container);
}

/**
 * Build the language switcher inside `container`.
 * @param {HTMLElement} container
 */
export function buildLangSwitcher(container) {
  container.innerHTML = '';
  const langs = getSupportedLangs();

  for (const { code, label } of langs) {
    const btn = document.createElement('button');
    btn.className   = `lang-btn${code === getCurrentLang() ? ' active' : ''}`;
    btn.textContent = label;
    btn.dataset.lang = code;
    btn.addEventListener('click', async () => {
      await setLanguage(code);
      // Re-render all UI that has translatable content
      container.querySelectorAll('.lang-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.lang === code);
      });
      _emit('gd:langChange', { lang: code });
    });
    container.appendChild(btn);
  }
}

/**
 * Update the gold ticker row in the header.
 * @param {{ goldMgToJpy: number, jpyToGoldMg: number, goldMgToUsd: number, usdToGoldMg: number }} vals
 */
export function updateTicker(vals) {
  _setText('#ticker-mg-jpy', _fmtJpy(vals.goldMgToJpy));
  _setText('#ticker-jpy-mg', _fmtMg(vals.jpyToGoldMg));
  _setText('#ticker-mg-usd', _fmtUsd(vals.goldMgToUsd));
  _setText('#ticker-usd-mg', _fmtMg(vals.usdToGoldMg));
}

/**
 * Show the full-page loading overlay.
 * @param {boolean} visible
 */
export function setLoading(visible) {
  const el = document.getElementById('loading-overlay');
  if (el) el.classList.toggle('hidden', !visible);
}

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'info'|'warn'|'error'} [type]
 */
export function toast(message, type = 'info') {
  const container = _getOrCreateToastContainer();
  const toast     = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => toast.classList.add('toast-show'));

  setTimeout(() => {
    toast.classList.remove('toast-show');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3500);
}

/** Returns the currently selected asset IDs (as array). */
export function getSelectedAssets() {
  return [..._selectedAssets];
}

/** Returns the currently active timeframe index. */
export function getActiveTimeframeIdx() {
  return _activeTimeframe;
}

// ─── Asset selector ────────────────────────────────────────────────────────────

function _renderAssetSelector(container) {
  container.innerHTML = '';

  // ── Category tabs
  const tabs = document.createElement('div');
  tabs.className = 'cat-tabs';

  for (const [key, meta] of Object.entries(CATEGORIES)) {
    const tab = document.createElement('button');
    tab.className   = `cat-tab${key === _activeCategory ? ' active' : ''}`;
    tab.dataset.cat = key;
    tab.innerHTML   = `<span class="cat-icon">${meta.icon}</span><span data-i18n="${meta.labelKey}">${t(meta.labelKey)}</span>`;
    tab.addEventListener('click', () => {
      _activeCategory = key;
      container.querySelectorAll('.cat-tab').forEach(t => t.classList.toggle('active', t.dataset.cat === key));
      _renderChips(chipsEl);
    });
    tabs.appendChild(tab);
  }

  container.appendChild(tabs);

  // ── Asset chips
  const chipsEl = document.createElement('div');
  chipsEl.className = 'asset-chips';
  container.appendChild(chipsEl);

  _renderChips(chipsEl);
}

function _renderChips(container) {
  container.innerHTML = '';

  const assetsInCat = Object.values(ASSETS).filter(
    a => a.category === _activeCategory,
  );

  for (const def of assetsInCat) {
    const selected = _selectedAssets.has(def.id);
    const chip     = document.createElement('button');
    chip.className = `asset-chip${selected ? ' selected' : ''}`;
    chip.style.setProperty('--asset-color', def.color);
    chip.dataset.id = def.id;

    chip.innerHTML = `
      <span class="chip-dot"></span>
      <span class="chip-name">${def.name}</span>
      <span class="chip-check">✓</span>
    `;

    // Gold (base) chip: non-interactive reference indicator
    if (def.isBase) {
      chip.classList.add('base-asset');
      chip.title = 'Gold is the base unit — all other assets are measured in gold mg';
      chip.setAttribute('aria-disabled', 'true');
      chip.style.opacity = '0.55';
      chip.style.cursor  = 'default';
      container.appendChild(chip);
      continue;
    }

    chip.addEventListener('click', () => {
      const isNowSelected = !_selectedAssets.has(def.id);

      if (isNowSelected) {
        _selectedAssets.add(def.id);
      } else {
        _selectedAssets.delete(def.id);
      }

      chip.classList.toggle('selected', isNowSelected);
      _emit('gd:assetToggle', { assetId: def.id, selected: isNowSelected });
    });

    container.appendChild(chip);
  }
}

// ─── Timeframe selector ────────────────────────────────────────────────────────

function _renderTimeframeSelector(container) {
  container.innerHTML = '';

  TIMEFRAMES.forEach((tf, idx) => {
    const btn = document.createElement('button');
    btn.className   = `tf-btn${idx === _activeTimeframe ? ' active' : ''}`;
    btn.textContent = tf.label;
    btn.dataset.idx = idx;

    btn.addEventListener('click', () => {
      if (idx === _activeTimeframe) return;
      _activeTimeframe = idx;
      container.querySelectorAll('.tf-btn').forEach(b => {
        b.classList.toggle('active', +b.dataset.idx === idx);
      });
      _emit('gd:timeframeSet', { index: idx });
    });

    container.appendChild(btn);
  });
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function _emit(name, detail) {
  document.dispatchEvent(new CustomEvent(name, { detail }));
}

function _setText(selector, text) {
  const el = document.querySelector(selector);
  if (el) el.textContent = text;
}

function _getOrCreateToastContainer() {
  let el = document.getElementById('toast-container');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast-container';
    document.body.appendChild(el);
  }
  return el;
}

// ─── Number formatters for the ticker ─────────────────────────────────────────

/** Format JPY price (always show ≥1 decimal) */
function _fmtJpy(v) {
  if (v == null || isNaN(v)) return '—';
  if (v >= 1)   return v.toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v.toFixed(6);
}

/** Format USD price */
function _fmtUsd(v) {
  if (v == null || isNaN(v)) return '—';
  if (v >= 1)   return '$' + v.toFixed(4);
  return '$' + v.toFixed(8);
}

/** Format mg values */
function _fmtMg(v) {
  if (v == null || isNaN(v)) return '—';
  if (v >= 1)   return v.toFixed(4) + ' mg';
  return v.toExponential(4) + ' mg';
}
