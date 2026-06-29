// Rates Provider - unified source for exchange rates
// Supports: myfin.by, Google Finance, fallback

const CACHE_DURATION_MS = 30 * 60 * 1000; // 30 min
const MYFIN_URL = 'https://myfin.by/currency/minsk';
const GOOGLE_FINANCE_BASE = 'https://www.google.com/finance/quote/';

// Fallback rates (last resort)
const FALLBACK_RATES = {
  rubToByn: 0.0358,
  rubToUsd: 0.01095,
  usdToByn: 3.27,
  source: 'fallback',
  timestamp: Date.now()
};

/**
 * Fetch rates from Google Finance
 * Парсит публичную страницу /finance/quote/RUB-USD и RUB-BYN
 */
async function fetchGoogleFinanceRates() {
  try {
    // Fetch RUB→USD
    const usdResponse = await fetch(`${GOOGLE_FINANCE_BASE}RUB-USD`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const usdHtml = await usdResponse.text();
    
    // Fetch RUB→BYN
    const bynResponse = await fetch(`${GOOGLE_FINANCE_BASE}RUB-BYN`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const bynHtml = await bynResponse.text();
    
    // Parse rates from HTML (data-last-price attribute или class .YMlKec)
    const rubToUsd = parseGoogleFinancePrice(usdHtml);
    const rubToByn = parseGoogleFinancePrice(bynHtml);
    
    if (!rubToUsd || !rubToByn) {
      throw new Error('Failed to parse Google Finance rates');
    }
    
    return {
      rubToUsd,
      rubToByn,
      usdToByn: rubToByn / rubToUsd, // calculated cross-rate
      source: 'google-finance',
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('[RUB Converter] Google Finance fetch error:', error);
    throw error;
  }
}

/**
 * Parse price from Google Finance HTML
 * Ищет <div class="YMlKec fxKbKc">0.01234</div> или data-last-price
 */
function parseGoogleFinancePrice(html) {
  // Метод 1: class YMlKec (основная цена)
  const priceMatch = html.match(/<div[^>]*class="[^"]*YMlKec[^"]*"[^>]*>([\d.]+)<\/div>/);
  if (priceMatch) {
    return parseFloat(priceMatch[1]);
  }
  
  // Метод 2: data-last-price attribute
  const dataMatch = html.match(/data-last-price="([\d.]+)"/);
  if (dataMatch) {
    return parseFloat(dataMatch[1]);
  }
  
  // Метод 3: structured data (JSON-LD)
  const jsonMatch = html.match(/<script type="application\/ld\+json">({.+?})<\/script>/s);
  if (jsonMatch) {
    try {
      const data = JSON.parse(jsonMatch[1]);
      if (data.price) return parseFloat(data.price);
    } catch(e) {}
  }
  
  return null;
}

/**
 * Fetch rates from myfin.by (legacy provider)
 */
async function fetchMyfinRates() {
  try {
    const response = await fetch(MYFIN_URL);
    const html = await response.text();
    
    let rubToByn = null;
    let usdToByn = null;
    
    // Try JSON embedded data
    const jsonMatches = html.match(/"rates"\s*:\s*\[([^\]]+)\]/);
    if (jsonMatches) {
      try {
        const ratesArray = JSON.parse(`[${jsonMatches[1]}]`);
        for (const rate of ratesArray) {
          if (rate.currency === 'RUB' || rate.iso === 'RUB') {
            rubToByn = parseFloat(rate.buy || rate.buyRate);
          }
          if (rate.currency === 'USD' || rate.iso === 'USD') {
            usdToByn = parseFloat(rate.buy || rate.buyRate);
          }
        }
      } catch(e) {}
    }
    
    // Fallback: parse __INITIAL_STATE__
    if (!rubToByn) {
      const scriptMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*({.+?});/s) ||
                          html.match(/window\.initialData\s*=\s*({.+?});/s);
      if (scriptMatch) {
        try {
          const data = JSON.parse(scriptMatch[1]);
          const rates = data.rates || data.currency?.rates || [];
          for (const r of rates) {
            if (r.code === 'RUB' || r.currency === 'RUB') rubToByn = parseFloat(r.buy);
            if (r.code === 'USD' || r.currency === 'USD') usdToByn = parseFloat(r.buy);
          }
        } catch(e) {}
      }
    }
    
    if (!rubToByn || !usdToByn) {
      throw new Error('Could not parse myfin.by rates');
    }
    
    return {
      rubToByn,
      rubToUsd: rubToByn / usdToByn,
      usdToByn,
      source: 'myfin',
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('[RUB Converter] Myfin fetch error:', error);
    throw error;
  }
}

/**
 * Get rates with provider preference and fallback chain
 * @param {string} provider - 'google-finance' | 'myfin' | 'auto'
 */
export async function getRates(provider = 'auto') {
  const providers = provider === 'auto' 
    ? ['google-finance', 'myfin'] 
    : [provider, 'myfin']; // always fallback to myfin
  
  for (const p of providers) {
    try {
      if (p === 'google-finance') {
        return await fetchGoogleFinanceRates();
      } else if (p === 'myfin') {
        return await fetchMyfinRates();
      }
    } catch (error) {
      console.warn(`[RUB Converter] Provider ${p} failed, trying next...`);
      continue;
    }
  }
  
  // All providers failed - return fallback
  console.warn('[RUB Converter] All providers failed, using fallback rates');
  return { ...FALLBACK_RATES, fetchError: 'All sources unavailable' };
}

export { CACHE_DURATION_MS };
