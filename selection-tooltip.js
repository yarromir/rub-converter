// Selection Tooltip - shows RUB conversion when user selects text
// Rates come from background.js (exchangerate-api). Uses shared convert.js.

(function() {
  'use strict';

  if (window.__RUB_TOOLTIP_LOADED__) return;
  window.__RUB_TOOLTIP_LOADED__ = true;

  if (!window.RubConverter) {
    console.warn('[RUB Tooltip] convert.js not loaded');
    return;
  }
  const { findRubAmount, formatPrice } = window.RubConverter;

  let tooltip = null;
  let rates = null;
  let debounceTimer = null;
  let shadowRoot = null;

  const DEBOUNCE_MS = 200;
  const SKIP_ELEMENTS = new Set(['INPUT', 'TEXTAREA']);

  const SOURCE_LABELS = {
    'exchangerate-api': 'exchangerate-api',
    'fallback': 'Резервный курс'
  };

  function createTooltip() {
    const container = document.createElement('div');
    container.id = 'rub-selection-tooltip-host';
    container.style.cssText = 'position: absolute; z-index: 2147483647; pointer-events: none;';

    shadowRoot = container.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = [
      ':host { all: initial; }',
      '#tooltip { background:#1a1a1a; color:#fff; padding:10px 14px; border-radius:8px;',
      "  font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;",
      '  font-size:13px; line-height:1.5; box-shadow:0 4px 12px rgba(0,0,0,0.3);',
      '  max-width:280px; pointer-events:auto; }',
      '.amount { font-weight:600; color:#4CAF50; margin-bottom:6px; }',
      '.conversions { display:flex; flex-direction:column; gap:4px; }',
      '.conversion-row { display:flex; justify-content:space-between; align-items:center; gap:12px; }',
      '.currency { font-weight:500; color:#90CAF9; }',
      '.value { font-weight:600; }',
      '.meta { margin-top:8px; padding-top:8px; border-top:1px solid #333;',
      '  font-size:11px; color:#888; display:flex; justify-content:space-between; }',
      '@media (prefers-color-scheme: light) {',
      '  #tooltip { background:#fff; color:#1a1a1a; box-shadow:0 4px 12px rgba(0,0,0,0.15); }',
      '  .meta { border-top-color:#e0e0e0; } }'
    ].join('\n');

    const tooltipDiv = document.createElement('div');
    tooltipDiv.id = 'tooltip';

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(tooltipDiv);
    document.body.appendChild(container);
    tooltip = container;

    return tooltipDiv;
  }

  function positionTooltip(range) {
    if (!tooltip) return;
    const rect = range.getBoundingClientRect();
    const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
    const scrollY = window.pageYOffset || document.documentElement.scrollTop;

    const tooltipWidth = 280;
    const tooltipHeight = 120;
    const gap = 8;

    let left = rect.left + scrollX + (rect.width / 2) - (tooltipWidth / 2);
    let top = rect.bottom + scrollY + gap;

    if (left < scrollX + 10) left = scrollX + 10;
    if (left + tooltipWidth > scrollX + window.innerWidth - 10) {
      left = scrollX + window.innerWidth - tooltipWidth - 10;
    }
    if (top + tooltipHeight > scrollY + window.innerHeight - 10) {
      top = rect.top + scrollY - tooltipHeight - gap;
    }

    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
  }

  function showTooltip(selection) {
    const text = selection.toString().trim();
    if (!text) return hideTooltip();

    const result = findRubAmount(text);
    if (!result) return hideTooltip();

    const tooltipContent = tooltip ? shadowRoot.querySelector('#tooltip') : createTooltip();

    if (!rates || !rates.rubToUsd) {
      tooltipContent.innerHTML =
        '<div class="amount">' + result.match + '</div>' +
        '<div style="color:#888;">Загрузка курса...</div>';
      positionTooltip(selection.getRangeAt(0));
      tooltip.style.display = 'block';
      loadRates();
      return;
    }

    const usd = result.amount * rates.rubToUsd;
    const byn = result.amount * rates.rubToByn;
    const sourceLabel = SOURCE_LABELS[rates.source] || rates.source || '';
    const timeAgo = rates.timestamp ? formatTimeAgo(Date.now() - rates.timestamp) : '';

    tooltipContent.innerHTML =
      '<div class="amount">' + result.match + '</div>' +
      '<div class="conversions">' +
        '<div class="conversion-row"><span class="currency">USD</span>' +
          '<span class="value">' + formatPrice(usd, 'USD') + '</span></div>' +
        '<div class="conversion-row"><span class="currency">BYN</span>' +
          '<span class="value">' + formatPrice(byn, 'BYN') + '</span></div>' +
      '</div>' +
      '<div class="meta"><span>' + sourceLabel + '</span><span>' + timeAgo + '</span></div>';

    positionTooltip(selection.getRangeAt(0));
    tooltip.style.display = 'block';
  }

  function hideTooltip() {
    if (tooltip) tooltip.style.display = 'none';
  }

  function formatTimeAgo(ms) {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return 'только что';
    if (minutes < 60) return minutes + ' мин назад';
    const hours = Math.floor(minutes / 60);
    return hours + ' ч назад';
  }

  function handleSelection() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function() {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return hideTooltip();
      }
      const focusNode = selection.focusNode;
      if (focusNode && focusNode.nodeType === Node.ELEMENT_NODE) {
        if (SKIP_ELEMENTS.has(focusNode.tagName)) return hideTooltip();
      } else if (focusNode && focusNode.parentElement) {
        if (SKIP_ELEMENTS.has(focusNode.parentElement.tagName)) return hideTooltip();
        if (focusNode.parentElement.isContentEditable) return hideTooltip();
      }
      showTooltip(selection);
    }, DEBOUNCE_MS);
  }

  function loadRates() {
    try {
      chrome.runtime.sendMessage({ type: 'GET_RATES' }, function(response) {
        if (chrome.runtime.lastError) {
          console.warn('[RUB Tooltip]', chrome.runtime.lastError.message);
          return;
        }
        if (response && response.success) {
          rates = response.rates;
        }
      });
    } catch (error) {
      console.warn('[RUB Tooltip] Failed to load rates:', error.message);
    }
  }

  function init() {
    loadRates();
    document.addEventListener('mouseup', handleSelection);
    document.addEventListener('selectionchange', handleSelection);
    document.addEventListener('scroll', hideTooltip, true);
    document.addEventListener('mousedown', function(e) {
      if (tooltip && !tooltip.contains(e.target)) hideTooltip();
    });
    setInterval(loadRates, 5 * 60 * 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
