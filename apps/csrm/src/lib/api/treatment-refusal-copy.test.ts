import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFLICT_REASONS } from './conflict-reasons';
import {
  ACCEPTANCE_NO_LONGER_STANDS_RATIONALE_FIELD,
  ACCEPTANCE_STANDS_RATIONALE_FIELD,
  CLOSING_REASON_REQUIRED_FIELD,
  EVIDENCE_CLOSED,
  REOPENING_REASON_REQUIRED_FIELD,
  TREATMENT_REASON_REQUIRED_FIELD,
  TREATMENT_REASON_TOO_LONG_FIELD,
  ownerNotEligibleField,
  treatmentRefusal,
} from './treatment-refusal-copy';

/* 20-UI-SPEC §15, family Y, with pilot amendment 3's TREATMENT_ACT_NOT_PERMITTED, verbatim. */
describe('family Y (20-UI-SPEC §15; pilot amendments 2 and 3)', () => {
  it.each([
    ['TREATMENT_FIELD_NOT_PERMITTED', 'Only the risk owner or a Security Analyst can change the resolve date, plan or treatment owner.'],
    ['TREATMENT_ACT_NOT_PERMITTED', 'Only the treatment owner, the risk owner or a Security Analyst can update this treatment.'],
    ['TREATMENT_NOT_TRACKED', 'This risk was accepted, so it has no treatment to update.'],
    ['RISK_NOT_RELEASED', 'This risk isn’t released yet, so its treatment can’t be tracked. Its treatment is still a recommendation.'],
    ['NOT_RISK_PERSON', 'You don’t have a part on this risk, so you can’t track it.'],
    ['ATTACHMENTS_CLOSED', 'Evidence closed when this risk was closed, so this file can’t change.'],
    ['OWN_REQUEST', 'You raised this request, so another Security Analyst reviews and closes its risks.'],
    ['REVIEW_AUTHORITY_MISSING', 'No one can review this risk until a Security Analyst reassesses it.'],
  ] as const)('%s reads its sentence', (reason, body) => {
    expect(treatmentRefusal({ status: 409, reason }).body).toBe(body);
  });

  it('reads the sentences that name the risk, the person, the part or the date', () => {
    const context = { riskNumber: 'RSK-0001', name: 'Priya Nair', part: 'risk owner', assessmentNumber: 'ASM-0042', reviewOpensOn: '1 March 2027' };
    expect(treatmentRefusal({ status: 409, reason: 'RISK_CLOSED' }, context)).toEqual({ kind: 'blocked', body: 'RSK-0001 was closed, so it can’t change. A Security Analyst can reopen it.', action: 'Refresh page' });
    expect(treatmentRefusal({ status: 409, reason: 'TREATMENT_CHANGED' }, context)).toEqual({
      kind: 'conflict', title: 'RSK-0001 changed since you opened this', body: 'Someone else updated it. The current values are shown and your input is kept. Check it, then try again.',
    });
    expect(treatmentRefusal({ status: 409, reason: 'OWNER_NOT_ELIGIBLE' }, context)).toEqual({ kind: 'field', body: 'Priya Nair can’t be the treatment owner. Choose someone else.' });
    for (const reason of ['ACTOR_IS_RISK_OWNER', 'ACTOR_IS_EXECUTIVE_APPROVER', 'ACTOR_IS_TREATMENT_OWNER'] as const) {
      expect(treatmentRefusal({ status: 409, reason }, context).body).toBe('You’re the risk owner on this risk, so another Security Analyst reviews and closes it.');
    }
    expect(treatmentRefusal({ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' }, context).body).toBe('ASM-0042 is released. Change this risk from the Risk register.');
    expect(treatmentRefusal({ status: 409, reason: 'REVIEW_NOT_DUE' }, context).body).toBe('You can review this acceptance from 1 March 2027.');
    expect(treatmentRefusal({ status: 403, reason: 'DECISION_NOT_PERMITTED' }, context).body).toBe('Only Priya Nair, as risk owner, can review this acceptance.');
    expect(treatmentRefusal({ status: 404 }, context).body).toBe('RSK-0001 is no longer available to you.');
    expect(ownerNotEligibleField('Sam Lee')).toBe('Sam Lee can’t be the treatment owner. Choose someone else.');
  });

  it('reads the field sentences and the retryable failure', () => {
    expect(treatmentRefusal({ status: 400, reason: 'TREATMENT_EVIDENCE_REQUIRED' })).toEqual({ kind: 'field', body: 'Write what shows the treatment is done.' });
    expect(treatmentRefusal({})).toEqual({ kind: 'retryable', body: 'We couldn’t save that. Your input is kept. Try again.', action: 'Try again' });
    expect(treatmentRefusal({ status: 503 }).kind).toBe('retryable');
    expect([TREATMENT_REASON_REQUIRED_FIELD, TREATMENT_REASON_TOO_LONG_FIELD]).toEqual(['Write why you’re making this change.', 'Keep this to 500 characters or fewer.']);
    expect([CLOSING_REASON_REQUIRED_FIELD, REOPENING_REASON_REQUIRED_FIELD]).toEqual(['Write why you’re closing this risk.', 'Write why you’re reopening this risk.']);
    expect([ACCEPTANCE_STANDS_RATIONALE_FIELD, ACCEPTANCE_NO_LONGER_STANDS_RATIONALE_FIELD]).toEqual(['Write why the acceptance still stands.', 'Write why it no longer stands.']);
    expect(EVIDENCE_CLOSED).toBe('Evidence closed when this risk was closed, so this file can’t change.');
  });

  it('never leaves a gap: a row missing its context, an unknown reason or no reason reads the approved fallback', () => {
    const fallback = 'This change can’t be made in the assessment’s current state.';
    for (const reason of ['RISK_CLOSED', 'OWNER_NOT_ELIGIBLE', 'ACTOR_IS_RISK_OWNER', 'REVIEW_NOT_DUE', 'DECISION_NOT_PERMITTED', 'SAVED_VIEW_LIMIT'] as const) {
      expect(treatmentRefusal({ status: 409, reason }).body, reason).toBe(fallback);
    }
    expect(treatmentRefusal({ status: 409 }).body).toBe(fallback);
    for (const reason of CONFLICT_REASONS) {
      const body = treatmentRefusal({ status: 409, reason }, { riskNumber: 'RSK-1', name: 'A', part: 'risk owner', assessmentNumber: 'ASM-1', reviewOpensOn: 'today' }).body;
      expect(body, reason).not.toMatch(/\{|undefined|null/);
      expect(body, reason).not.toContain("'");
    }
  });

  it('is plain: zod-free, no directive, importing only the reason type, and refusal-copy.ts imports nothing from it', () => {
    const text = readFileSync(resolve(process.cwd(), 'src/lib/api/treatment-refusal-copy.ts'), 'utf8');
    expect(text).not.toMatch(/['"]use (server|client)['"]/);
    expect(text).not.toMatch(/from ['"]zod['"]/);
    expect(text.match(/^import .*$/gm)).toEqual(["import type { ConflictReason } from './conflict-reasons';"]);
    expect(readFileSync(resolve(process.cwd(), 'src/lib/api/refusal-copy.ts'), 'utf8')).not.toContain('treatment-refusal-copy');
  });
});
