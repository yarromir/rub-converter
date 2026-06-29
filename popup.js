document.addEventListener('DOMContentLoaded', () => {
  const rubToUsdEl = document.getElementById('rubToUsd');
  const rubToBynEl = document.getElementById('rubToByn');
  const usdToBynEl = document.getElementById('usdToByn');
  const timestampEl = document.getElementById('timestamp');
  const statusEl = document.getElementById('status');
  const statusText = document.getElementById('statusText');
  const statusDot = statusEl.querySelector('.dot');
  const sourceBadge = document.getElementById('sourceBadge');
  const refreshBtn = document.getElementById('refresh');

  function formatRate(value) {
    return value ? value.toFixed(4) : '...';
  }

  function formatTimestamp(timestamp) {
    if (!timestamp) return 'Unknown';
    const ago = Date.now() - timestamp;
    const minutes = Math.floor(ago / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return \`${minutes} min ago\`;
    const hours = Math.floor(minutes / 60);
    return \`${hours} hour${hours > 1 ? 's' : ''} ago\`;
  }

  async function loadRates() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_RATES' });
      if (response.success && response.rates) {
        const r = response.rates;
        
        rubToUsdEl.textContent = formatRate(r.rubToUsd);
        rubToBynEl.textContent = formatRate(r.rubToByn);
        usdToBynEl.textContent = formatRate(r.usdToByn);
        timestampEl.textContent = formatTimestamp(r.timestamp);
        
        // Source indicator
        const sourceMap = {
          'myfin': 'myfin.by',
          'google-finance': 'Google Finance',
          'fallback': 'Fallback'
        };
        sourceBadge.textContent = sourceMap[r.source] || r.source;
        
        // Status indicator
        if (r.source === 'fallback' || r.fetchError) {
          statusEl.className = 'status warning';
          statusDot.className = 'dot warn';
          statusText.textContent = r.fetchError 
            ? \`Warning: ${r.fetchError}\` 
            : 'Using fallback rates';
        } else {
          statusEl.className = 'status';
          statusDot.className = 'dot';
          statusText.textContent = 'Rates are up to date';
        }
      }
    } catch (error) {
      console.error('Failed to load rates:', error);
      statusEl.className = 'status warning';
      statusDot.className = 'dot err';
      statusText.textContent = 'Error loading rates';
    }
  }

  refreshBtn.addEventListener('click', async () => {
    refreshBtn.textContent = 'Refreshing...';
    refreshBtn.disabled = true;
    
    try {
      const response = await chrome.runtime.sendMessage({ type: 'REFRESH_RATES' });
      if (response.success) {
        await loadRates();
        statusText.textContent = 'Rates refreshed!';
      }
    } catch (error) {
      statusDot.className = 'dot err';
      statusText.textContent = 'Refresh failed';
    } finally {
      refreshBtn.textContent = 'Refresh Rates';
      refreshBtn.disabled = false;
    }
  });

  loadRates();
});
