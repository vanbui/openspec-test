import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/app/my-risks/risk-1' }));
vi.mock('./treatment-actions', () => ({ addProgressNoteAction: vi.fn(), reviewDecisionAction: vi.fn(), setTreatmentProgressAction: vi.fn(), completeTreatmentAction: vi.fn(), reopenTreatmentAction: vi.fn(), changeTreatmentAction: vi.fn() }));
vi.mock('./evidence-actions', () => ({ uploadEvidenceAction: vi.fn(), setEvidenceRemovalAction: vi.fn(), downloadEvidenceAction: vi.fn() }));
vi.mock('@/features/attachments/attachments-actions', () => ({ downloadAttachmentAction: vi.fn(), uploadAttachmentAction: vi.fn() }));
vi.mock('@/features/assessments/assessment-actions', () => ({ searchActiveUsersAction: vi.fn() }));
vi.mock('@/features/risk-curation/risk-history-trigger', () => ({ RiskHistoryTrigger: () => <button type="button">History</button> }));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);

import { TimeZoneProvider } from '@/components/csrm/local-time';
import { decisionRow, moderateAuthority, participantRisk, riley } from '@/test/participant-decision-fixtures';

import type { TreatmentEvidenceList } from './evidence-service';
import { OwnerRiskSkeleton } from './owner-risk-skeleton';
import { OwnerRiskView } from './owner-risk-view';
import { ownerRiskDetailSchema, type OwnerRiskDetail } from './treatment-schema';
import { riskPostReleaseShape } from '../risks/risk-post-release-schema';

/*
 * Phase 20 (20-16, 20-17; D-13, D-20; 20-UI-SPEC §3.1 to §3.5): the owner risk page as each of the risk's people reads
 * it, from the owner projection the server sends.
 */
const TODAY = '2026-11-30';
const tracking = {
  riskId: 'risk-1', applicable: true, tracked: true, closed: false, progress: 'In Progress' as const, progressRecordedInCsrm: true,
  status: 'In Progress' as const, dueState: 'later' as const, resolveDate: '2027-02-01', plan: 'Patch the hosts.',
  treatmentOwner: { documentId: 'jane', displayName: 'Jane Doe' }, completion: null, lastProgressUpdate: null,
};
const { decision: _decision, ...listRisk } = participantRisk({ treatmentAction: 'Treat', viewerActs: [] });
const risk = {
  ...listRisk, issueStatement: null, riskCause: 'Unpatched hosts.', potentialImpact: 'Service outage.', inherentRatingRationale: null,
  residualRatingRationale: 'Patching under way.', beingPrepared: false, inherentRatingOverrideReason: null, residualRatingOverrideReason: null,
} as unknown as OwnerRiskDetail['risk'];

function detail(overrides: Partial<OwnerRiskDetail> = {}, riskOverrides: Record<string, unknown> = {}): OwnerRiskDetail {
  return {
    id: 'risk-1', riskNumber: 'RSK-0042', assessment: { id: 'assessment-1', assessmentNumber: 'RA-2026-001' }, request: { title: 'Customer portal' },
    parts: ['treatment-owner'], risk: { ...risk, ...riskOverrides } as OwnerRiskDetail['risk'], tracking, notes: [], decisionReview: null, residualReview: null,
    closure: null, allowedActs: ['set-progress', 'complete', 'add-note', 'add-evidence'],
    // 22-09 (ruling 12; follow-up item 6): the risk's facts beside it, rendered by 22-22.
    category: null, riskType: null, mitigationControls: [],
    ...overrides,
  };
}
const evidence = { data: [], meta: { limits: { maxActive: 20, active: 0 } } } as unknown as TreatmentEvidenceList;

const view = (value: OwnerRiskDetail) => render(<TimeZoneProvider zone="UTC"><OwnerRiskView detail={value} evidence={evidence} today={TODAY} /></TimeZoneProvider>);

afterEach(cleanup);

