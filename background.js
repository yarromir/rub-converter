// Background Service Worker - handles rate fetching and caching
const MYFIN_CACHE_KEY = 'exchange_rates';
const GFINANCE_CACHE_KEY = 'gf_rates';

// Setup periodic refresh alarm
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('refresh-rates', { periodInMinutes: 30 });
  // Initial fetch
  fetchAndCacheRates('myfin');
  fetchAndCacheRates('google-finance');
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'refresh-rates') {
    fetchAndCacheRates('myfin');
    fetchAndCacheRates('google-finance');
  }
});

// Message handlers
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_RATES') {
    getCachedRates(MYFIN_CACHE_KEY, 'myfin')
      .then(rates => sendResponse({ success: true, rates }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
  
  if (message.type === 'GET_RATES_GOOGLEFINANCE') {
    getCachedRates(GFINANCE_CACHE_KEY, 'google-finance')
      .then(rates => sendResponse({ success: true, rates }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
  
  if (message.type === 'REFRESH_RATES') {
    Promise.all([
      fetchAndCacheRates('myfin'),
      fetchAndCacheRates('google-finance')
    ])
      .then(() => getCachedRates(MYFIN_CACHE_KEY, 'myfin'))
      .then(rates => sendResponse({ success: true, rates }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

/**
 * Fetch and cache rates from provider
 */
async function fetchAndCacheRates(provider) {
  try {
    const rates = await getRates(provider);
    const cacheKey = provider === 'google-finance' ? GFINANCE_CACHE_KEY : MYFIN_CACHE_KEY;
    
    await chrome.storage.local.set({
      [cacheKey]: {
        ...rates,
        cachedAt: Date.now()
      }
    });
    
    console.log(`[RUB Converter] Cached ${provider} rates:`, rates);
    return rates;
  } catch (error) {
    console.error(`[RUB Converter] Failed to fetch ${provider} rates:`, error);
    throw error;
  }
}

/**
 * Get cached rates or fetch fresh if expired
 */
async function getCachedRates(cacheKey, provider) {
  const result = await chrome.storage.local.get(cacheKey);
  const cached = result[cacheKey];
  
  if (cached && (Date.now() - cached.cachedAt < CACHE_DURATION_MS)) {
    return cached;
  }
  
  // Cache expired or missing - fetch fresh
  return await fetchAndCacheRates(provider);
}
