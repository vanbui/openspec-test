import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createAdminTimetableService } from './service';
import { timetableCapability, parseTimetableQuery, rangeSchema, changeSchema, rollCapability } from './schema';
const id = 'a'.repeat(24), campusId = 'b'.repeat(24), sessionId = 'c'.repeat(24);
const version = '2026-12-09T00:00:00.000Z';
const common = { requestId: '11111111-1111-4111-8111-111111111111', expectedUpdatedAt: version, reason: 'Reviewed change.' };
export const session = { updatedAt: '2026-12-09T03:00:00.000Z', documentId: sessionId, class: { documentId: id, name: 'Mathematics', subjectLevelName: null }, startsAt: '2026-12-08T22:00:00.000Z', endsAt: '2026-12-08T23:00:00.000Z', status: 'SCHEDULED' as const, kind: 'REGULAR' as const, campus: { documentId: campusId, name: 'Campus' }, room: null, onlineLink: null, originalStartsAt: null, makeUpForStartsAt: null, changeNote: null };
let requests: Request[], reply: () => Response;
const caps = ['read', 'generate', 'cancel', 'move', 'make-up'].map(kind => timetableCapability(kind as Parameters<typeof timetableCapability>[0])).concat([rollCapability('read'), rollCapability('correct')]);
const access = { displayName: 'Admin', functions: [{ name: 'Timetable', menuPath: 'Admin:Timetable' }], operations: caps.map(cap => cap.operation) };
const service = (operations = access.operations) => createAdminTimetableService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer test' }), fetch: async request => { requests.push(request); return reply(); } }, async () => ({ status: 'available', access: { ...access, operations } }));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => { requests = []; reply = () => json({ data: { sessions: [session] } }); });
describe('Admin timetable typed transport', () => {
  it('uses only the Admin range read with both filters and the data.sessions envelope', async () => {
    expect(await service().sessions({ from: '2026-12-07', to: '2026-12-13', classId: id, campusId })).toEqual({ status: 'available', data: [session] });
    expect(requests[0]!.url).toBe(`https://strapi.test/api/v1/lms/admin/sessions?from=2026-12-07&to=2026-12-13&classId=${id}&campusId=${campusId}`);
  });
  it.each(['cancel', 'move', 'make-up'] as const)('binds %s to the loaded session version, preserving the reviewed snapshot', async kind => {
    const api = service();
    const loaded = await api.sessions({ from: '2026-12-07', to: '2026-12-13' });
    if (loaded.status !== 'available') throw new Error('Expected available session');
    const ownSession = loaded.data[0]!;
    reply = () => json({ data: { ...session, ...(kind === 'make-up' ? { documentId: 'd'.repeat(24) } : {}) } });
    const input = { ...common, expectedUpdatedAt: '2026-01-01T00:00:00.000Z', sessionId: 'z'.repeat(24), changeNote: 'Reviewed.',
      ...(kind === 'cancel' ? {} : { startsAt: session.startsAt, endsAt: session.endsAt, campusId, room: 'A' }) };
    expect((await api.change(kind, ownSession, input)).status).toBe('saved');
    expect((await requests[1]!.json()).data.expectedUpdatedAt).toBe(session.updatedAt);
    expect(requests[1]!.url).toContain(`/sessions/${sessionId}/`);
    expect((await api.change(kind, { ...ownSession, updatedAt: 'invalid' }, input)).status).toBe('invalid');
    expect(requests).toHaveLength(2);
  });
  it('requires a valid session version on reads and successful changes', async () => {
    const { updatedAt: _version, ...unversioned } = session;
    for (const row of [unversioned, { ...session, updatedAt: null }, { ...session, updatedAt: 'invalid' }]) {
      reply = () => json({ data: { sessions: [row] } });
      expect((await service().sessions({ from: '2026-12-07', to: '2026-12-13' })).status).toBe('unavailable');
      reply = () => json({ data: row });
      expect((await service().write('cancel', { ...common, sessionId, changeNote: 'Reviewed.' })).status).toBe('uncertain');
    }
  });
  it('validates real Mondays, ids and 42-day bounds before transport', async () => {
    expect(parseTimetableQuery({ week: '2026-12-08' })).toBeUndefined(); expect(parseTimetableQuery({ week: '2026-02-30' })).toBeUndefined();
    expect(parseTimetableQuery({ week: ['2026-12-07'] })).toBeUndefined(); expect(parseTimetableQuery({ classId: 'bad' })).toBeUndefined();
    expect(parseTimetableQuery({}, new Date('2026-12-06T14:30:00Z'))?.week).toBe('2026-12-07');
    expect(rangeSchema.safeParse({ from: '2026-01-01', to: '2026-02-12' }).success).toBe(true);
    expect(await service().sessions({ from: '2026-01-01', to: '2026-02-13' })).toEqual({ status: 'not-found' }); expect(requests).toHaveLength(0);
  });
  it.each([{ rows: [] }, { rows: [session] }, { rows: [session, { ...session, documentId: 'd'.repeat(24) }] }])('accepts zero/one/many without guessing totals', async ({ rows }) => {
    reply = () => json({ data: { sessions: rows } }); expect(await service().sessions({ from: '2026-12-07', to: '2026-12-13' })).toEqual({ status: 'available', data: rows });
  });
  it('rejects duplicate, malformed and wrong-filter rows', async () => {
    for (const body of [{ data: [session] }, { data: { sessions: [session, session] } }, { data: { sessions: [{ ...session, documentId: 'bad' }] } }]) {
      reply = () => json(body); expect((await service().sessions({ from: '2026-12-07', to: '2026-12-13' })).status).toBe('unavailable');
    }
    reply = () => json({ data: { sessions: [session] } }); expect((await service().sessions({ from: '2026-12-07', to: '2026-12-13', campusId: 'x'.repeat(24) })).status).toBe('unavailable');
  });
  it('does not treat list grants as write grants', async () => {
    expect(await service([]).sessions({ from: '2026-12-07', to: '2026-12-13' })).toEqual({ status: 'refused' });
    expect(await service([caps[0]!.operation]).write('cancel', { ...common, sessionId, changeNote: 'Changed.' })).toEqual({ status: 'refused' }); expect(requests).toHaveLength(0);
  });
  it.each(['generate', 'cancel', 'move', 'make-up'] as const)('posts exact %s target/body/version and preserves replay input', async kind => {
    const input = kind === 'generate' ? { ...common, classId: id, weekday: 3, startTime: '09:00', durationMinutes: 60, campusId, room: 'A' } : { ...common, sessionId, changeNote: 'Shown to class.', ...(kind === 'cancel' ? {} : { startsAt: session.startsAt, endsAt: session.endsAt, campusId, room: 'A' }) };
    reply = () => json({ data: kind === 'generate' ? { createdIds: [], skipped: 2 } : { ...session, ...(kind === 'make-up' ? { documentId: 'd'.repeat(24) } : {}) } });
    expect((await service().write(kind, input)).status).toBe('saved'); expect((await service().write(kind, input)).status).toBe('saved');
    expect(requests[0]!.url).toBe(`https://strapi.test/api/v1/lms/admin/${kind === 'generate' ? `classes/${id}/sessions/generate` : `sessions/${sessionId}/${kind === 'make-up' ? 'make_up' : kind}`}`);
    const { classId: _c, sessionId: _s, ...body } = input as Record<string, unknown>;
    expect(await requests[0]!.json()).toEqual({ data: body }); expect(await requests[1]!.json()).toEqual({ data: body });
  });
  it('reads conflict codes from the consumed error body and treats lost or malformed responses as unknown', async () => {
    const input = { ...common, sessionId, changeNote: 'Changed.' };
    for (const code of ['STALE_WRITE', 'REQUEST_REPLAY_CONFLICT', 'SELF_ADMINISTRATION_REFUSED']) {
      reply = () => json({ error: { details: { code } } }, 409); expect(await service().write('cancel', input)).toEqual({ status: 'conflict', code });
    }
    reply = () => { throw new Error('lost'); }; expect(await service().write('cancel', input)).toEqual({ status: 'uncertain' });
    reply = () => json({ data: { createdIds: ['bad'], skipped: 0 } }); expect(await service().write('cancel', input)).toEqual({ status: 'uncertain' });
  });
  it('refuses long notes, malformed targets, HTTP links and invalid durations without writes', async () => {
    for (const patch of [{ sessionId: 'bad' }, { changeNote: 'x'.repeat(201) }, { reason: 'x'.repeat(501) }]) expect((await service().write('cancel', { ...common, sessionId, changeNote: 'Changed.', ...patch })).status).toBe('invalid');
    expect(changeSchema.safeParse({ ...common, sessionId, changeNote: 'Changed.', startsAt: session.endsAt, endsAt: session.startsAt, onlineLink: 'http://bad.test' }).success).toBe(false); expect(requests).toHaveLength(0);
  });
});

