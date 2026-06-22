document.addEventListener('DOMContentLoaded', () => {
  const rateUsd = document.getElementById('rate-usd');
  const rateByn = document.getElementById('rate-byn');
  const rateUsdbyn = document.getElementById('rate-usdbyn');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const timestamp = document.getElementById('timestamp');
  const refreshBtn = document.getElementById('refresh-btn');
  const exampleVal = document.getElementById('example-val');
  const ratesContainer = document.getElementById('rates-container');

  function displayRates(rates, cached) {
    if (!rates) return;
    ratesContainer.classList.remove('loading');

    const usd1000 = (1000 * rates.rubToUsd).toFixed(2);
    const byn1000 = (1000 * rates.rubToByn).toFixed(2);
    rateUsd.textContent = `$${usd1000}`;
    rateByn.textContent = `${byn1000} BYN`;
    rateUsdbyn.textContent = rates.usdToByn ? `${rates.usdToByn.toFixed(4)} BYN` : 'N/A';

    const ex1500usd = (1500 * rates.rubToUsd).toFixed(2);
    const ex1500byn = (1500 * rates.rubToByn).toFixed(2);
    exampleVal.textContent = `$${ex1500usd} / ${ex1500byn} BYN`;

    if (rates.fetchError && rates.source === 'fallback') {
      statusDot.className = 'dot warn';
      statusText.textContent = 'Резервный курс (нет связи)';
    } else {
      statusDot.className = 'dot ok';
      statusText.textContent = cached ? 'Кэшировано с myfin.by' : 'Актуальный курс (myfin.by)';
    }
  }

  function loadRates() {
    chrome.storage.local.get('exchange_rates', (data) => {
      const cached = data.exchange_rates;
      if (cached) {
        displayRates(cached.rates, true);
        const age = Date.now() - cached.timestamp;
        const mins = Math.floor(age / 60000);
        timestamp.textContent = mins < 1 ? 'Обновлено только что' : `Обновлено ${mins} мин. назад`;
      }
    });

    chrome.runtime.sendMessage({ type: 'GET_RATES' }, (response) => {
      if (chrome.runtime.lastError) {
        statusDot.className = 'dot err';
        statusText.textContent = 'Ошибка соединения';
        return;
      }
      if (response && response.success) {
        displayRates(response.rates, false);
        timestamp.textContent = 'Только что обновлено';
      }
    });
  }

  refreshBtn.addEventListener('click', () => {
    refreshBtn.disabled = true;
    refreshBtn.textContent = '⏳ Обновление...';
    statusDot.className = 'dot';
    statusText.textContent = 'Запрос к myfin.by...';

    chrome.runtime.sendMessage({ type: 'REFRESH_RATES' }, (response) => {
      refreshBtn.disabled = false;
      refreshBtn.textContent = '🔄 Обновить курс';
      if (response && response.success) {
        displayRates(response.rates, false);
        timestamp.textContent = 'Только что обновлено';
      } else {
        statusDot.className = 'dot err';
        statusText.textContent = 'Ошибка обновления';
      }
    });
  });

  loadRates();
});
