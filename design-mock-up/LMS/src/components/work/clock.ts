'use client';

/*
  "The timer keeps running if you leave": the store keeps an attempt's
  elapsed seconds, and this small record in the browser remembers the real
  time of the last save, so time spent away counts when the student comes
  back. If the store no longer matches the record (Reset demo), the record
  is ignored.
*/

type Rec = { elapsed: number; at: number };
const key = (id: string) => `lms-clock-${id}`;

export function readClock(id: string, storedElapsed: number): number {
  try {
    const raw = window.localStorage.getItem(key(id));
    if (!raw) return storedElapsed;
    const rec = JSON.parse(raw) as Rec;
    if (Math.abs(rec.elapsed - storedElapsed) > 1) {
      window.localStorage.removeItem(key(id));
      return storedElapsed;
    }
    return rec.elapsed + Math.max(0, (Date.now() - rec.at) / 1000);
  } catch {
    return storedElapsed;
  }
}

export function writeClock(id: string, elapsed: number) {
  try {
    window.localStorage.setItem(key(id), JSON.stringify({ elapsed: Math.round(elapsed), at: Date.now() }));
  } catch {
    /* storage blocked: the timer still runs while the page is open */
  }
}

export function clearClock(id: string) {
  try {
    window.localStorage.removeItem(key(id));
  } catch {
    /* ignore */
  }
}

/** One warning at five minutes, or a quarter of the time for short tests */
export const warnAtFor = (durationSec: number) => Math.min(300, Math.floor(durationSec / 4));

export function warnText(warnAt: number) {
  if (warnAt >= 60) {
    const m = Math.round(warnAt / 60);
    return `${m} ${m === 1 ? 'minute' : 'minutes'} or less left`;
  }
  return `${warnAt} seconds or less left`;
}
