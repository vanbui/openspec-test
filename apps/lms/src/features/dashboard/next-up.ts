import type { Announcement } from '@/features/announcements/announcement-service';
import { dayMs } from '@/lib/format';

/** A plain model: no announcement body enters Home (P13-03). */
export type NewsItem = { key: string; title: string; href: string; context: string; posted: string };
export const ANNOUNCEMENT_WINDOW_DAYS = 7;
export const NEWS_LIMIT = 3;

const time = (value: string | undefined) => { const parsed = value ? Date.parse(value) : Number.NaN; return Number.isFinite(parsed) ? parsed : undefined; };

/**
 * Home's News (P18-11): announcements that started in the last seven days and have not ended, newest first, in their
 * own section so work never crowds them out (LUAT-031). An announcement shared by two classes is listed once.
 */
export function selectNews(groups: readonly { classId: string; classTitle: string; rows: readonly Announcement[] }[], now: Date): NewsItem[] {
  const at = now.getTime();
  const seen = new Map<string, NewsItem & { at: number }>();
  for (const group of groups) for (const row of group.rows) {
    const start = time(row.startDate), end = time(row.endDate);
    if (start === undefined || start > at || at - start > ANNOUNCEMENT_WINDOW_DAYS * dayMs || (end !== undefined && end < at) || seen.has(row.documentId)) continue;
    seen.set(row.documentId, { key: `announcement:${row.documentId}`, title: row.title?.trim() || 'Announcement',
      href: `/announcements/${row.documentId}?classId=${group.classId}`, context: group.classTitle, posted: row.startDate!, at: start });
  }
  return [...seen.values()].sort((a, b) => b.at - a.at || a.title.localeCompare(b.title, 'en-AU')).map(({ at: _at, ...item }) => item);
}
