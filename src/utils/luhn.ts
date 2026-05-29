export function isValidLuhn(panDigits: string): boolean {
  const digits = panDigits.replace(/\D/g, '');
  if (digits.length < 12 || digits.length > 19) {
    return false;
  }
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function inferCardBrand(panDigits: string): string {
  const d = panDigits.replace(/\D/g, '');
  if (/^4/.test(d)) return 'visa';
  if (/^5[1-5]/.test(d)) return 'mastercard';
  if (/^3[47]/.test(d)) return 'amex';
  if (/^6(?:011|5)/.test(d)) return 'discover';
  return 'unknown';
}

export function maskPanDigits(panDigits: string): string {
  const d = panDigits.replace(/\D/g, '');
  if (d.length < 4) return '****';
  const last4 = d.slice(-4);
  const stars = '*'.repeat(Math.max(4, d.length - 4));
  return `${stars}${last4}`;
}
