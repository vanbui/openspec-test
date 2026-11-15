import { expect, it } from 'vitest';
import { formatRemaining, remainingSeconds } from './timer';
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
