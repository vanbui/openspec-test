import type { WorkKind, WorkStatus } from '@/components/page/work-list';
import { CENTRE_TIME_ZONE } from '@/lib/format';

/** One unfinished item, already joined to its verified class (or labelled as an entrance test). */
export type WorkEntry = {
  key: string; kind: Extract<WorkKind, 'homework' | 'test'>; documentId: string; title: string;
  context?: string; due?: string; statuses: WorkStatus[]; href?: string; actionLabel?: string; note?: string;
};
export type TodoBuckets = { overdue: WorkEntry[]; thisWeek: WorkEntry[]; later: WorkEntry[] };

const centreParts = new Intl.DateTimeFormat('en-AU', { timeZone: CENTRE_TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', weekday: 'short' });
function parts(at: number) {
  const values = Object.fromEntries(centreParts.formatToParts(new Date(at)).map(part => [part.type, part.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day), hour: Number(values.hour),
    minute: Number(values.minute), second: Number(values.second), weekday: String(values.weekday) };
}
/** The instant of 00:00 on a centre calendar day; correct across both daylight-saving transitions. */
export function centreMidnight(year: number, month: number, day: number): number {
  const wanted = Date.UTC(year, month - 1, day);
  let guess = wanted - 10 * 3_600_000;
  for (let pass = 0; pass < 3; pass++) {
    const seen = parts(guess);
    const local = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, seen.second);
    guess += wanted - local;
  }
  return guess;
}
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Next Monday 00:00 in the centre's time zone, as a calendar boundary (never seven fixed 24-hour periods). */
export function nextCentreMonday(now: Date): number {
  const today = parts(now.getTime());
  const index = weekdays.indexOf(today.weekday);
  const days = 7 - (index < 0 ? 0 : index);
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + days));
  return centreMidnight(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

const instant = (value: string | undefined) => {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};
const kindOrder: Record<WorkEntry['kind'], number> = { homework: 0, test: 1 };
/** Due ascending, undated last; ties by type then documentId, never shown in copy. */
export function workOrder(a: WorkEntry, b: WorkEntry): number {
  const left = instant(a.due) ?? Infinity, right = instant(b.due) ?? Infinity;
  return (left === right ? 0 : left < right ? -1 : 1) || kindOrder[a.kind] - kindOrder[b.kind] || (a.documentId < b.documentId ? -1 : a.documentId > b.documentId ? 1 : 0);
}

/**
 * R4, with one cutoff: Overdue is a known due instant strictly before now; This week is the rest due strictly before
 * next Monday 00:00 in the centre zone; Later is that boundary and after, then work with no due date.
 */
export function bucketWork(entries: readonly WorkEntry[], now: Date): TodoBuckets {
  const at = now.getTime(), monday = nextCentreMonday(now);
  const buckets: TodoBuckets = { overdue: [], thisWeek: [], later: [] };
  for (const entry of [...entries].sort(workOrder)) {
    const due = instant(entry.due);
    if (due !== undefined && due < at) buckets.overdue.push(entry);
    else if (due !== undefined && due < monday) buckets.thisWeek.push(entry);
    else buckets.later.push(entry);
  }
  return buckets;
}
