export const USD_TO_NGN = 1600;

export const usdToNaira = (usd: number) => Math.round((usd || 0) * USD_TO_NGN);

export const formatNaira = (amount: number) => `₦${Math.round(amount).toLocaleString('en-NG')}`;

export const formatUSD = (amount: number) =>
  `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const coursePriceLabel = (usd: number) => (usd > 0 ? formatNaira(usdToNaira(usd)) : 'Free');

export function initialsOf(name?: string | null) {
  const parts = (name ?? '').trim().split(/[\s@._-]+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

export const shortAddress = (address?: string | null) =>
  address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';

export function formatDate(value: number | string | Date, withYear = true) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

export function relativeTime(value: number | string | Date) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(then, new Date(then).getFullYear() !== new Date().getFullYear());
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;

export const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] || '';

export const XP_PER_LEVEL = 500;

export function levelFromXp(xp = 0) {
  const level = Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1;
  const into = Math.max(0, xp) % XP_PER_LEVEL;
  return { level, into, toNext: XP_PER_LEVEL - into, pct: (into / XP_PER_LEVEL) * 100 };
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
