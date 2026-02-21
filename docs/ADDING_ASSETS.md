# Adding a New Asset to GoldDigs

This is the only file you need to read to add a new asset. No other files need to be modified for a standard asset.

---

## Step-by-step

### 1. Find the ticker symbol

**For Yahoo Finance assets** (stocks, ETFs, futures, forex, indices):
- Go to [finance.yahoo.com](https://finance.yahoo.com) and search for the asset
- The symbol in the URL or search result is what you need
- Examples: `TSLA`, `^GSPC`, `GC=F`, `JPY=X`, `EURUSD=X`

**For CoinGecko assets** (crypto):
- Go to [coingecko.com](https://www.coingecko.com)
- Find the coin, click it, and copy the ID from the URL (e.g., `bitcoin`, `ethereum`, `solana`)

### 2. Edit `assets/js/config.js`

Add an entry to the `ASSETS` object. Copy this template:

```javascript
MY_ASSET: {
  id:        'MY_ASSET',       // Must match the object key
  name:      'My Asset Name',  // English display name
  source:    'yahoo',          // 'yahoo' or 'coingecko'
  symbol:    'TICKER',         // Yahoo or CoinGecko symbol
  priceUnit: 'USD',            // ISO currency of the quoted price
  color:     '#ff5500',        // Chart line color (CSS hex)
  category:  'stocks_us',      // See CATEGORIES in config.js
},
```

### 3. Special flags

Set these flags on the definition as needed:

| Flag | When to use |
|---|---|
| `pricePerOz: true` | Metals futures priced in USD per troy ounce (Gold, Silver, Platinum…) |
| `isForexInv: true` | Yahoo `XXX=X` symbols that give **USD→XXX** rate (JPY=X, CNY=X, KRW=X) |
| `isForexDirect: true` | Yahoo `XXXUSD=X` symbols that give **XXX→USD** rate directly (EURUSD=X) |
| `isYield: true` | Bond yield instruments (^TNX, ^TYX) — informational only |
| `isBase: true` | Reserved for Gold (the normalization base). Do not use. |

### 4. Handle non-USD pricing

If the asset trades in a non-USD currency, set `priceUnit` to the correct currency code AND make sure that currency is in `FX_SYMBOLS`:

```javascript
// In config.js, FX_SYMBOLS section:
export const FX_SYMBOLS = {
  JPY: 'JPY=X',
  KRW: 'KRW=X',
  // Add your new currency here:
  THB: 'THB=X',
};
```

### 5. (Optional) Add translations

In each `locales/xx.json`, you can add an asset-specific key if you want a localized name. Currently the name comes from the `ASSETS` config. A future enhancement would look up `asset_MY_ASSET` as an i18n key.

### 6. Test

Open the site and click your new asset in the selector panel. Check the browser console for any API errors.

---

## Examples

### Add FTSE 100 (UK index, priced in GBP)

```javascript
FTSE: {
  id:        'FTSE',
  name:      'FTSE 100',
  source:    'yahoo',
  symbol:    '^FTSE',
  priceUnit: 'GBP',
  color:     '#1a1aff',
  category:  'indices',
},
```

Also add to `FX_SYMBOLS` (GBP is already there as `GBPUSD=X`, but that's a direct rate). For GBP from FTSE, you need:

```javascript
// GBP via GBPUSD=X gives USD per GBP (isForexDirect)
// So getFXRate('GBP') already returns USD/GBP correctly
// as long as 'GBP' is in FX_SYMBOLS with the right format.
```

Check `api.js → getFXRate()` to confirm it handles your currency.

### Add Dogecoin (crypto)

```javascript
DOGE: {
  id:        'DOGE',
  name:      'Dogecoin',
  source:    'coingecko',
  symbol:    'dogecoin',   // CoinGecko ID from URL
  priceUnit: 'USD',
  color:     '#c3a634',
  category:  'crypto',
},
```

No additional flags needed — CoinGecko always returns USD prices.

---

## Category reference

| Key | Description |
|---|---|
| `metals` | Precious metals and mining |
| `forex` | Currencies (vs USD) |
| `crypto` | Cryptocurrencies |
| `indices` | Stock market indices |
| `bonds` | Government bonds and bond ETFs |
| `stocks_us` | US-listed equities |
| `stocks_intl` | International equities |
| `commodities` | Agricultural and energy futures |

To add a new category, add an entry to `CATEGORIES` in `config.js`.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Asset chip appears but chart is empty | Symbol not found on Yahoo Finance. Try a different ticker. |
| `HTTP 404` in console | CoinGecko ID is wrong. Look up exact ID at coingecko.com. |
| Price appears but is wrong value | `priceUnit` is incorrect. Check what currency Yahoo quotes the symbol in. |
| CORS error in console | All three proxy attempts failed. Check if corsproxy.io is up. |
| Value seems inverted (forex) | Check whether you need `isForexInv` or `isForexDirect`. |
