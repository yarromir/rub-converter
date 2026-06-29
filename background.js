// Background Service Worker - RUB Price Converter v2.1
// Uses exchangerate-api.com (free, no key, returns clean JSON)
// This actually works, unlike HTML scraping of Google Finance / myfin.by

const CACHE_KEY = 'exchange_rates';
const CACHE_DURATION_MS = 60 * 60 * 1000; // 1 hour
const API_URL = 'https://api.exchangerate-api.com/v4/latest/RUB';

// Fallback rates (updated 2026-06, only used if API is unreachable)
const FALLBACK = {
  rubToUsd: 0.0127,
  rubToByn: 0.0374,
  usdToByn: 2.94,
  source: 'fallback',
  timestamp: Date.now()
};

// ============================================================================
// FUNCTIONS (declared before listeners)
// ============================================================================

function buildFallback() {
  return {
    rubToUsd: FALLBACK.rubToUsd,
    rubToByn: FALLBACK.rubToByn,
    usdToByn: FALLBACK.usdToByn,
    source: 'fallback',
    timestamp: Date.now(),
    cachedAt: Date.now()
  };
}

function saveFallbackRates() {
  var rates = buildFallback();
  chrome.storage.local.set({ exchange_rates: rates }, function() {
    console.log('[RUB Converter] Fallback rates saved:', rates);
  });
}

function fetchRates() {
  console.log('[RUB Converter] Fetching from exchangerate-api.com...');

  fetch(API_URL)
    .then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function(data) {
      if (!data || !data.rates) throw new Error('No rates in response');

      var usd = data.rates.USD;
      var byn = data.rates.BYN;

      if (!usd || !byn || usd <= 0 || byn <= 0) {
        throw new Error('Invalid USD/BYN values');
      }

      var rates = {
        rubToUsd: usd,
        rubToByn: byn,
        usdToByn: byn / usd,
        source: 'exchangerate-api',
        timestamp: Date.now(),
        cachedAt: Date.now(),
        apiDate: data.date || null
      };

      chrome.storage.local.set({ exchange_rates: rates }, function() {
        console.log('[RUB Converter] ✅ Live rates saved:', rates);
      });
    })
    .catch(function(error) {
      console.warn('[RUB Converter] API fetch failed, keeping fallback:', error.message);
      // Ensure something is always cached
      chrome.storage.local.get(CACHE_KEY, function(result) {
        if (!result[CACHE_KEY]) saveFallbackRates();
      });
    });
}

function respondWithRates(sendResponse) {
  chrome.storage.local.get(CACHE_KEY, function(result) {
    var cached = result[CACHE_KEY];
    if (cached) {
      sendResponse({ success: true, rates: cached });
    } else {
      sendResponse({ success: true, rates: buildFallback() });
    }
  });
}

// ============================================================================
// LISTENERS (at the bottom)
// ============================================================================

chrome.runtime.onInstalled.addListener(function() {
  console.log('[RUB Converter] Extension installed');
  saveFallbackRates();
  chrome.alarms.create('refresh-rates', { periodInMinutes: 60 });
  setTimeout(fetchRates, 500);
});

chrome.runtime.onStartup.addListener(function() {
  console.log('[RUB Converter] Browser startup');
  fetchRates();
});

chrome.alarms.onAlarm.addListener(function(alarm) {
  if (alarm.name === 'refresh-rates') {
    fetchRates();
  }
});

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  console.log('[RUB Converter] Message:', message.type);

  // All rate requests answered the same way (single source now)
  if (message.type === 'GET_RATES' ||
      message.type === 'GET_RATES_GOOGLEFINANCE') {
    respondWithRates(sendResponse);
    return true;
  }

  if (message.type === 'REFRESH_RATES') {
    fetchRates();
    respondWithRates(sendResponse);
    return true;
  }
});

console.log('[RUB Converter] Background loaded (exchangerate-api source)');
