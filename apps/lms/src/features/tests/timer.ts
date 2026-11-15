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
