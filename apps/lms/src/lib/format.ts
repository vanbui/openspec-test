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

const parts = { dateStyle: 'medium', timeStyle: 'short' } as const;

/** The server-rendered text: UTC, labelled, so it is never mistaken for local time before hydration. */
export function utcDateText(iso: string): string | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${new Intl.DateTimeFormat('en-AU', { ...parts, timeZone: 'UTC' }).format(date)} UTC`;
}

/** The viewer's local time; `timeZone` is only for tests. */
export function localDateText(iso: string, timeZone?: string): string | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat('en-AU', { ...parts, ...(timeZone ? { timeZone } : {}) }).format(date);
}

export const dayMs = 24 * 60 * 60 * 1000;