describe('the owner risk page', () => {
  it('gives an executive approver or control owner on an open risk a read-only page with no closure lines (WT-03; §3.3)', () => {
    view(detail({ parts: ['control-owner'], allowedActs: [] }));
    expect(screen.queryByText('Notes closed when this risk was closed.')).toBeNull();
    expect(screen.queryByText('Evidence closed when this risk was closed. It stays here as part of the record.')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Add a progress note' })).toBeNull();
    cleanup();
    // Once closed, the lock lines read for everyone.
    view(detail({ parts: ['control-owner'], allowedActs: [], closure: { closedOn: '2026-11-20', closedBy: riley, reason: 'Delivered' } }));
    expect(screen.getByText('Notes closed when this risk was closed.')).toBeTruthy();
    expect(screen.getByText('Evidence closed when this risk was closed. It stays here as part of the record.')).toBeTruthy();
  });

  it('says a risk was accepted only when it was, never for a released risk with no treatment action (WT-16)', () => {
    view(detail({ tracking: { ...tracking, applicable: false, tracked: false, dueState: 'not-tracked' } }, { treatmentAction: null }));
    expect(screen.queryByText('This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.')).toBeNull();
    cleanup();
    view(detail({ tracking: { ...tracking, applicable: false, tracked: false, dueState: 'not-tracked' } }, { treatmentAction: 'Accept' }));
    expect(screen.getByText('This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.')).toBeTruthy();
  });

  it('marks an overridden rating with X-57’s note and its reason, and shows 17.1 §9’s Decision block in Risk details (WT-12)', () => {
    view(detail({}, {
      inherentRatingOverrideReason: 'The scale understates the exposure.',
      authority: moderateAuthority,
      decisions: [decisionRow({ choice: 'Treat', treatmentPlan: 'Patch the hosts.', treatmentOwner: { documentId: 'jane', displayName: 'Jane Doe' } })],
    }));
    const details = screen.getByRole('region', { name: 'Risk details' });
    expect(within(details).getAllByRole('img', { name: 'Overridden' })).toHaveLength(1);
    expect(within(details).getByText('Reason for overriding the inherent rating')).toBeTruthy();
    expect(within(details).getByText('The scale understates the exposure.')).toBeTruthy();
    expect(within(details).queryByText('Reason for overriding the residual rating')).toBeNull();
    expect(within(details).getByRole('region', { name: 'Decision' })).toBeTruthy();
  });

  const accepted = { tracking: { ...tracking, applicable: false, tracked: false, dueState: 'not-tracked' as const }, decisionReview: { date: '2026-12-03', state: 'due-soon' as const, outcome: null, opensOn: '2026-11-26', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner' as const, reviewerName: 'Riley Chen', earlierReviews: [], earlierReviewCount: 0 } };
  const morgan = { documentId: 'morgan', displayName: 'Morgan Lee' };

  it('shows the acceptance’s reviewer the Review acceptance form when the server serves review-decision (WT-01; §5)', () => {
    view(detail({ ...accepted, parts: ['risk-owner'], allowedActs: ['review-decision'] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority }));
    expect(screen.getByRole('form', { name: 'Review acceptance' })).toBeTruthy();
    cleanup();
    view(detail({ ...accepted, parts: ['risk-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority }));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('offers the risk owner and executive approver on this request first in the owner change, never the current owner (WT-11; §4.4)', async () => {
    view(detail({ parts: ['risk-owner'], allowedActs: ['change-treatment-owner'] }, { executiveApprover: morgan }));
    fireEvent.click(screen.getByRole('button', { name: 'Change treatment owner' }));
    const input = await screen.findByRole('combobox', { name: 'New treatment owner' }, { timeout: 5_000 });
    fireEvent.click(input);
    const group = await screen.findByRole('group', { name: 'On this request' });
    expect([...group.querySelectorAll('[role="option"]')].map((option) => option.textContent)).toEqual(['Riley Chen · Risk owner', 'Morgan Lee · Executive approver']);
  });

  it('attaches files to a progress note only for a viewer the server lets add evidence (WT-11; §3.4)', async () => {
    view(detail());
    expect(await screen.findByRole('button', { name: 'Attach files' }, { timeout: 5_000 })).toBeTruthy();
    cleanup();
    view(detail({ allowedActs: ['set-progress', 'complete', 'add-note'] }));
    expect(screen.getByRole('textbox', { name: 'Add a progress note' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Attach files' })).toBeNull();
  });

  it('offers the completion’s evidence files only for a viewer the server lets add evidence (WT-11; §4.2)', async () => {
    view(detail());
    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText('Evidence files (optional)', {}, { timeout: 5_000 })).toBeTruthy();
    cleanup();
    view(detail({ allowedActs: ['set-progress', 'complete', 'add-note'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByRole('form', { name: 'Mark RSK-0042 complete' }, { timeout: 5_000 })).toBeTruthy();
    expect(screen.queryByText('Evidence files (optional)')).toBeNull();
  });

  it('names the reviewer Strapi serves and draws the form from the server’s act alone, never deriving either from the rating (22-26; ruling 11; D-13, D-17)', () => {
    // The executive approver named on a Moderate acceptance confirms for the delegation when Strapi allows it.
    view(detail({ ...accepted, parts: ['executive-approver'], allowedActs: ['review-decision'] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority, executiveApprover: morgan }));
    expect(screen.getByRole('form', { name: 'Review acceptance' })).toBeTruthy();
    cleanup();
    // The Admin's appetite gives Moderate an executive approval: Strapi serves the approver, and the page names them.
    view(detail({ ...accepted, decisionReview: { ...accepted.decisionReview, reviewerPart: 'executive-approver', reviewerName: 'Morgan Lee' }, parts: ['risk-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority, executiveApprover: morgan }));
    expect(screen.getByText('Morgan Lee, the executive approver, reviews this Moderate risk.')).toBeTruthy();
    cleanup();
    // A served reviewer the risk's own people would not suggest: the served name, never the risk's executive approver.
    view(detail({ ...accepted, decisionReview: { ...accepted.decisionReview, reviewerPart: 'executive-approver', reviewerName: 'Sam Approver' }, parts: ['treatment-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'Low', authority: moderateAuthority, executiveApprover: morgan }));
    expect(screen.getByText('Sam Approver reviews this Low risk as its executive approver.')).toBeTruthy();
    cleanup();
    // Nobody can review: Strapi serves no reviewer.
    view(detail({ ...accepted, decisionReview: { ...accepted.decisionReview, state: 'reviewer-missing', reviewerPart: null, reviewerName: null }, parts: ['risk-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'High', authority: moderateAuthority }));
    expect(screen.getByText('No one can review this risk until a Security Analyst reassesses it: it’s rated High and has no executive approver who can act.')).toBeTruthy();
    cleanup();
    // A served reviewer whose name is missing.
    view(detail({ ...accepted, decisionReview: { ...accepted.decisionReview, reviewerPart: 'risk-owner', reviewerName: null }, parts: ['treatment-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority }));
    expect(screen.getByText('Name not available reviews this Moderate risk as its risk owner.')).toBeTruthy();
  });

  it('sets the page title’s risk number in tabular figures (U20-02; §Typography)', () => {
    view(detail());
    expect(screen.getByRole('heading', { level: 1, name: 'RSK-0042' })).toHaveClass('tabular-nums');
  });

  it('sets each section heading on the contract’s heading role (U20-03; §Typography)', () => {
    view(detail({ decisionReview: { date: '2027-01-10', state: 'due-soon', outcome: null, opensOn: '2026-12-11', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner', reviewerName: 'Riley Chen', earlierReviews: [], earlierReviewCount: 0 } }));
    const sections = screen.getAllByRole('heading', { level: 2 });
    expect(sections.map((heading) => heading.textContent)).toEqual(expect.arrayContaining(['Treatment', 'Progress notes', 'Evidence', 'Risk details']));
    for (const heading of sections) {
      expect(heading).toHaveClass('text-heading-sm');
      expect(heading).not.toHaveClass('text-heading-md');
    }
  });

  it('spaces the page header as its loading skeleton does, so the header holds still when the page arrives (U20-05; §Spacing sm)', () => {
    const gaps = (element: Element | null) => [...(element?.classList ?? [])].filter((name) => /^gap-/.test(name));
    const { container } = view(detail());
    const header = gaps(container.querySelector('article > header'));
    cleanup();
    const skeleton = render(<OwnerRiskSkeleton />);
    expect(header).toEqual(['gap-2']);
    expect(gaps(skeleton.container.querySelector('[data-skeleton-part="header"]'))).toEqual(header);
  });

  it('draws the closed notice as an info alert (U20-06; §Color status: info, closed notice; §3.2)', () => {
    view(detail({ parts: ['control-owner'], allowedActs: [], closure: { closedOn: '2026-11-20', closedBy: riley, reason: 'Delivered' } }));
    const notice = screen.getByText('Risk closed').closest('[data-slot="alert"]');
    expect(notice).toHaveClass('border-info-border', 'bg-info-subtle');
    expect(notice).not.toHaveClass('bg-card');
  });
});

/*
 * 22-09 (ruling 12; follow-up items 6 and 7; chunk E's hand-off): the owner read's strict parser takes the risk's
 * category, Risk Type and mitigation controls, and both decision reviews' parser the earlier reviews and their count;
 * 22-22 renders them.
 */
describe('the owner read parser (22-09)', () => {
  const shape = ownerRiskDetailSchema.shape;
  const control = {
    id: 'impl-1', control: { id: 'control-1', label: 'ACCESS-1a · Establish Identities' }, controlOwner: { documentId: 'jane', displayName: 'Jane Doe' },
    status: 'Implemented', implementationDueDate: '2026-09-30', implementedDate: '2026-10-01',
  };
  const earlier = { outcome: 'confirmed', exception: true, reviewer: { documentId: 'riley', displayName: 'Riley Chen' }, part: 'risk-owner', reviewedAt: '2026-11-01T09:00:00.000Z', rationale: 'The exception still holds.' };
  const review = { date: '2027-01-10', state: 'later', outcome: 'confirmed', opensOn: '2026-12-11', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner', reviewerName: 'Riley Chen' };

  it('accepts the category, a retired Risk Type and the mitigation controls, closed', () => {
    expect(shape.category.parse('Operational')).toBe('Operational');
    expect(shape.category.parse(null)).toBeNull();
    expect(shape.riskType.parse({ id: 'type-1', name: 'Supplier risk', isActive: false })).toEqual({ id: 'type-1', name: 'Supplier risk', isActive: false });
    expect(shape.riskType.parse(null)).toBeNull();
    expect(shape.mitigationControls.parse([control, { ...control, id: 'impl-2', controlOwner: null, status: null, implementationDueDate: null, implementedDate: null }])).toHaveLength(2);
    expect(() => shape.riskType.parse({ id: 'type-1', name: 'Supplier risk' })).toThrow();
    expect(() => shape.mitigationControls.parse([{ ...control, effectivenessRating: 'Effective' }])).toThrow();
    expect(() => shape.mitigationControls.parse([{ ...control, implementedDate: '1 October 2026' }])).toThrow();
  });

  it('accepts the earlier reviews and their count on the decision review, and refuses an unknown outcome or part', () => {
    const parsed = riskPostReleaseShape.decisionReview.parse({ ...review, earlierReviews: [earlier, { ...earlier, outcome: 'not-confirmed', exception: false, reviewer: null }], earlierReviewCount: 52 });
    expect(parsed?.earlierReviewCount).toBe(52);
    expect(parsed?.earlierReviews).toHaveLength(2);
    for (const hostile of [
      { ...review, earlierReviews: [{ ...earlier, outcome: 'renewed' }], earlierReviewCount: 1 },
      { ...review, earlierReviews: [{ ...earlier, part: 'security-analyst' }], earlierReviewCount: 1 },
      { ...review, earlierReviews: [{ ...earlier, note: 'x' }], earlierReviewCount: 1 },
      { ...review, earlierReviews: Array.from({ length: 51 }, () => earlier), earlierReviewCount: 51 },
      { ...review, earlierReviews: [], earlierReviewCount: -1 },
      review,
    ]) expect(() => riskPostReleaseShape.decisionReview.parse(hostile)).toThrow();
  });
});

/*
 * Phase 22 (22-22; ruling 12; 22-UI-SPEC pilot amendment 2, follow-up item 6): the owner page's Risk details gain the
 * risk's category, Risk Type (a retired one marked) and mitigation controls, from 22-09's owner read. No analyst-only
 * fact renders.
 */
describe('the owner page’s category, Risk Type and controls (22-22; follow-up item 6)', () => {
  const controls: OwnerRiskDetail['mitigationControls'] = [
    { id: 'impl-1', control: { id: 'control-1', label: 'A.5.15 Access control' }, controlOwner: { documentId: 'jane', displayName: 'Jane Doe' }, status: 'Planned', implementationDueDate: '2027-01-31', implementedDate: null },
    { id: 'impl-2', control: { id: 'control-2', label: 'A.8.8 Technical vulnerabilities' }, controlOwner: null, status: null, implementationDueDate: null, implementedDate: '2026-10-02' },
  ];
  const details = () => within(screen.getByRole('region', { name: 'Risk details' }));
  type Scope = { getAllByRole: (role: 'term') => HTMLElement[] };
  const terms = (scope: Scope) => scope.getAllByRole('term').map((term) => term.textContent);
  const valueOf = (scope: Scope, label: string) => scope.getAllByRole('term').find((term) => term.textContent === label)?.nextElementSibling?.textContent;

  it('places Category and Risk Type after Impact and before Impacted system, then the controls after Executive approver', () => {
    view(detail({ category: 'Operational', riskType: { id: 'type-1', name: 'Access control', isActive: true }, mitigationControls: controls }));
    const listed = terms(details());
    expect(listed.indexOf('Category')).toBe(listed.indexOf('Impact') + 1);
    expect(listed.indexOf('Risk Type')).toBe(listed.indexOf('Impact') + 2);
    expect(listed.indexOf('Impacted system')).toBe(listed.indexOf('Impact') + 3);
    expect(valueOf(details(), 'Category')).toBe('Operational');
    expect(valueOf(details(), 'Risk Type')).toBe('Access control');

    const heading = details().getByRole('heading', { level: 3, name: 'Mitigation controls' });
    expect(listed.indexOf('Executive approver')).toBeLessThan(listed.indexOf('Control'));
    const groups = heading.parentElement!.querySelectorAll('dl');
    expect(groups).toHaveLength(2);
    const first = within(groups[0] as HTMLElement);
    expect(terms(first)).toEqual(['Control', 'Control owner', 'Status', 'Implementation due', 'Implemented']);
    expect(valueOf(first, 'Control')).toBe('A.5.15 Access control');
    expect(valueOf(first, 'Control owner')).toBe('Jane Doe');
    expect(valueOf(first, 'Status')).toBe('Planned');
    expect(valueOf(first, 'Implementation due')).toBe('31 Jan 2027');
    expect(valueOf(first, 'Implemented')).toBe('Not recorded');
    const second = within(groups[1] as HTMLElement);
    expect(valueOf(second, 'Control owner')).toBe('Not recorded');
    expect(valueOf(second, 'Status')).toBe('Not recorded');
    expect(valueOf(second, 'Implementation due')).toBe('Not recorded');
    expect(valueOf(second, 'Implemented')).toBe('2 Oct 2026');
    for (const analystOnly of ['Effectiveness', 'Control effectiveness', 'Evidence', 'Review date']) expect(details().queryByText(analystOnly)).toBeNull();
  });

  it('marks a retired Risk Type, and reads an absent category, Risk Type or control list as Not recorded', () => {
    view(detail({ category: 'Operational', riskType: { id: 'type-1', name: 'Access control', isActive: false }, mitigationControls: controls }));
    expect(valueOf(details(), 'Risk Type')).toBe('Access control (retired)');
    expect(details().queryByText('Retired')).toBeNull();
    cleanup();
    view(detail());
    expect(valueOf(details(), 'Category')).toBe('Not recorded');
    expect(valueOf(details(), 'Risk Type')).toBe('Not recorded');
    const heading = details().getByRole('heading', { level: 3, name: 'Mitigation controls' });
    expect(heading.nextElementSibling?.textContent).toBe('Not recorded');
  });

  it('parses the owner read closed: an unknown field on the risk’s Risk Type or a control is refused', () => {
    const { riskType, mitigationControls, category } = ownerRiskDetailSchema.shape;
    expect(category.safeParse('Operational').success).toBe(true);
    expect(riskType.safeParse({ id: 'type-1', name: 'Access control', isActive: false }).success).toBe(true);
    expect(riskType.safeParse({ id: 'type-1', name: 'Access control', isActive: true, description: 'x' }).success).toBe(false);
    expect(mitigationControls.safeParse(controls).success).toBe(true);
    expect(mitigationControls.safeParse([{ ...controls[0], effectiveness: 'Effective' }]).success).toBe(false);
  });
});

/* Phase 22 (22-22; follow-up item 7): the owner page draws `Earlier reviews ({k})` from its own read. */
describe('the owner page’s earlier reviews (22-22; follow-up item 7)', () => {
  it('draws the toggle from the owner read, and lists the earlier review once opened', () => {
    const review = { date: '2026-12-03', state: 'due-soon' as const, outcome: null, opensOn: '2026-11-26', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner' as const, reviewerName: 'Riley Chen' };
    const earlier = { outcome: 'confirmed' as const, exception: false, reviewer: { documentId: 'riley', displayName: 'Riley Chen' }, part: 'risk-owner' as const, reviewedAt: '2025-12-01T02:00:00.000Z', rationale: 'Still within appetite.' };
    view(detail({ tracking: { ...tracking, applicable: false, tracked: false, dueState: 'not-tracked' }, decisionReview: { ...review, earlierReviews: [earlier], earlierReviewCount: 1 }, parts: ['risk-owner'], allowedActs: [] }, { treatmentAction: 'Accept', residualRating: 'Moderate', authority: moderateAuthority }));
    const section = within(screen.getByRole('region', { name: 'Decision review' }));
    fireEvent.click(section.getByRole('button', { name: 'Earlier reviews (1)' }));
    expect(section.getByRole('listitem')).toHaveTextContent('Riley Chen · risk owner · 1 Dec 2025');
  });
});
