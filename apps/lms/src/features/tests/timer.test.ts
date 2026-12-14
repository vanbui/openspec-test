import { expect, it } from 'vitest';
import { crossesWarning, effectiveRemainingSeconds, formatRemaining, LINK_SUBMIT_MARGIN_SECONDS, linkRemainingSeconds, remainingSeconds, warningText, warningThreshold } from './timer';
it('warns at min(5 minutes, a quarter of the duration), only when crossing it', () => {
  expect(warningThreshold(120)).toBe(30); expect(warningThreshold(600)).toBe(150); expect(warningThreshold(3600)).toBe(300); expect(warningThreshold(undefined)).toBe(300);
  expect(crossesWarning(undefined, 20, 30)).toBe(false); expect(crossesWarning(31, 30, 30)).toBe(true); expect(crossesWarning(30, 29, 30)).toBe(false); expect(crossesWarning(31, 0, 30)).toBe(false);
  expect(warningText(30)).toBe('30 seconds or less remaining.'); expect(warningText(150)).toBe('2 minutes 30 seconds or less remaining.'); expect(warningText(300)).toBe('Five minutes or less remaining.'); expect(warningText(60)).toBe('One minute or less remaining.');
});
const startedAt = '2026-11-13T09:00:00Z', start = Date.parse(startedAt);
const timing = { startedAt, durationSeconds: 600, elapsedSeconds: 30, receivedAt: start + 20_000 };
it('uses persisted elapsed as a floor and wall time passage through backgrounding', () => {
  expect(remainingSeconds(timing, timing.receivedAt)).toBe(570);
  expect(remainingSeconds(timing, timing.receivedAt + 300_000)).toBe(270);
  expect(remainingSeconds(timing, timing.receivedAt + 900_000)).toBe(0);
});
it('reload never replenishes duration and a returned expired attempt is immediately frozen', () => {
  expect(remainingSeconds({ ...timing, elapsedSeconds: 0, receivedAt: start + 450_000 }, start + 450_000)).toBe(150);
  expect(remainingSeconds({ ...timing, elapsedSeconds: 700 }, timing.receivedAt)).toBe(0);
  expect(remainingSeconds({ ...timing, receivedAt: start + 700_000 }, start + 700_000)).toBe(0);
});
it('unknown timing fails closed and dates in the future cannot exceed server duration', () => {
  expect(remainingSeconds({ ...timing, durationSeconds: undefined }, start)).toBe(0);
  expect(remainingSeconds({ ...timing, startedAt: 'bad' }, start)).toBe(0);
  expect(remainingSeconds({ ...timing, elapsedSeconds: 0 }, start - 1000)).toBe(580);
});
it('formats zero, minutes and hours without negative seconds', () => {
  expect([0, -1, 61, 3601].map(formatRemaining)).toEqual(['00:00', '00:00', '01:01', '1:00:01']);
});

it('link remaining time is measured on the server clock, so device skew cannot move it', () => {
  // Server now at receipt = startedAt + elapsedSeconds = 09:00:30; the link ends at 09:10:30.
  const link = { startedAt, elapsedSeconds: 30, linkExpiresAt: '2026-11-13T09:10:30Z' };
  for (const skew of [0, 3600_000, -3600_000]) {
    const receivedAt = start + 20_000 + skew;
    expect(linkRemainingSeconds({ ...link, receivedAt }, receivedAt)).toBe(600);
    expect(linkRemainingSeconds({ ...link, receivedAt }, receivedAt + 300_000)).toBe(300);
    expect(linkRemainingSeconds({ ...link, receivedAt }, receivedAt + 900_000)).toBe(0);
  }
  for (const broken of [{ ...link, linkExpiresAt: 'soon' }, { ...link, startedAt: 'x' }, { ...link, elapsedSeconds: -1 }, { ...link, elapsedSeconds: Number.NaN }]) {
    expect(linkRemainingSeconds({ ...broken, receivedAt: start }, start)).toBe(0);
  }
});
it('effective remaining time applies the submit margin and the smaller of duration and link', () => {
  const linkExpiresAt = '2026-11-13T09:10:30Z';
  expect(LINK_SUBMIT_MARGIN_SECONDS).toBe(60);
  const untimed = { startedAt, elapsedSeconds: 30, receivedAt: start + 20_000, linkExpiresAt };
  expect(effectiveRemainingSeconds(untimed, untimed.receivedAt)).toBe(540);
  expect(effectiveRemainingSeconds(untimed, untimed.receivedAt + 600_000)).toBe(0);
  expect(effectiveRemainingSeconds({ ...timing, linkExpiresAt }, timing.receivedAt)).toBe(540);
  expect(effectiveRemainingSeconds({ ...timing, durationSeconds: 120, linkExpiresAt }, timing.receivedAt)).toBe(90);
  for (const now of [timing.receivedAt, timing.receivedAt + 300_000]) expect(effectiveRemainingSeconds(timing, now)).toBe(remainingSeconds(timing, now));
});
