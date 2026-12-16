/*
  en-AU formats in centre time (Australia/Sydney), as the product voice
  requires: 5 Dec 2026, 9:00 am · Saturday 5 December · 9:00–10:30 am.
*/

const TZ = 'Australia/Sydney';
const dateFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const longFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
const shortFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const weekdayFmt = new Intl.DateTimeFormat('en-AU', { weekday: 'long', timeZone: TZ });
const wkShortFmt = new Intl.DateTimeFormat('en-AU', { weekday: 'short', timeZone: TZ });
const keyFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ });

/** The mock's "now": fixed so every relative date in the demo reads the same. Saturday, Term 4 week 8. */
export const TODAY = new Date('2026-12-05T09:32:00+11:00');
export const NOW_ISO = TODAY.toISOString();

const clean = (s: string) => s.replace(/ | /g, ' ').toLowerCase();

export function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return dateFmt.format(new Date(iso));
}

/** 5 December 2026 */
export function fmtLong(iso?: string | null) {
  if (!iso) return '—';
  return longFmt.format(new Date(iso));
}

export function fmtShort(iso?: string | null) {
  if (!iso) return '—';
  return shortFmt.format(new Date(iso));
}

/** 9:00 am */
export function fmtTime(iso?: string | null) {
  if (!iso) return '—';
  return clean(timeFmt.format(new Date(iso)));
}

export function fmtDateTime(iso?: string | null) {
  if (!iso) return '—';
  return `${fmtDate(iso)}, ${fmtTime(iso)}`;
}

/** 9:00–10:30 am, or 11:30 am – 1:00 pm across noon */
export function fmtRange(start: string, end: string) {
  const a = fmtTime(start);
  const b = fmtTime(end);
  const [at, ap] = a.split(' ');
  const [bt, bp] = b.split(' ');
  return ap === bp ? `${at}–${bt} ${bp}` : `${a} – ${b}`;
}

/** Saturday 5 December */
export function fmtDay(iso: string) {
  return dayFmt.format(new Date(iso)).replace(',', '');
}

/** Saturday */
export function fmtWeekday(iso: string) {
  return weekdayFmt.format(new Date(iso));
}

/** Sat */
export function fmtWeekdayShort(iso: string) {
  return wkShortFmt.format(new Date(iso));
}

/** 45 s · 10 min · 1 h 30 min */
export function fmtDuration(sec?: number | null) {
  if (sec == null) return 'No time limit';
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** 12:04 for timers */
export function fmtClock(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** YYYY-MM-DD in centre time */
export function dayKey(iso: string | Date) {
  return keyFmt.format(typeof iso === 'string' ? new Date(iso) : iso);
}

export const TODAY_KEY = dayKey(TODAY);

export function daysFromToday(iso: string) {
  const a = Date.parse(`${dayKey(iso)}T00:00:00Z`);
  const b = Date.parse(`${TODAY_KEY}T00:00:00Z`);
  return Math.round((a - b) / 86400000);
}

/** Add days to a YYYY-MM-DD key */
export function addDays(key: string, n: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week holding this day key */
export function weekStart(key: string) {
  const d = new Date(`${key}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(key, -dow);
}

/** Noon in centre time on a day key, for formatting a bare day */
export function keyToIso(key: string) {
  return `${key}T12:00:00+11:00`;
}

/** "in 3 days", "2 days ago", "today" */
export function relDays(iso?: string | null) {
  if (!iso) return '';
  const n = daysFromToday(iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** "Due today, 6:00 pm" · "Due tomorrow" · "Due Wed 9 Dec" · "Due 2 days ago" */
export function dueLabel(iso: string) {
  const n = daysFromToday(iso);
  if (n === 0) return `Due today, ${fmtTime(iso)}`;
  if (n === 1) return `Due tomorrow, ${fmtTime(iso)}`;
  if (n > 1 && n < 7) return `Due ${fmtWeekdayShort(iso)} ${fmtShort(iso)}`;
  if (n < 0 && n > -7) return `Was due ${relDays(iso)}`;
  return `Due ${fmtDate(iso)}`;
}

/** "3 min ago" style for activity */
export function ago(iso: string) {
  const mins = Math.round((TODAY.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return fmtDate(iso);
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-AU')} ${n === 1 ? one : many}`;
}

export function isoDaysFromToday(n: number) {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + n);
  return d.toISOString();
}

/** Minutes between two instants */
export function minutesBetween(a: string | Date, b: string | Date) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

export function pct(n: number) {
  return `${Math.round(n * 100) / 100}%`;
}
