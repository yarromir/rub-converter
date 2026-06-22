// Background Service Worker
// Fetches exchange rates from myfin.by and caches them

const RATES_CACHE_KEY = 'exchange_rates';
const CACHE_DURATION_MS = 30 * 60 * 1000; // 30 minutes
const MYFIN_URL = 'https://myfin.by/currency/minsk';

// Setup alarm for periodic rate refresh
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('refreshRates', { periodInMinutes: 30 });
  fetchAndCacheRates();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'refreshRates') {
    fetchAndCacheRates();
  }
});

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_RATES') {
    getRates().then(rates => sendResponse({ success: true, rates })
    ).catch(err => sendResponse({ success: false, error: err.message }));
    return true; // keep channel open for async
  }
  if (message.type === 'REFRESH_RATES') {
    fetchAndCacheRates().then(rates => sendResponse({ success: true, rates })
    ).catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function getRates() {
  const cached = await chrome.storage.local.get(RATES_CACHE_KEY);
  const data = cached[RATES_CACHE_KEY];
  if (data && (Date.now() - data.timestamp) < CACHE_DURATION_MS) {
    console.log('[RUB Converter] Using cached rates:', data.rates);
    return data.rates;
  }
  return await fetchAndCacheRates();
}

async function fetchAndCacheRates() {
  try {
    console.log('[RUB Converter] Fetching rates from myfin.by...');
    const response = await fetch(MYFIN_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8'
      }
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const html = await response.text();
    const rates = parseMyfinRates(html);

    if (!rates) throw new Error('Failed to parse rates from myfin.by');

    await chrome.storage.local.set({
      [RATES_CACHE_KEY]: {
        rates,
        timestamp: Date.now()
      }
    });

    console.log('[RUB Converter] Rates updated:', rates);
    return rates;

  } catch (err) {
    console.error('[RUB Converter] Error fetching rates:', err);
    // Return fallback rates if fetch fails
    const cached = await chrome.storage.local.get(RATES_CACHE_KEY);
    if (cached[RATES_CACHE_KEY]) {
      return cached[RATES_CACHE_KEY].rates;
    }
    // Last resort fallback
    return { rubToUsd: 0.01095, rubToByn: 0.0358, source: 'fallback', fetchError: err.message };
  }
}

function parseMyfinRates(html) {
  try {
    let rubToByn = null;
    let usdToByn = null;
    
    // Try JSON data first (often embedded in page)
    const jsonMatches = html.match(/"rates"\s*:\s*(\[.*?\])/s);
    if (jsonMatches) {
      try {
        const ratesData = JSON.parse(jsonMatches[1]);
        for (const rate of ratesData) {
          if (rate.currency === 'RUB' || rate.iso === 'RUB') {
            rubToByn = parseFloat(rate.buy || rate.buyRate);
          }
          if (rate.currency === 'USD' || rate.iso === 'USD') {
            usdToByn = parseFloat(rate.buy || rate.buyRate);
          }
        }
      } catch(e) { /* continue */ }
    }
    
    // Parse HTML table structure from myfin.by
    if (!rubToByn) {
      const scriptDataMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*({.+?});/s) ||
                              html.match(/window\.initialData\s*=\s*({.+?});/s);
      if (scriptDataMatch) {
        try {
          const stateData = JSON.parse(scriptDataMatch[1]);
          const findRates = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            if (Array.isArray(obj)) {
              obj.forEach(findRates);
              return;
            }
            const keys = Object.keys(obj);
            for (const key of keys) {
              if (typeof obj[key] === 'object') findRates(obj[key]);
              if ((obj.currency === 'RUB' || obj.iso === 'RUB' || obj.currencyCode === 'RUB') && obj.buy) {
                rubToByn = parseFloat(obj.buy);
              }
              if ((obj.currency === 'USD' || obj.iso === 'USD' || obj.currencyCode === 'USD') && obj.buy) {
                usdToByn = parseFloat(obj.buy);
              }
            }
          };
          findRates(stateData);
        } catch(e) { /* continue */ }
      }
    }
    
    // Pattern 2: Look for data in HTML table rows
    if (!rubToByn) {
      const rubSection = html.match(/RUB[\s\S]{0,500}/g);
      if (rubSection) {
        for (const section of rubSection) {
          const nums = section.match(/[0-9]+[.,][0-9]{4,}/g);
          if (nums) {
            for (const num of nums) {
              const val = parseFloat(num.replace(',', '.'));
              if (val > 0.025 && val < 0.08) {
                if (!rubToByn || val > rubToByn) {
                  rubToByn = val;
                }
              }
            }
          }
        }
      }
    }
    
    // Find USD/BYN rate
    if (!usdToByn) {
      const usdSection = html.match(/USD[\s\S]{0,500}/g);
      if (usdSection) {
        for (const section of usdSection) {
          const nums = section.match(/[0-9]+[.,][0-9]{2,4}/g);
          if (nums) {
            for (const num of nums) {
              const val = parseFloat(num.replace(',', '.'));
              if (val > 2.5 && val < 4.5) {
                if (!usdToByn || val < usdToByn) {
                  usdToByn = val;
                }
              }
            }
          }
        }
      }
    }
    
    // Calculate RUB→USD
    let rubToUsd = null;
    if (rubToByn && usdToByn && usdToByn > 0) {
      rubToUsd = rubToByn / usdToByn;
    }
    
    if (rubToByn && rubToUsd) {
      return {
        rubToByn: rubToByn,
        rubToUsd: rubToUsd,
        usdToByn: usdToByn,
        source: 'myfin.by',
        fetchError: null
      };
    }
    
    // Fallback if parsing fails
    console.warn('[RUB Converter] Could not parse rates, using fallback');
    return {
      rubToByn: 0.0358,
      rubToUsd: 0.01095,
      usdToByn: 3.27,
      source: 'fallback',
      fetchError: 'parse_failed'
    };
    
  } catch (err) {
    console.error('[RUB Converter] Error parsing rates:', err);
    return {
      rubToByn: 0.0358,
      rubToUsd: 0.01095,
      usdToByn: 3.27,
      source: 'fallback',
      fetchError: err.message
    };
  }
}
