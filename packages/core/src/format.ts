/** Numeric display shared by browser views and sourced capability text. */
const MINUS = '−';
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function trimZero(value: number): string {
  const digits = value >= 100 ? 0 : 1;
  return value.toFixed(digits).replace(/\.0$/, '');
}

/** `123456789` cents → `$1.2M`; small amounts in whole dollars. */
export function compactCents(cents: number): string {
  const dollars = cents / 100;
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? MINUS : '';
  if (abs >= 1e9) return `${sign}$${trimZero(abs / 1e9)}B`;
  if (abs >= 1e6) return `${sign}$${trimZero(abs / 1e6)}M`;
  if (abs >= 1e3) return `${sign}$${trimZero(abs / 1e3)}K`;
  return `${sign}$${integer.format(Math.round(abs))}`;
}

/** Fraction `0.3412` → `34%`; small non-zero values read below the display precision. */
export function percent(share: number, digits = 0): string {
  const value = share * 100;
  const threshold = 10 ** -digits;
  if (value > 0 && value < threshold) return `<${threshold}%`;
  return `${value.toFixed(digits)}%`;
}

/** Signed score with a true minus sign: `-0.381` → `−0.381`, `0.42` → `+0.420`. */
export function signed(value: number, digits = 3): string {
  const fixed = Math.abs(value).toFixed(digits);
  if (Number(fixed) === 0) return fixed;
  return `${value < 0 ? MINUS : '+'}${fixed}`;
}

export function count(value: number): string {
  return integer.format(value).replace('-', MINUS);
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}
