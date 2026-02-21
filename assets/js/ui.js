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
 *
 * 設計原則: 単位はこの関数が値と一緒に文字列として出力する。
 * HTML側に単位ラベルspanは一切置かない。これにより、どのバージョンの
 * JSキャッシュが動いていても単位が二重になるバグが発生しない。
 *
 * @param {{ goldMgToJpy:number|null, jpyToGoldMg:number|null,
 *           goldMgToUsd:number|null, usdToGoldMg:number|null, usdJpy:number|null }} vals
 */
export function updateTicker(vals) {
  if (!vals) return;

  /**
   * @param {string}   id   - selector for the value element
   * @param {number|null} v - raw value (null / 0 / Infinity → shows "—")
   * @param {(v:number)=>string} fmt - formatter that returns a string WITH unit
   */
  const set = (id, v, fmt) => {
    const el = document.querySelector(id);
    if (!el) return;
    const ok = v != null && typeof v === 'number' && isFinite(v) && v > 0;
    el.textContent = ok ? fmt(v) : '—';
  };

  // 金1mg = ¥XXX.XX  （値 + 単位 = JS出力に含む）
  set('#ticker-mg-jpy', vals.goldMgToJpy, v => '¥ ' + _numJpy(v));
  // ¥1 = X.XXXX mg Au
  set('#ticker-jpy-mg', vals.jpyToGoldMg, v => _numMg(v) + ' mg Au');
  // 金1mg = $X.XXXXXX
  set('#ticker-mg-usd', vals.goldMgToUsd, v => '$ ' + _numUsd(v));
  // $1 = X.XXXX mg Au
  set('#ticker-usd-mg', vals.usdToGoldMg, v => _numMg(v) + ' mg Au');
  // USD/JPY = XXX.XX
  set('#ticker-usd-jpy', vals.usdJpy,    v => _numJpy(v));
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

// ─── Selected assets bar ──────────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let _selectedBar = null;

/**
 * Rebuild the "Selected: [chip ×] … [Clear all]" bar.
 * Called whenever the selection changes.
 * @param {HTMLElement} bar
 */
function _renderSelectedBar(bar) {
  bar.innerHTML = '';

  const label = document.createElement('span');
  label.className   = 'sel-bar-label';
  label.textContent = t('selected_label') || 'Selected:';
  bar.appendChild(label);

  const chips = document.createElement('div');
  chips.className = 'sel-bar-chips';

  if (_selectedAssets.size === 0) {
    const empty = document.createElement('span');
    empty.className   = 'sel-bar-empty';
    empty.textContent = t('selected_none') || 'None';
    chips.appendChild(empty);
  } else {
    for (const id of _selectedAssets) {
      const def  = ASSETS[id];
      const chip = document.createElement('span');
      chip.className = 'sel-chip';
      chip.style.setProperty('--asset-color', def?.color ?? '#888');

      const name = document.createElement('span');
      name.className   = 'sel-chip-name';
      name.textContent = def?.name ?? id;

      const rm = document.createElement('button');
      rm.className   = 'sel-chip-rm';
      rm.textContent = '×';
      rm.title       = `Remove ${def?.name ?? id}`;
      rm.addEventListener('click', () => {
        _selectedAssets.delete(id);
        _renderSelectedBar(bar);
        // Sync chip in category panel
        const catChip = document.querySelector(`.asset-chip[data-id="${id}"]`);
        catChip?.classList.remove('selected');
        _emit('gd:assetToggle', { assetId: id, selected: false });
      });

      chip.appendChild(name);
      chip.appendChild(rm);
      chips.appendChild(chip);
    }
  }

  bar.appendChild(chips);

  // Clear all button (only if something is selected)
  if (_selectedAssets.size > 0) {
    const clearBtn = document.createElement('button');
    clearBtn.className   = 'sel-clear-btn';
    clearBtn.textContent = t('clear_all') || 'Clear all';
    clearBtn.addEventListener('click', () => {
      const toRemove = [..._selectedAssets];
      _selectedAssets.clear();
      _renderSelectedBar(bar);
      // Sync chips in category panel
      document.querySelectorAll('.asset-chip.selected').forEach(c => c.classList.remove('selected'));
      for (const id of toRemove) {
        _emit('gd:assetToggle', { assetId: id, selected: false });
      }
    });
    bar.appendChild(clearBtn);
  }
}

/**
 * Call this after any selection change to keep the selected bar in sync.
 */
export function refreshSelectedBar() {
  if (_selectedBar) _renderSelectedBar(_selectedBar);
}

// ─── Asset selector ────────────────────────────────────────────────────────────

function _renderAssetSelector(container) {
  container.innerHTML = '';

  // ── Selected assets bar
  const selBar = document.createElement('div');
  selBar.className = 'selected-bar';
  _selectedBar = selBar;
  _renderSelectedBar(selBar);
  container.appendChild(selBar);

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
      if (_selectedBar) _renderSelectedBar(_selectedBar); // keep bar in sync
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

// ─── Number-only formatters (単位なし・数値のみ) ──────────────────────────────
// updateTicker が呼び出す。単位文字列は updateTicker 側で付与する。
// 全関数: v が正の有限数であることを前提とする（updateTicker の set() がガード済み）。

/** JPY 表示: 1以上はカンマ区切り小数2桁、小さければ有効桁数6桁 */
function _numJpy(v) {
  if (v >= 0.01) return v.toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v.toExponential(4);
}

/** USD 表示 */
function _numUsd(v) {
  if (v >= 0.0001) return v.toFixed(6);
  return v.toExponential(4);
}

/** mg Au 表示 */
function _numMg(v) {
  if (v >= 1)      return v.toFixed(4);
  if (v >= 0.0001) return v.toFixed(6);
  return v.toExponential(4);
}
