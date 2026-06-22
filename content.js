// Content Script - RUB Price Converter
// Finds RUB prices on pages and adds USD/BYN conversions

(function() {
  'use strict';

  // Prevent double-injection
  if (window.__RUB_CONVERTER_LOADED__) return;
  window.__RUB_CONVERTER_LOADED__ = true;

  let rates = null;
  let isProcessing = false;
  let observer = null;
  let processTimer = null;

  // CSS class for our injected elements
  const BADGE_CLASS = 'rub-converter-badge';
  const PROCESSED_ATTR = 'data-rub-converted';

  // Regex patterns for RUB prices
  // Matches: 1000₽ / 1 000 ₽ / 1000 руб / 1000р / 1,000 RUB / 1 000.50 руб
  const RUB_PATTERNS = [
    // With ₽ symbol
    /(?<![\w$€£¥₴₸])([\d\s\u00A0]+(?:[.,]\d{1,2})?)[\s\u00A0]*₽(?![\w])/g,
    // With руб / рублей / рубля
    /(?<![\w$€£¥₴₸])([\d\s\u00A0]+(?:[.,]\d{1,2})?)[\s\u00A0]*(?:руб(?:лей|ля|ль|л)?)\.?(?![\w])/gi,
    // With р. at end (with period)
    /(?<![\w$€£¥₴₸])([\d\s\u00A0]+(?:[.,]\d{1,2})?)[\s\u00A0]*р\.(?![\w])/g,
    // With RUB (latin)
    /(?<![\w$€£¥₴₸])([\d\s\u00A0]+(?:[.,]\d{1,2})?)[\s\u00A0]*RUB(?![\w])/g,
    // RUB prefix
    /(?<![\w$€£¥₴₸])RUB[\s\u00A0]*([\d\s\u00A0]+(?:[.,]\d{1,2})?)(?![\d])/g,
  ];

  // Tags to skip during processing
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'INPUT', 'SELECT', 'BUTTON', 'HEAD', 'META', 'LINK']);

  // Maximum price to convert (avoid converting large non-price numbers)
  const MAX_PRICE = 10_000_000;
  const MIN_PRICE = 1;

  function parseAmount(str) {
    if (!str) return null;
    // Remove spaces, non-breaking spaces, and normalize decimal separator
    let clean = str.replace(/[\s\u00A0]/g, '');
    // Handle both comma and dot as decimal separators
    // If there's a comma followed by exactly 2 digits at the end, treat as decimal
    if (/,\d{2}$/.test(clean)) {
      clean = clean.replace(',', '.');
    } else {
      // Otherwise remove commas (thousands separators)
      clean = clean.replace(/,/g, '');
    }
    const num = parseFloat(clean);
    if (isNaN(num) || num < MIN_PRICE || num > MAX_PRICE) return null;
    return num;
  }

  function formatUSD(amount) {
    if (amount < 0.01) return '<$0.01';
    if (amount >= 1000) return '$' + amount.toLocaleString('en-US', { maximumFractionDigits: 0 });
    return '$' + amount.toFixed(2);
  }

  function formatBYN(amount) {
    if (amount < 0.01) return '<0.01 BYN';
    if (amount >= 1000) return amount.toLocaleString('ru-BY', { maximumFractionDigits: 0 }) + ' BYN';
    return amount.toFixed(2) + ' BYN';
  }

  function createBadge(rubAmount, usdAmount, bynAmount) {
    const badge = document.createElement('span');
    badge.className = BADGE_CLASS;
    badge.setAttribute('title', `Курс: $1 = ${rates.usdToByn} BYN | Источник: ${rates.source}`);
    badge.textContent = `≈ ${formatUSD(usdAmount)} / ${formatBYN(bynAmount)}`;
    return badge;
  }

  function injectStyles() {
    if (document.getElementById('rub-converter-styles')) return;
    const style = document.createElement('style');
    style.id = 'rub-converter-styles';
    style.textContent = `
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
        font-weight: 500;
        cursor: default;
        user-select: none;
        pointer-events: auto;
      }
      .${BADGE_CLASS}:hover {
        background: #c8e6c9;
        border-color: #81c784;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function processTextNode(textNode) {
    const parent = textNode.parentElement;
    if (!parent) return false;
    if (SKIP_TAGS.has(parent.tagName)) return false;
    if (parent.classList && parent.classList.contains(BADGE_CLASS)) return false;
    if (parent.getAttribute(PROCESSED_ATTR)) return false;

    const text = textNode.textContent;
    if (!text || text.trim().length === 0) return false;

    // Quick check - does this text contain any RUB indicators?
    if (!/[₽р]|руб|RUB/i.test(text)) return false;

    let matched = false;

    // Try each pattern
    for (const pattern of RUB_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const amountStr = match[1] || match[2];
        const amount = parseAmount(amountStr);
        if (!amount) continue;
        matched = true;
      }
      if (matched) break;
    }

    if (!matched) return false;

    // We found a price - now we need to replace the text node with mixed content
    // Create a document fragment with the converted price inline
    const fragment = document.createDocumentFragment();
    let remaining = text;
    let lastIndex = 0;
    let foundMatch = false;

    // Combine all patterns, find all matches
    const allMatches = [];
    for (const pattern of RUB_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const amountStr = match[1] || match[2];
        const amount = parseAmount(amountStr);
        if (!amount) continue;
        allMatches.push({
          index: match.index,
          length: match[0].length,
          amount,
          fullMatch: match[0]
        });
      }
    }

    if (allMatches.length === 0) return false;

    // Sort by index, deduplicate overlapping matches
    allMatches.sort((a, b) => a.index - b.index);
    const dedupedMatches = [];
    let lastEnd = -1;
    for (const m of allMatches) {
      if (m.index >= lastEnd) {
        dedupedMatches.push(m);
        lastEnd = m.index + m.length;
      }
    }

    for (const m of dedupedMatches) {
      // Text before match
      if (m.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, m.index)));
      }
      // Original price text
      fragment.appendChild(document.createTextNode(m.fullMatch));
      // Conversion badge
      const usdAmount = m.amount * rates.rubToUsd;
      const bynAmount = m.amount * rates.rubToByn;
      const badge = createBadge(m.amount, usdAmount, bynAmount);
      fragment.appendChild(badge);
      lastIndex = m.index + m.length;
      foundMatch = true;
    }

    if (!foundMatch) return false;

    // Remaining text
    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    // Mark parent as processed to avoid re-processing
    parent.setAttribute(PROCESSED_ATTR, '1');
    parent.replaceChild(fragment, textNode);
    return true;
  }

  function processNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return processTextNode(node);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (SKIP_TAGS.has(node.tagName)) return false;
    if (node.classList && node.classList.contains(BADGE_CLASS)) return false;

    let changed = false;
    // Process child text nodes
    const childNodes = Array.from(node.childNodes);
    for (const child of childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (processTextNode(child)) changed = true;
      }
    }
    return changed;
  }

  function processPage() {
    if (!rates || isProcessing) return;
    isProcessing = true;
    try {
      injectStyles();
      // Walk the DOM tree
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
            if (parent.classList && parent.classList.contains(BADGE_CLASS)) return NodeFilter.FILTER_REJECT;
            if (parent.getAttribute(PROCESSED_ATTR)) return NodeFilter.FILTER_SKIP;
            if (!node.textContent || !/[₽р]|руб|RUB/i.test(node.textContent)) return NodeFilter.FILTER_SKIP;
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );

      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        textNodes.push(node);
      }

      for (const textNode of textNodes) {
        processTextNode(textNode);
      }
    } finally {
      isProcessing = false;
    }
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver((mutations) => {
      let hasRelevantChange = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
              hasRelevantChange = true;
              break;
            }
          }
        }
        if (hasRelevantChange) break;
      }
      if (hasRelevantChange && rates) {
        clearTimeout(processTimer);
        processTimer = setTimeout(processPage, 500);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  function init() {
    // Request rates from background
    chrome.runtime.sendMessage({ type: 'GET_RATES' }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn('[RUB Converter] Could not get rates:', chrome.runtime.lastError);
        return;
      }
      if (response && response.success && response.rates) {
        rates = response.rates;
        processPage();
        startObserver();
      }
    });
  }

  // Start when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
