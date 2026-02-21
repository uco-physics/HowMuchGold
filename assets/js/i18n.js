/**
 * @module i18n
 * @description Lightweight internationalization for GoldDigs.
 *
 * Usage
 * ─────
 *   import { t, setLanguage, getCurrentLang } from './i18n.js';
 *   await setLanguage('ja');
 *   console.log(t('title'));   // → 'ゴールドディグス'
 *
 * Adding a new language
 * ─────────────────────
 * 1. Create  locales/<code>.json  (copy en.json as template).
 * 2. Add the code + label to SUPPORTED_LANGS below.
 * 3. Done — the language selector in the UI will pick it up automatically.
 *
 * Translation keys
 * ────────────────
 * See locales/en.json for the full key list.
 * Missing keys fall back to English, then to the raw key string.
 */

'use strict';

/** @type {Record<string, string>} */
const SUPPORTED_LANGS = {
  en: 'English',
  ja: '日本語',
  zh: '中文',
  ko: '한국어',
};

let _currentLang  = 'en';

/** @type {Record<string, string>} */
let _translations = {};

/** @type {Record<string, string>} */
let _fallback     = {};   // English strings used when key is missing in current lang

// ─── Internal helpers ──────────────────────────────────────────────────────────

/**
 * Load a locale JSON file.
 * @param {string} lang
 * @returns {Promise<Record<string, string>>}
 */
async function _load(lang) {
  try {
    const res  = await fetch(`./locales/${lang}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`[i18n] Failed to load locale '${lang}':`, err.message);
    return {};
  }
}

// ─── Public API ────────────────────────────────────────────────────────────────

/**
 * Set the active language. Downloads the locale file if not already cached.
 * Re-renders all DOM elements that carry a `data-i18n` attribute.
 * @param {string} lang  Language code, e.g. 'ja'
 * @returns {Promise<void>}
 */
export async function setLanguage(lang) {
  if (!SUPPORTED_LANGS[lang]) {
    console.warn(`[i18n] Unsupported lang '${lang}', falling back to 'en'`);
    lang = 'en';
  }

  _translations = await _load(lang);

  // Always keep English as ultimate fallback
  if (lang !== 'en' && Object.keys(_fallback).length === 0) {
    _fallback = await _load('en');
  }

  _currentLang = lang;
  localStorage.setItem('gd-lang', lang);
  _applyToDOM();
}

/**
 * Translate a key. Supports {{placeholder}} interpolation.
 * @param {string} key
 * @param {Record<string, string|number>} [vars]
 * @returns {string}
 */
export function t(key, vars) {
  let str = _translations[key] ?? _fallback[key] ?? key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{{${k}}}`, String(v));
    }
  }
  return str;
}

/** Returns the current language code. */
export function getCurrentLang() { return _currentLang; }

/** Returns all supported languages as { code, label } pairs. */
export function getSupportedLangs() {
  return Object.entries(SUPPORTED_LANGS).map(([code, label]) => ({ code, label }));
}

// ─── DOM integration ───────────────────────────────────────────────────────────

/**
 * Walk the DOM and translate any element with a `data-i18n` attribute.
 * Also handles `data-i18n-placeholder` for <input> placeholders.
 */
function _applyToDOM() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.documentElement.lang = _currentLang;
}

/**
 * Detect the user's preferred language from localStorage → browser setting.
 * @returns {string}
 */
export function detectLanguage() {
  const saved    = localStorage.getItem('gd-lang');
  if (saved && SUPPORTED_LANGS[saved]) return saved;

  const browser  = (navigator.language || navigator.userLanguage || '').slice(0, 2).toLowerCase();
  if (SUPPORTED_LANGS[browser])       return browser;

  return 'en';
}

/**
 * Initialize i18n (detect + load language). Call once at startup.
 * @returns {Promise<string>}  The detected/set language code
 */
export async function initI18n() {
  const lang = detectLanguage();
  await setLanguage(lang);
  return lang;
}
