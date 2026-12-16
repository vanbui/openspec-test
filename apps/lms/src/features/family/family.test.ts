// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { navigationFor, routeRegistry, timetableCapability, familyCapability, currentHref } from '@/features/access/route-registry';
import { consentStatusText, dueSoon, familyCardLines, scoreText, yearText } from './family-model';
import { consentInputSchema, resultsResponseSchema } from './family-schema';
import { familyFromValues, familyStateForOutcome, namesText, readFamilyValues, validateFamily } from '@/features/enrolment/family-state';

const base = { displayName: 'Parent One', functions: [{ name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' }],
  operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/classes'] };
const grant = (...capabilities: { menuPath: string; operation: string }[]) => ({ ...base,
  functions: [...base.functions, ...capabilities.map(capability => ({ name: capability.menuPath, menuPath: capability.menuPath }))],
  operations: [...base.operations, ...capabilities.map(capability => capability.operation)] });
const notEnrolled = { status: 'available' as const, hasStudentEnrolment: false };
const id = 'a'.repeat(24);

describe('Parent navigation (UI20-01)', () => {
  it('gives a Parent who is not enrolled Home and My children, and no Timetable from the Student birthright', () => {
    const parent = grant(timetableCapability, familyCapability);
    expect(navigationFor(parent, notEnrolled).map(entry => [entry.label, entry.group])).toEqual([['Home', 'top'], ['My children', 'family']]);
  });
  it('keeps the child pages under My children', () => {
    const entries = navigationFor(grant(familyCapability), notEnrolled);
    for (const path of ['/children', `/children/${id}`, `/children/${id}/consents`, `/children/${id}/timetable`]) expect(currentHref(path, entries)).toBe('/children');
    expect(currentHref(`/children/${id}/other`, entries)).toBeUndefined();
  });
  it('gives an enrolled Student who is also a Parent the union', () => {
    const both = grant(timetableCapability, familyCapability, routeRegistry.find(route => route.href === '/homework')!);
    expect(navigationFor(both, { status: 'available', hasStudentEnrolment: true }).map(entry => entry.label)).toContain('Timetable');
    expect(navigationFor(both, { status: 'available', hasStudentEnrolment: true }).map(entry => entry.label)).toContain('My children');
  });
});

describe('family text', () => {
  it('names year levels, scores and consent states without raw codes', () => {
    expect(yearText('Y2')).toBe('Year 2');
    expect(yearText('PREP')).toBeUndefined();
    expect(scoreText({ score: 7, maxScore: null })).toBe('Score 7');
    expect(scoreText({ score: 70, maxScore: 100 })).toBe('Score 70 out of 100');
    expect(consentStatusText({ status: 'NOT_RECORDED', recordedAt: null })).toBe('Not recorded');
    expect(consentStatusText({ status: 'GIVEN', recordedAt: '2026-12-03T01:00:00.000Z' })).toMatch(/^Given /);
  });
  it('counts only unsubmitted work due in the next week and builds the Home card lines', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');
    const row = (state: 'NOT_STARTED' | 'SUBMITTED', dueAt: string | null) => ({ kind: 'HOMEWORK' as const, documentId: id, title: 'Essay', class: { documentId: id, name: 'English' }, dueAt, state });
    expect(dueSoon([row('NOT_STARTED', '2026-12-03T00:00:00.000Z'), row('SUBMITTED', '2026-12-03T00:00:00.000Z'), row('NOT_STARTED', '2026-12-20T00:00:00.000Z'), row('NOT_STARTED', null)], now)).toHaveLength(1);
    expect(familyCardLines([], [row('NOT_STARTED', '2026-12-03T00:00:00.000Z')], [], now)).toEqual(['Due this week: 1 item']);
  });
  it('accepts only the approved shapes', () => {
    expect(consentInputSchema.safeParse({ studentId: id, changes: {} }).success).toBe(false);
    expect(consentInputSchema.safeParse({ studentId: id, changes: { AI_MARKING: { status: 'GIVEN', expectedUpdatedAt: null } } }).success).toBe(true);
    expect(resultsResponseSchema.safeParse({ data: [{ kind: 'WRITING', documentId: id, title: 'Essay', class: { documentId: id, name: 'English' }, score: 7, maxScore: null,
      feedback: 'Well done', markVersion: 1, at: '2026-12-01T00:00:00.000Z', aiDraftFeedback: 'x' }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } }).success).toBe(false);
  });
});

describe('family enrolment form state (UI20-11)', () => {
  const form = (entries: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries(entries)) data.set(key, value); return data; };
  const valid = { childCount: '2', guardianFirstName: 'Ana', guardianLastName: 'Ngata', guardianEmail: 'ana@family.test', guardianRelationship: 'PARENT', campus: id, privacy: 'on',
    'child-0-firstName': 'Pip', 'child-0-lastName': 'Ngata', 'child-0-dateOfBirth': '2019-03-04', 'child-0-yearLevel': 'Y1', 'child-0-AI_MARKING': 'on',
    'child-1-firstName': 'Ari', 'child-1-lastName': 'Ngata', 'child-1-dateOfBirth': '2016-07-08', 'child-1-yearLevel': 'Y4', 'child-1-email': 'ari@family.test' };
  it('reads two children with their consents and validates them', () => {
    const { values, count } = readFamilyValues(form(valid));
    expect(count).toBe(2);
    const checked = validateFamily(values, count);
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.form.children.map(child => [child.firstName, child.email, child.consents.AI_MARKING])).toEqual([['Pip', undefined, true], ['Ari', 'ari@family.test', false]]);
    }
  });
  it('keys errors by the input that needs fixing, including the privacy notice', () => {
    const { values, count } = readFamilyValues(form({ ...valid, privacy: '', 'child-1-dateOfBirth': '2999-01-01', 'child-0-yearLevel': '' }));
    const checked = validateFamily(values, count);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(Object.keys(checked.errors).sort()).toEqual(['child-0-yearLevel', 'child-1-dateOfBirth', 'privacy']);
  });
  it('ignores posted keys the form does not have, and refuses a malformed email or a name over its limit', () => {
    const { values, count } = readFamilyValues(form({ ...valid, enrolmentStatus: 'APPROVED', guardianEmail: 'nope', 'child-0-firstName': 'x'.repeat(121) }));
    expect(values).not.toHaveProperty('enrolmentStatus');
    const checked = validateFamily(values, count);
    expect(checked.ok ? undefined : checked.errors).toEqual({ guardianEmail: 'Enter a valid email address.', 'child-0-firstName': 'Use 120 characters or fewer.' });
  });

  it('confirms with the children’s names and the reply address only, and keeps the entries when a submit fails', () => {
    const { values, count } = readFamilyValues(form(valid));
    const checked = validateFamily(values, count);
    if (!checked.ok) throw new Error('Expected a valid form');
    const confirmed = familyStateForOutcome({ status: 'submitted' }, values, count, checked.form);
    expect(Object.keys(confirmed).sort()).toEqual(['email', 'learners', 'status']);
    expect(confirmed).toMatchObject({ status: 'submitted', email: checked.form.guardian.email });
    expect(familyStateForOutcome({ status: 'unavailable' }, values, count, checked.form)).toEqual({ status: 'unavailable', values, count });
  });

  it('bounds the number of children and names them in the confirmation', () => {
    expect(readFamilyValues(form({ childCount: '9' })).count).toBe(1);
    expect(familyFromValues({}, 1).children).toHaveLength(1);
    expect(namesText(['Pip Ngata', 'Ari Ngata'])).toBe('Pip Ngata and Ari Ngata');
    expect(namesText(['A', 'B', 'C'])).toBe('A, B and C');
  });
});
