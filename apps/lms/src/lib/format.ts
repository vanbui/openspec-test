/** "45 s", "10 min", "1 h 30 min" (P13-10). Undefined, negative or non-finite input has no text. */
export function formatDuration(seconds: number | undefined | null): string | undefined {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) return undefined;
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export const CENTRE_TIME_ZONE = 'Australia/Sydney';
const parts = { dateStyle: 'medium', timeStyle: 'short', timeZone: CENTRE_TIME_ZONE } as const;

/** Accept only real calendar days; never infer a device time zone. */
function calendarDay(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : undefined;
}
function instant(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !calendarDay(value.slice(0, 10))) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}
export function centreDateText(value: string | null | undefined): string | undefined {
  const date = value ? instant(value) : undefined;
  return date ? new Intl.DateTimeFormat('en-AU', parts).format(date) : undefined;
}
/** Calendar strings retain their authored day; instants deliberately presented as dates use the centre day. */
export function calendarDateText(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const day = calendarDay(value);
  const date = day ?? instant(value);
  return date ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: day ? 'UTC' : CENTRE_TIME_ZONE }).format(date) : undefined;
}
export const dayMs = 24 * 60 * 60 * 1000;
