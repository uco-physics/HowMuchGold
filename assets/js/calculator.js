/**
 * @module calculator
 * @description Cross-asset conversion calculator for GoldDigs.
 *
 * The calculator lets the user pick any two assets and compute:
 *   "X units of A = ? units of B"
 *
 * Calculation path:
 *   A (native) → USD → gold-mg → USD → B (native)
 *
 * The calculator panel is rebuilt whenever the set of selected assets changes
 * (so the dropdowns always contain only currently-tracked assets).
 *
 * Public API
 * ──────────
 *   Calculator.init(containerEl, getQuotesFn, getGoldPriceFn)
 *   Calculator.setAvailableAssets(assetIds)
 *   Calculator.update(quotes, goldPriceUSDPerOz)
 */

'use strict';

import { ASSETS } from './config.js';
import { crossCalc } from './normalize.js';
import { t } from './i18n.js';
import { formatNumber } from './chart.js';

export class Calculator {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this._container = container;
    this._assetIds  = [];                // currently available assets
    this._quotes    = new Map();
    this._goldPrice = 0;
    this._amountA   = 1;
    this._selA      = null;  // selected asset ID A
    this._selB      = null;  // selected asset ID B

    this._render();
  }

  // ─── Public methods ──────────────────────────────────────────────────────────

  /**
   * Update the list of assets shown in the dropdowns.
   * Called when the user adds/removes chart assets.
   * @param {string[]} assetIds
   */
  setAvailableAssets(assetIds) {
    this._assetIds = assetIds;

    // Preserve selections if still valid
    if (!assetIds.includes(this._selA)) this._selA = assetIds[0] ?? null;
    if (!assetIds.includes(this._selB)) this._selB = assetIds[1] ?? assetIds[0] ?? null;

    this._render();
  }

  /**
   * Refresh quote data and recalculate.
   * @param {Map<string, number>} quotes
   * @param {number} goldPriceUSDPerOz
   */
  update(quotes, goldPriceUSDPerOz) {
    this._quotes    = quotes;
    this._goldPrice = goldPriceUSDPerOz;
    this._calc();
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────

  _render() {
    this._container.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'calc-inner';

    // ── Heading
    const heading = document.createElement('h2');
    heading.className   = 'calc-title';
    heading.dataset.i18n = 'calc_title';
    heading.textContent  = t('calc_title');
    wrap.appendChild(heading);

    // ── Row
    const row = document.createElement('div');
    row.className = 'calc-row';

    // Asset A
    const groupA = this._makeAssetGroup('A', val => {
      this._selA   = val;
      this._calc();
    });

    // Amount input
    const amtWrap = document.createElement('div');
    amtWrap.className = 'calc-amount-wrap';
    const amtLabel = document.createElement('label');
    amtLabel.textContent = t('calc_amount');
    amtLabel.className   = 'calc-label';
    const amtInput = document.createElement('input');
    amtInput.type      = 'number';
    amtInput.className = 'calc-input';
    amtInput.value     = this._amountA;
    amtInput.min       = '0';
    amtInput.step      = 'any';
    amtInput.addEventListener('input', e => {
      this._amountA = parseFloat(e.target.value) || 0;
      this._calc();
    });
    amtWrap.appendChild(amtLabel);
    amtWrap.appendChild(amtInput);

    // Equal sign
    const eq = document.createElement('div');
    eq.className   = 'calc-eq';
    eq.textContent = '=';

    // Asset B
    const groupB = this._makeAssetGroup('B', val => {
      this._selB = val;
      this._calc();
    });

    // Result
    const resWrap = document.createElement('div');
    resWrap.className = 'calc-result-wrap';
    const resLabel = document.createElement('span');
    resLabel.dataset.i18n = 'calc_result';
    resLabel.className    = 'calc-label';
    resLabel.textContent   = t('calc_result');
    this._resultEl = document.createElement('span');
    this._resultEl.className = 'calc-result-value';
    this._resultEl.textContent = '—';
    resWrap.appendChild(resLabel);
    resWrap.appendChild(this._resultEl);

    // Swap button
    const swapBtn = document.createElement('button');
    swapBtn.className   = 'calc-swap btn-icon';
    swapBtn.title       = t('calc_swap');
    swapBtn.innerHTML   = '⇄';
    swapBtn.addEventListener('click', () => {
      [this._selA, this._selB] = [this._selB, this._selA];
      this._render();
      this._calc();
    });

    row.appendChild(groupA.wrap);
    row.appendChild(amtWrap);
    row.appendChild(eq);
    row.appendChild(groupB.wrap);
    row.appendChild(resWrap);
    row.appendChild(swapBtn);

    wrap.appendChild(row);

    // ── Formula hint
    const hint = document.createElement('p');
    hint.className  = 'calc-hint';
    this._hintEl    = hint;
    wrap.appendChild(hint);

    this._container.appendChild(wrap);

    // Set dropdown values
    if (groupA.select && this._selA) groupA.select.value = this._selA;
    if (groupB.select && this._selB) groupB.select.value = this._selB;

    this._calc();
  }

  /**
   * Create a labelled asset select group.
   * @param {'A'|'B'} side
   * @param {(val: string) => void} onChange
   */
  _makeAssetGroup(side, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'calc-asset-group';

    const label = document.createElement('label');
    label.className   = 'calc-label';
    label.textContent = t(side === 'A' ? 'calc_from' : 'calc_to');

    const select = document.createElement('select');
    select.className = 'calc-select';

    for (const id of this._assetIds) {
      const def  = ASSETS[id];
      const opt  = document.createElement('option');
      opt.value  = id;
      opt.textContent = def?.name ?? id;
      select.appendChild(opt);
    }

    const defaultVal = side === 'A' ? this._selA : this._selB;
    if (defaultVal && this._assetIds.includes(defaultVal)) {
      select.value = defaultVal;
    }

    select.addEventListener('change', e => onChange(e.target.value));

    wrap.appendChild(label);
    wrap.appendChild(select);

    return { wrap, select };
  }

  // ─── Calculation ─────────────────────────────────────────────────────────────

  _calc() {
    if (!this._selA || !this._selB || this._goldPrice <= 0) {
      if (this._resultEl) this._resultEl.textContent = '—';
      return;
    }

    const result = crossCalc(
      this._selA, this._selB,
      this._amountA, this._quotes, this._goldPrice,
    );

    if (result == null) {
      if (this._resultEl) this._resultEl.textContent = t('calc_no_data');
      return;
    }

    const nameA = ASSETS[this._selA]?.name ?? this._selA;
    const nameB = ASSETS[this._selB]?.name ?? this._selB;
    const fmt   = formatNumber(result);

    if (this._resultEl) {
      this._resultEl.textContent = `${fmt} ${nameB}`;
    }

    if (this._hintEl) {
      this._hintEl.textContent =
        `${this._amountA} ${nameA} = ${fmt} ${nameB} (${t('calc_via_gold')})`;
    }
  }
}
