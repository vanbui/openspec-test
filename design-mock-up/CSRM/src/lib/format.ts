/* en-AU formats, as the product voice requires: 27 Sept 2026, 3:47 pm */

const dateFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit' });

/** The mock's "today": fixed so every relative date in the demo reads the same. */
export const TODAY = new Date('2026-12-05T09:30:00+11:00');

export function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return dateFmt.format(new Date(iso));
}

export function fmtShort(iso?: string | null) {
  if (!iso) return '—';
  return shortFmt.format(new Date(iso));
}

export function fmtDateTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${dateFmt.format(d)}, ${timeFmt.format(d).replace(' ', ' ').toLowerCase()}`;
}

export function daysFromToday(iso: string) {
  const d = new Date(iso);
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate());
  return Math.round((a - b) / 86400000);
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

/** "3 min ago" style for activity feeds */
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
