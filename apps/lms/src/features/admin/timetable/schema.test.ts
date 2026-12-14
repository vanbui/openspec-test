import { expect, it } from 'vitest';
import { generateSchema, changeSchema, cancelSchema } from './schema';
const common = { requestId: '11111111-1111-4111-8111-111111111111', expectedUpdatedAt: '2026-01-01T00:00:00.000Z', reason: 'Reviewed' };
const generate = { ...common, classId: 'a'.repeat(24), weekday: 1, startTime: '09:00', durationMinutes: 60, campusId: 'b'.repeat(24), room: 'A' };
it.each([1, 480])('accepts duration boundary %s and rejects malformed generation fields', durationMinutes => {
  expect(generateSchema.safeParse({ ...generate, durationMinutes }).success).toBe(true);
  for (const patch of [{ durationMinutes: 0 }, { durationMinutes: 481 }, { durationMinutes: 1.5 }, { weekday: 0 }, { weekday: 8 }, { startTime: '24:00' }, { classId: 'bad' }, { reason: '' }, { reason: 'x'.repeat(501) }, { room: '' }, { room: 'x'.repeat(101) }, { extra: true }]) expect(generateSchema.safeParse({ ...generate, ...patch }).success).toBe(false);
});
it('allows an HTTPS online location without campus but refuses HTTP and unbounded notes', () => {
  const { campusId: _campus, room: _room, ...online } = generate;
  expect(generateSchema.safeParse({ ...online, onlineLink: 'https://example.test/class' }).success).toBe(true);
  expect(generateSchema.safeParse({ ...online, onlineLink: 'http://example.test/class' }).success).toBe(false);
  const cancel = { ...common, sessionId: generate.classId, changeNote: 'Shown to class' };
  for (const patch of [{ changeNote: '' }, { changeNote: '   ' }, { changeNote: 'x'.repeat(201) }, { sessionId: '../bad' }, { expectedUpdatedAt: null }]) expect(cancelSchema.safeParse({ ...cancel, ...patch }).success).toBe(false);
  expect(changeSchema.safeParse({ ...cancel, onlineLink: 'https://example.test/class', startsAt: '2026-01-01T00:00:00Z', endsAt: '2026-01-01T08:01:00Z' }).success).toBe(false);
});
