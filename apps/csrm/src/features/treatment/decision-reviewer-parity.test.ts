import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { decisionReviewerOf } from './treatment-domain';

/*
 * 20-review WT-02 (pilot ruling 6; docs/contract-gaps/phase-20-followup-amendment.md item 4): until Strapi serves the
 * reviewer, the web keeps its own copy of the appetite's reviewer rule. Both copies read one fixture
 * (`apps/backend/tests/fixtures/decision-reviewer-parity.json`, which Strapi's `decision-review.unit` test reads with
 * decisionReviewers), so a change to either copy fails one side until the other and the fixture agree.
 */

type ParityCase = { rating: string; reviewerPart: 'risk-owner' | 'executive-approver' };

const fixture = JSON.parse(readFileSync(resolve(process.cwd(), '../backend/tests/fixtures/decision-reviewer-parity.json'), 'utf8')) as {
  cases: ParityCase[];
};

describe('decisionReviewerOf equals Strapi’s reviewer rule on the shared fixture (WT-02)', () => {
  it('reads one case for each of the four ratings', () => {
    expect(fixture.cases.map((entry) => entry.rating)).toEqual(['Low', 'Moderate', 'High', 'Critical']);
  });

  it.each(fixture.cases.map((entry) => [entry.rating, entry] as const))('%s', (_rating, entry) => {
    const reviewer = decisionReviewerOf({ rating: entry.rating, treatmentAction: 'Accept', riskOwnerName: 'Alice Owner', executiveApproverName: 'Bob Approver' });
    expect(reviewer.part).toBe(entry.reviewerPart);
    expect(reviewer.name).toBe(entry.reviewerPart === 'risk-owner' ? 'Alice Owner' : 'Bob Approver');
  });
});
