/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/target.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Unit tests for the authoring target contract (issue #857, S5).
 *
 * Covers the complete truth table: missing type defaults to module, explicit
 * invalid type is rejected, both/neither/irrelevant targets are rejected,
 * whitespace is trimmed for normalization only, entrance dates are cleared,
 * and the identity/relation-data helpers are stable.
 */

import { describe, it } from "node:test";
import { expect } from "./helpers/expect";
import {
  authoringTargetId,
  authoringTargetIdentity,
  authoringTargetRelationData,
  normalizeAuthoringSchedule,
  parseAuthoringTarget,
  type AuthoringTarget,
} from '../src/lms/authoring/target';

function expectRejected(input: Record<string, unknown>, messagePart: string): void {
  expect(() => parseAuthoringTarget(input)).toThrowError(messagePart);
}

describe('parseAuthoringTarget', () => {
  it('missing type defaults to a module target', () => {
    expect(parseAuthoringTarget({ moduleDocumentId: 'mod-1' })).toEqual({ type: 'module', moduleDocumentId: 'mod-1' });
  });

  it('accepts an explicit module target', () => {
    expect(parseAuthoringTarget({ type: 'module', moduleDocumentId: 'mod-1' })).toEqual({
      type: 'module',
      moduleDocumentId: 'mod-1',
    });
  });

  it('accepts an entrance target with only a subjectLevelDocumentId', () => {
    expect(parseAuthoringTarget({ type: 'entrance', subjectLevelDocumentId: 'sl-9' })).toEqual({
      type: 'entrance',
      subjectLevelDocumentId: 'sl-9',
    });
  });

  it('rejects an explicit type outside module | entrance', () => {
    expectRejected({ type: 'banana', moduleDocumentId: 'mod-1' }, 'Invalid authoring type');
    expectRejected({ type: 42, moduleDocumentId: 'mod-1' }, 'Invalid authoring type');
  });

  it('rejects a module target without a module id', () => {
    expectRejected({ type: 'module' }, 'moduleDocumentId');
    expectRejected({ type: 'module', moduleDocumentId: '' }, 'moduleDocumentId');
    expectRejected({ type: 'module', moduleDocumentId: '   ' }, 'moduleDocumentId');
    expectRejected({ type: 'module', moduleDocumentId: null }, 'moduleDocumentId');
  });

  it('rejects an entrance target without a subject-level id', () => {
    expectRejected({ type: 'entrance' }, 'subjectLevelDocumentId');
    expectRejected({ type: 'entrance', subjectLevelDocumentId: '  ' }, 'subjectLevelDocumentId');
    expectRejected({ type: 'entrance', subjectLevelDocumentId: null }, 'subjectLevelDocumentId');
  });

  it('rejects BOTH targets populated', () => {
    expectRejected({ type: 'module', moduleDocumentId: 'mod-1', subjectLevelDocumentId: 'sl-9' }, 'not both');
    expectRejected({ type: 'entrance', moduleDocumentId: 'mod-1', subjectLevelDocumentId: 'sl-9' }, 'not both');
  });

  it('rejects NEITHER target populated', () => {
    expectRejected({ type: 'module' }, 'moduleDocumentId');
    expectRejected({ type: 'entrance' }, 'subjectLevelDocumentId');
  });

  it('rejects a non-blank irrelevant target', () => {
    // module test carrying a subject level
    expectRejected({ type: 'module', moduleDocumentId: 'mod-1', subjectLevelDocumentId: 'sl-9' }, 'not both');
    // entrance test carrying a module
    expectRejected({ type: 'entrance', moduleDocumentId: 'mod-1', subjectLevelDocumentId: 'sl-9' }, 'not both');
  });

  it('trims whitespace for normalization', () => {
    expect(parseAuthoringTarget({ moduleDocumentId: '  mod-1  ' })).toEqual({
      type: 'module',
      moduleDocumentId: 'mod-1',
    });
    expect(parseAuthoringTarget({ type: 'entrance', subjectLevelDocumentId: '  sl-9  ' })).toEqual({
      type: 'entrance',
      subjectLevelDocumentId: 'sl-9',
    });
  });

  it('treats a blank irrelevant slot as absent', () => {
    expect(parseAuthoringTarget({ type: 'module', moduleDocumentId: 'mod-1', subjectLevelDocumentId: '  ' })).toEqual({
      type: 'module',
      moduleDocumentId: 'mod-1',
    });
    expect(parseAuthoringTarget({ type: 'entrance', subjectLevelDocumentId: 'sl-9', moduleDocumentId: '' })).toEqual({
      type: 'entrance',
      subjectLevelDocumentId: 'sl-9',
    });
  });
});

describe('authoringTargetRelationData', () => {
  it('maps a module target to type=module with subjectLevel explicitly null', () => {
    expect(authoringTargetRelationData({ type: 'module', moduleDocumentId: 'mod-1' })).toEqual({
      type: 'module',
      moduleDocumentId: 'mod-1',
      subjectLevelDocumentId: null,
    });
  });

  it('maps an entrance target to type=entrance with module explicitly null', () => {
    expect(authoringTargetRelationData({ type: 'entrance', subjectLevelDocumentId: 'sl-9' })).toEqual({
      type: 'entrance',
      moduleDocumentId: null,
      subjectLevelDocumentId: 'sl-9',
    });
  });
});

describe('authoringTargetIdentity', () => {
  it('is stable and type-qualified for both target kinds', () => {
    expect(authoringTargetIdentity({ type: 'module', moduleDocumentId: 'mod-1' })).toBe('module:mod-1');
    expect(authoringTargetIdentity({ type: 'entrance', subjectLevelDocumentId: 'sl-9' })).toBe('entrance:sl-9');
  });

  it('distinguishes a type flip and a target flip', () => {
    const a = authoringTargetIdentity({ type: 'module', moduleDocumentId: 'mod-1' });
    const b = authoringTargetIdentity({ type: 'entrance', subjectLevelDocumentId: 'mod-1' });
    const c = authoringTargetIdentity({ type: 'module', moduleDocumentId: 'mod-2' });
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('authoringTargetId', () => {
  it('returns the active relation id for each kind', () => {
    expect(authoringTargetId({ type: 'module', moduleDocumentId: 'mod-1' })).toBe('mod-1');
    expect(authoringTargetId({ type: 'entrance', subjectLevelDocumentId: 'sl-9' })).toBe('sl-9');
  });
});

describe('normalizeAuthoringSchedule', () => {
  it('keeps module dates unchanged', () => {
    const target: AuthoringTarget = { type: 'module', moduleDocumentId: 'mod-1' };
    expect(
      normalizeAuthoringSchedule(target, { startDate: '2026-01-01T00:00:00.000Z', endDate: null, dueDate: undefined }),
    ).toEqual({ startDate: '2026-01-01T00:00:00.000Z', endDate: null, dueDate: null });
  });

  it('clears ALL schedule dates for an entrance target', () => {
    const target: AuthoringTarget = { type: 'entrance', subjectLevelDocumentId: 'sl-9' };
    expect(
      normalizeAuthoringSchedule(target, {
        startDate: '2026-01-01T00:00:00.000Z',
        endDate: '2026-02-01T00:00:00.000Z',
        dueDate: '2026-03-01T00:00:00.000Z',
      }),
    ).toEqual({ startDate: null, endDate: null, dueDate: null });
  });
});
