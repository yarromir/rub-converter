// Content Script - finds RUB prices and adds inline conversion badges
// Now uses shared/convert.js utilities

(function() {
  'use strict';

  if (window.__RUB_CONVERTER_LOADED__) return;
  window.__RUB_CONVERTER_LOADED__ = true;

  let rates = null;
  let isProcessing = false;
  let observer = null;
  let processTimer = null;

  const BADGE_CLASS = 'rub-converter-badge';
  const PROCESSED_ATTR = 'data-rub-converted';
  
  // Use shared utilities
  const { RUB_PATTERNS, parseAmount, formatPrice } = window.RubConverter;

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 
    'EMBED', 'TEXTAREA', 'INPUT', 'SELECT', 'BUTTON'
  ]);

  // Inject styles
  function injectStyles() {
    if (document.getElementById('rub-converter-styles')) return;
    
    const style = document.createElement('style');
    style.id = 'rub-converter-styles';
    style.textContent = \`
      .${BADGE_CLASS} {
        display: inline-block;
        font-size: 0.78em;
        color: #2a7a2a;
        background: #e8f5e9;
        border: 1px solid #a5d6a7;
        border-radius: 3px;
        padding: 0px 4px;
        margin: 0 2px;
        white-space: nowrap;
        line-height: 1.4;
        vertical-align: middle;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      }
    \`;
    (document.head || document.documentElement).appendChild(style);
  }

  // Load rates from background
  async function loadRates() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_RATES' });
      if (response.success) {
        rates = response.rates;
        processDocument();
      }
    } catch (error) {
      console.error('[RUB Converter] Failed to load rates:', error);
    }
  }

  // Process text node
  function processTextNode(textNode) {
    const parent = textNode.parentElement;
    if (!parent) return false;
    if (SKIP_TAGS.has(parent.tagName)) return false;
    if (parent.classList?.contains(BADGE_CLASS)) return false;
    if (parent.getAttribute(PROCESSED_ATTR)) return false;

    const text = textNode.textContent;
    let hasMatches = false;
    const matches = [];

    for (const pattern of RUB_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const amount = parseAmount(match[1]);
        if (amount !== null) {
          matches.push({
            index: match.index,
            fullMatch: match[0],
            amount: amount
          });
          hasMatches = true;
        }
      }
    }

    if (!hasMatches) return false;

    // Sort by index and build new DOM
    matches.sort((a, b) => a.index - b.index);
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    for (const m of matches) {
      if (m.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, m.index)));
      }
      
      fragment.appendChild(document.createTextNode(m.fullMatch));
      
      const badge = document.createElement('span');
      badge.className = BADGE_CLASS;
      
      if (rates && rates.rubToUsd > 0) {
        const usd = m.amount * rates.rubToUsd;
        const byn = m.amount * rates.rubToByn;
        badge.textContent = \` ≈ ${formatPrice(usd, 'USD')} / ${formatPrice(byn, 'BYN')}\`;
      } else {
        badge.textContent = ' ≈ (loading...)';
      }
      
      fragment.appendChild(badge);
      lastIndex = m.index + m.fullMatch.length;
    }

    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    parent.replaceChild(fragment, textNode);
    parent.setAttribute(PROCESSED_ATTR, 'true');
    return true;
  }

  // Process DOM node
  function processNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return processTextNode(node);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (SKIP_TAGS.has(node.tagName)) return false;
    if (node.classList?.contains(BADGE_CLASS)) return false;

    let changed = false;
    const childNodes = Array.from(node.childNodes);
    for (const child of childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        changed = processTextNode(child) || changed;
      }
    }
    return changed;
  }

  // Process entire document
  function processDocument() {
    if (isProcessing || !rates) return;
    isProcessing = true;

    try {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
            if (parent.classList?.contains(BADGE_CLASS)) return NodeFilter.FILTER_REJECT;
            if (parent.getAttribute(PROCESSED_ATTR)) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );

      const textNodes = [];
      let node;
      while (node = walker.nextNode()) {
        textNodes.push(node);
      }

      textNodes.forEach(processTextNode);
    } finally {
      isProcessing = false;
    }
  }

  // Debounced processor
  function scheduleProcess() {
    if (processTimer) clearTimeout(processTimer);
    processTimer = setTimeout(() => {
      processDocument();
      processTimer = null;
    }, 500);
  }

  // Start MutationObserver
  function startObserver() {
    if (observer) return;

    observer = new MutationObserver((mutations) => {
      if (!rates) return;
      
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
            scheduleProcess();
            return;
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Initialize
  function init() {
    injectStyles();
    loadRates();
    
    if (document.body) {
      startObserver();
    } else {
      const bodyObserver = new MutationObserver(() => {
        if (document.body) {
          bodyObserver.disconnect();
          startObserver();
        }
      });
      bodyObserver.observe(document.documentElement, { childList: true });
    }

    // Listen for rate updates
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === 'RATES_UPDATED') {
        loadRates();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
