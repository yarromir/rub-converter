// Shared conversion utilities - used by both content.js and selection-tooltip.js

// Currency patterns for RUB detection
// Improved: stricter grouping (3-digit groups), limited separators
const RUB_PATTERNS = [
  // ₽ symbol: 1000₽, 1 000₽, 1,000₽
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0]\d{3})*|\d+)(?:[.,]\d{1,2})?)\s*₽/g,
  
  // руб/рубл: 1000 руб, 1,000.50 рубля
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0]\d{3})*|\d+)(?:[.,]\d{1,2})?)\s*(?:руб(?:л(?:я|ей|ь)?)?.?)/gi,
  
  // р.: 1000 р., 1 000 р.
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0]\d{3})*|\d+)(?:[.,]\d{1,2})?)\s*р\./gi,
  
  // RUB: 1,000 RUB, 1000RUB
  /(?:^|[^\d.,])((?:\d{1,3}(?:[,\s\u00A0]\d{3})*|\d+)(?:\.\d{1,2})?)\s*RUB/gi,
  
  // р (without dot, strict context): только после пробела, до границы/пробела
  /(?:^|[\s])((?:\d{1,3}(?:[\s\u00A0]\d{3})*|\d+)(?:[.,]\d{1,2})?)\s*р(?=\s|$|[^\w.])/gi
];

const MIN_PRICE = 0.01;
const MAX_PRICE = 1000000000; // 1 billion

/**
 * Parse amount from string (handles Russian number format)
 * Rules:
 * - Space/NBSP as thousand separator: "1 000" → 1000
 * - Comma with 1-2 digits after: "1,50" → 1.50 (decimal)
 * - Comma with 3+ digits or at end: "1,500" → 1500 (thousand sep)
 * - Period always decimal: "1.50" → 1.50
 */
function parseAmount(str) {
  let clean = str.trim();
  
  // Remove spaces/NBSP (thousand separators)
  clean = clean.replace(/[\s\u00A0]/g, '');
  
  // Handle comma ambiguity
  const commaMatch = clean.match(/,(\d+)$/);
  if (commaMatch) {
    const afterComma = commaMatch[1];
    if (afterComma.length <= 2) {
      // "1,50" or "1,5" → decimal (cents)
      clean = clean.replace(',', '.');
    } else {
      // "1,500" → thousand separator, remove
      clean = clean.replace(/,/g, '');
    }
  } else {
    // Comma in middle: "1,000,000" → remove all
    clean = clean.replace(/,/g, '');
  }
  
  const num = parseFloat(clean);
  if (isNaN(num) || num < MIN_PRICE || num > MAX_PRICE) return null;
  return num;
}

/**
 * Format price with locale-aware display
 */
function formatPrice(amount, currency) {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
  
  const symbols = { USD: '$', BYN: 'Br', RUB: '₽' };
  return `${symbols[currency] || currency} ${formatted}`;
}

/**
 * Find first RUB amount in text
 * Returns: { amount: number, match: string } | null
 */
function findRubAmount(text) {
  for (const pattern of RUB_PATTERNS) {
    pattern.lastIndex = 0; // reset regex
    const match = pattern.exec(text);
    if (match) {
      const amount = parseAmount(match[1]);
      if (amount !== null) {
        return { amount, match: match[0].trim() };
      }
    }
  }
  return null;
}

// Export for use in content scripts
if (typeof window !== 'undefined') {
  window.RubConverter = {
    RUB_PATTERNS,
    parseAmount,
    formatPrice,
    findRubAmount,
    MIN_PRICE,
    MAX_PRICE
  };
}
