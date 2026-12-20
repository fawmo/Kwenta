import type { Language } from './types';

const MANILA_TZ = 'Asia/Manila';

const FIL_MONTHS = ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FIL_WEEKDAYS = ['Lin', 'Lun', 'Mar', 'Miy', 'Huw', 'Biy', 'Sab'];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function isValidDateKey(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getManilaDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDays(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDays(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function getDateRangeKeys(endDateKey: string, span: number): string[] {
  const keys: string[] = [];
  for (let i = span - 1; i >= 0; i--) {
    keys.push(addDays(endDateKey, -i));
  }
  return keys;
}

export function formatDateShort(dateKey: string, lang: Language, includeYear = false): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const months = lang === 'fil' ? FIL_MONTHS : EN_MONTHS;
  return includeYear ? `${months[m - 1]} ${d}, ${y}` : `${months[m - 1]} ${d}`;
}

export function formatDateWithWeekday(dateKey: string, lang: Language): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = lang === 'fil' ? FIL_WEEKDAYS : EN_WEEKDAYS;
  const months = lang === 'fil' ? FIL_MONTHS : EN_MONTHS;
  return `${weekdays[dt.getUTCDay()]}, ${months[m - 1]} ${d}`;
}

export function formatDateRange(startKey: string, endKey: string, lang: Language): string {
  if (startKey === endKey) {
    return formatDateShort(endKey, lang, true);
  }
  const [y1] = startKey.split('-');
  const [y2] = endKey.split('-');
  if (y1 === y2) {
    return `${formatDateShort(startKey, lang, false)} – ${formatDateShort(endKey, lang, true)}`;
  }
  return `${formatDateShort(startKey, lang, true)} – ${formatDateShort(endKey, lang, true)}`;
}

export function getDayOfMonth(dateKey: string): number {
  return Number(dateKey.split('-')[2] ?? '1');
}
