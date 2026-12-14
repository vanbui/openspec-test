export type TestTiming = { durationSeconds?: number; startedAt: string; elapsedSeconds: number; receivedAt: number };
/** Persisted elapsed is a floor at admission; wall time continues through leave and backgrounding. */
export function remainingSeconds(timing: TestTiming, now: number): number {
  if (!Number.isFinite(now) || !Number.isFinite(timing.receivedAt) || !Number.isFinite(timing.elapsedSeconds) || !timing.durationSeconds || !Number.isFinite(Date.parse(timing.startedAt)) || timing.elapsedSeconds < 0) return 0;
  const elapsed = Math.max(timing.elapsedSeconds, (timing.receivedAt - Date.parse(timing.startedAt)) / 1000)
    + Math.max(0, now - timing.receivedAt) / 1000;
  return Math.max(0, Math.ceil(timing.durationSeconds - elapsed));
}
export function formatRemaining(seconds: number): string {
  const value = Math.max(0, Math.ceil(seconds));
  const part = (value: number) => String(value).padStart(2, '0');
  return value >= 3600 ? `${Math.floor(value / 3600)}:${part(Math.floor(value / 60) % 60)}:${part(value % 60)}` : `${part(Math.floor(value / 60))}:${part(value % 60)}`;
}

/** An exam-link admission must be submitted this long before its link's end, so the submit arrives while it is valid. */
export const LINK_SUBMIT_MARGIN_SECONDS = 60;
export type LinkTiming = TestTiming & { linkExpiresAt?: string };
/** Measured on the server clock: at receipt the server's now was startedAt plus elapsedSeconds, so device skew cannot move it. */
export function linkRemainingSeconds(timing: { linkExpiresAt?: string; startedAt: string; elapsedSeconds: number; receivedAt: number }, now: number): number {
  const end = Date.parse(timing.linkExpiresAt ?? ''), started = Date.parse(timing.startedAt);
  if (!Number.isFinite(end) || !Number.isFinite(started) || !Number.isFinite(timing.elapsedSeconds) || timing.elapsedSeconds < 0
    || !Number.isFinite(timing.receivedAt) || !Number.isFinite(now)) return 0;
  const serverNow = started + timing.elapsedSeconds * 1000 + Math.max(0, now - timing.receivedAt);
  return Math.max(0, Math.ceil((end - serverNow) / 1000));
}
/** Student admissions carry no link end and keep remainingSeconds exactly. */
export function effectiveRemainingSeconds(timing: LinkTiming, now: number): number {
  if (timing.linkExpiresAt === undefined) return remainingSeconds(timing, now);
  const link = Math.max(0, linkRemainingSeconds(timing, now) - LINK_SUBMIT_MARGIN_SECONDS);
  return timing.durationSeconds ? Math.min(remainingSeconds(timing, now), link) : link;
}

/** UI16-12 / P16-11: one warning at min(5 minutes, a quarter of the duration); a two-minute test warns at 30 seconds. */
export function warningThreshold(durationSeconds?: number): number {
  return durationSeconds && Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.min(300, Math.floor(durationSeconds / 4)) : 300;
}
/** True only when this tick crosses the threshold; a first reading already below it (a resume) never warns. */
export function crossesWarning(previous: number | undefined, next: number, threshold: number): boolean {
  return previous !== undefined && threshold > 0 && previous > threshold && next <= threshold && next > 0;
}
const words = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
export function warningText(threshold: number): string {
  const minutes = Math.floor(threshold / 60), seconds = threshold % 60;
  const minutePart = minutes ? `${minutes <= 5 && !seconds ? words[minutes] : minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : '';
  const secondPart = seconds ? `${seconds} ${seconds === 1 ? 'second' : 'seconds'}` : '';
  return `${[minutePart, secondPart].filter(Boolean).join(' ')} or less remaining.`;
}
