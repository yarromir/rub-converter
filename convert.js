// Shared conversion utilities - used by both content.js and selection-tooltip.js
// v2.1 - handles dot AND space as thousands separators (e.g. "170.000 руб" = 170000)

// Currency patterns. Thousands groups may be separated by space, nbsp, dot OR comma.
// Decimal part is an optional trailing [.,] + 1-2 digits.
const RUB_PATTERNS = [
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*₽/g,
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*(?:руб(?:л(?:я|ей|ь)?)?\.?)/gi,
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*р\./gi,
  /(?:^|[^\d.,])((?:\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*RUB/gi,
  /(?:^|[\s])((?:\d{1,3}(?:[\s\u00A0.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*р(?=\s|$|[^\w.])/gi
];

const MIN_PRICE = 0.01;
const MAX_PRICE = 1000000000;

// Parse a numeric string that may use space/dot/comma as thousands separators
// and dot/comma as a decimal separator. Rule based on the LAST separator:
//   - exactly 3 digits after it  -> thousands separator (e.g. "170.000" = 170000)
//   - 1 or 2 digits after it     -> decimal separator   (e.g. "170,50"  = 170.5)
function parseAmount(str) {
  let clean = String(str).trim().replace(/[\s\u00A0]/g, '');
  if (!/\d/.test(clean)) return null;

  const lastDot = clean.lastIndexOf('.');
  const lastComma = clean.lastIndexOf(',');
  const lastSep = Math.max(lastDot, lastComma);

  let num;
  if (lastSep === -1) {
    num = parseFloat(clean);
  } else {
    const after = clean.length - lastSep - 1;
    if (after <= 2) {
      // decimal separator: strip all other separators, use last as decimal point
      const intPart = clean.slice(0, lastSep).replace(/[.,]/g, '');
      const decPart = clean.slice(lastSep + 1);
      num = parseFloat(intPart + '.' + decPart);
    } else {
      // 3+ digits after last separator -> all separators are thousands
      num = parseFloat(clean.replace(/[.,]/g, ''));
    }
  }

  if (isNaN(num) || num < MIN_PRICE || num > MAX_PRICE) return null;
  return num;
}

function formatPrice(amount, currency) {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);

  const symbols = { USD: '$', BYN: 'Br', RUB: '₽' };
  return (symbols[currency] || currency) + ' ' + formatted;
}

function findRubAmount(text) {
  for (const pattern of RUB_PATTERNS) {
    pattern.lastIndex = 0;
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