it.each(['generate', 'cancel', 'move', 'make-up'] as const)('requires the exact %s grant independently', async kind => {
  const input = kind === 'generate' ? { ...common, classId: id, weekday: 1, startTime: '09:00', durationMinutes: 60, onlineLink: 'https://example.test/class' } : { ...common, sessionId, changeNote: 'Class note', ...(kind === 'cancel' ? {} : { startsAt: session.startsAt, endsAt: session.endsAt, onlineLink: 'https://example.test/class' }) };
  const allowed = caps.map(cap => cap.operation).filter(operation => operation !== timetableCapability(kind).operation);
  expect(await service(allowed).write(kind, input)).toEqual({ status: 'refused' }); expect(requests).toHaveLength(0);
});

import { rollFixture, rollSessionId, correctionFixture } from './roll-fixture.test-data';
it('reads the dedicated Admin roll, accepts null initial Roll version and rejects wrong/duplicate rosters', async () => {
  reply = () => json({ data: rollFixture });
  expect(await service().roll(rollSessionId)).toEqual({ status: 'available', data: rollFixture });
  expect(requests[0]!.url).toBe(`https://strapi.test/api/v1/lms/admin/sessions/${rollSessionId}/roll`);
  for (const data of [{ ...rollFixture, session: { ...rollFixture.session, documentId: id } }, { ...rollFixture, entries: [rollFixture.entries[0], rollFixture.entries[0]] }]) {
    reply = () => json({ data }); expect((await service().roll(rollSessionId)).status).toBe('unavailable');
  }
});
it.each([null, version])('uses Roll version %s unchanged, independently of session.updatedAt and Tutor window, and replays exact bodies', async expectedUpdatedAt => {
  const body = { ...correctionFixture, expectedUpdatedAt };
  reply = () => json({ data: { ...rollFixture, updatedAt: version } });
  expect((await service().correctRoll(body)).status).toBe('saved'); expect((await service().correctRoll(body)).status).toBe('saved');
  expect(requests[0]!.method).toBe('PUT'); expect(requests[0]!.url).toContain(`/admin/sessions/${rollSessionId}/roll`);
  const { sessionId: _id, ...data } = body;
  expect(await requests[0]!.json()).toEqual({ data }); expect(await requests[1]!.json()).toEqual({ data });
  expect(expectedUpdatedAt).not.toBe(session.updatedAt);
});
it.each(['adminOne', 'adminTwo'])('handles %s server self refusal even when returned as 403', async () => {
  reply = () => json({ error: { details: { code: 'SELF_ADMINISTRATION_REFUSED' } } }, 403);
  expect(await service().correctRoll(correctionFixture)).toEqual({ status: 'conflict', code: 'SELF_ADMINISTRATION_REFUSED' });
});
it.each(['ROLL_CHANGED', 'ROLL_CLOSED', 'REQUEST_REPLAY_CONFLICT'])('preserves %s refusal without a saved acknowledgement', async code => {
  reply = () => json({ error: { details: { code } } }, 409); expect(await service().correctRoll(correctionFixture)).toEqual({ status: 'conflict', code });
});
it('validates empty/duplicate/illegal reason/note and correction reason before any request', async () => {
  for (const entries of [[], [correctionFixture.entries[0], correctionFixture.entries[0]], [{ ...correctionFixture.entries[0], status: 'ABSENT' }], [{ ...correctionFixture.entries[0], absenceReason: 'SICK' }], [{ ...correctionFixture.entries[0], note: 'x'.repeat(201) }]]) expect((await service().correctRoll({ ...correctionFixture, entries })).status).toBe('invalid');
  expect((await service().correctRoll({ ...correctionFixture, reason: '' })).status).toBe('invalid'); expect(requests).toHaveLength(0);
});
it('separates roll read/correction admission from timetable grants', async () => {
  expect(await service([timetableCapability('read').operation]).roll(rollSessionId)).toEqual({ status: 'refused' });
  expect(await service([rollCapability('read').operation]).correctRoll(correctionFixture)).toEqual({ status: 'refused' }); expect(requests).toHaveLength(0);
});
it('treats lost and malformed correction acknowledgements as unknown', async () => {
  reply = () => { throw new Error('lost'); }; expect(await service().correctRoll(correctionFixture)).toEqual({ status: 'uncertain' });
  for (const data of [rollFixture, { ...rollFixture, updatedAt: version, session: { ...rollFixture.session, documentId: id } }, {}]) {
    reply = () => json({ data }); expect(await service().correctRoll(correctionFixture)).toEqual({ status: 'uncertain' });
  }
});
