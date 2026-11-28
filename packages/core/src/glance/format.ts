import { count } from '../format';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** ISO date → `Oct 1, 2026` (UTC). */
export function longDate(iso: string): string {
  return dateFormat.format(new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso));
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

export function years(value: number): string {
  if (value < 1) return 'under a year';
  const whole = Math.floor(value);
  return `${count(whole)} ${whole === 1 ? 'year' : 'years'}`;
}
