/**
 * Format integer pesewas as Ghanaian Cedi (GH₵).
 * Shows 2 decimal places only when the amount is not a whole cedi.
 */
export function formatCurrency(pesewas: number): string {
  const isNegative = pesewas < 0;
  const abs = Math.abs(Math.round(pesewas));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const prefix = isNegative ? '-GH₵' : 'GH₵';
  const wholeFormatted = whole.toLocaleString('en-US');

  if (rem === 0) {
    return `${prefix}${wholeFormatted}`;
  }
  const decimals = rem.toString().padStart(2, '0');
  return `${prefix}${wholeFormatted}.${decimals}`;
}

/**
 * Parse a user-entered cedi string (e.g., "5", "5.50", "1,200.25") into integer pesewas.
 * Returns null if invalid, zero/negative (unless allowZero is true), or > 2 decimals.
 */
export function parseCurrencyToPesewas(
  input: string,
  options: { allowZero?: boolean } = {}
): number | null {
  const cleaned = input.trim().replace(/,/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  const pesewas = Math.round(value * 100);
  if (options.allowZero ? pesewas < 0 : pesewas <= 0) {
    return null;
  }
  return pesewas;
}

/**
 * Format pesewas into a plain input string suitable for TextInput prefill.
 */
export function pesewasToInputString(pesewas: number): string {
  const whole = Math.floor(pesewas / 100);
  const rem = pesewas % 100;
  if (rem === 0) return String(whole);
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}
