import { describe, expect, it } from 'vitest';

import { assessmentProvenanceHeaderProps, outstandingProposalsLabel, questionnaireProvenanceHeaderProps } from './ai-provenance-domain';

/*
 * The count of AI proposals left to review, as the provenance header's line 3 (12-UI-SPEC §1) and the review bar's count
 * line (§3.2) both word it: one field, or a number of fields (walk D11; UI-07 moved the bar's own plural here).
 */
describe('outstandingProposalsLabel', () => {
  it.each([
    [0, '0 AI-proposed fields to review'],
    [1, '1 AI-proposed field to review'],
    [2, '2 AI-proposed fields to review'],
  ])('words %i as "%s"', (count, label) => {
    expect(outstandingProposalsLabel(count)).toBe(label);
  });
});

/*
 * 22-15 (D-23; T-22-37; T-22-40a), as 22-24 (X-80; 22-UI-SPEC §11.3) amends it: a record started without AI never wears
 * the AI header; it wears the manual variant, with no AI review part until an AI proposal is confirmed in it. A generated
 * record's header is built exactly as before.
 */
describe('the provenance header of a record started without AI', () => {
  const manualStart = { by: { documentId: 'analyst-1', displayName: 'Bob Doe' }, at: '2026-12-01T00:00:00.000Z', reason: 'GENERATION_FAILED' as const };
  const started = { generatedAt: null, generatedBy: null, providerName: null, providerVersion: null, runId: null, manualStart };
  const generated = { generatedAt: '2026-12-01T00:00:00.000Z', generatedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' }, providerName: 'Configured provider', providerVersion: '1', runId: 'run-1', manualStart: null };
  const riskHref = (risk: { documentId: string }) => `#risk-${risk.documentId}`;

  it('builds the manual header, with no AI review part, for a draft started without AI, at any status', () => {
    for (const assessmentStatus of ['draft', 'in-review', 'approved']) {
      expect(assessmentProvenanceHeaderProps({ assessmentStatus, generation: started, aiProvenance: null, risks: [] }, riskHref))
        .toEqual({ kind: 'assessment', generation: started, released: assessmentStatus === 'approved', review: { kind: 'none' } });
    }
  });

  it('counts the AI review of a started draft only once a confirmed AI proposal brought a run into it', () => {
    const risks = [{ documentId: 'risk-1', aiProvenance: { runId: 'run-9', outstanding: 2 } }];
    expect(assessmentProvenanceHeaderProps({ assessmentStatus: 'draft', generation: started, aiProvenance: null, risks }, riskHref))
      .toEqual({ kind: 'assessment', generation: started, released: false, review: { kind: 'counts', outstanding: 2, firstDestination: '#risk-risk-1' } });
  });

  it('builds the manual header for a questionnaire started without AI, its origin line only once a proposal is confirmed', () => {
    for (const inAnalystReview of [true, false]) {
      expect(questionnaireProvenanceHeaderProps({ generation: { ...started, openProposals: 0 }, inAnalystReview, questions: [] }))
        .toEqual({ kind: 'questionnaire', generation: { ...started, openProposals: 0 }, released: !inAnalystReview, review: { kind: 'none' } });
    }
    expect(questionnaireProvenanceHeaderProps({ generation: { ...started, openProposals: 1 }, inAnalystReview: true, questions: [{ aiOrigin: 'proposal-edited' }] }))
      .toEqual({ kind: 'questionnaire', generation: { ...started, openProposals: 1 }, released: false, review: { kind: 'questionnaire-counts', generated: 0, edited: 0, added: 0, fromProposals: 1 }, openProposals: 1 });
  });

  it('builds a generated record\'s header unchanged', () => {
    expect(assessmentProvenanceHeaderProps({ assessmentStatus: 'draft', generation: generated, aiProvenance: { runId: 'run-1', outstanding: 0 }, risks: [] }, riskHref))
      .toEqual({ kind: 'assessment', generation: generated, released: false, review: { kind: 'counts', outstanding: 0, firstDestination: null } });
    expect(questionnaireProvenanceHeaderProps({ generation: generated, inAnalystReview: false, questions: [] }))
      .toEqual({ kind: 'questionnaire', generation: generated, released: true, review: { kind: 'none' } });
    // A record with no facts at all still has no header.
    expect(assessmentProvenanceHeaderProps({ assessmentStatus: 'draft', generation: null, aiProvenance: null, risks: [] }, riskHref)).toBeNull();
  });
});
