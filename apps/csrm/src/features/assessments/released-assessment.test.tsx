import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/app/assessments', useRouter: vi.fn(() => ({ replace: vi.fn() })) }));
/* 17-17: the participant view reaches the response stage's Server Actions, which run only on the server. */
vi.mock('@/features/responses/response-actions', () => ({ saveMyResponseAction: vi.fn(), submitMyResponseAction: vi.fn(), closeResponseRoundAction: vi.fn() }));

import { useRouter } from 'next/navigation';

import { TimeZoneProvider } from '@/components/csrm/local-time';
import { pageDescriptions } from '@/config/navigation/page-descriptions';
import { DecisionRecord } from '@/features/acceptance/decision-record';

import type {
  AssessmentRiskListItem,
  ControlImplementation,
  ReleasedAssessmentDetailForActor,
  ReleasedAssessmentSummary,
} from './assessment-schema';
import { ReleasedRiskDetails } from './released-risk-details';
import {
  ReleasedAssessmentDetailView,
  ReleasedAssessmentDetailSkeleton,
  ReleasedAssessmentListSkeleton,
  participantsOf,
} from './released-assessment';
import { ReleasedAssessmentList } from './released-assessment-list';
import { riskCardId } from '@/features/risk-curation/risk-curation-domain';

const releasedSummary: ReleasedAssessmentSummary = {
  documentId: 'assessment/id with spaces',
  assessmentNumber: 'ASM-0042',
  assessmentStatus: 'approved',
  summary: 'Released customer portal assessment.',
  overallRating: 'High',
  generatedDate: '2026-08-29T23:00:00.000Z',
  generatedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' },
  approvalDate: '2026-08-30T01:00:00.000Z',
  requestTitle: 'Customer portal assessment',
  riskCount: 3,
  highestResidualRating: 'Moderate',
  stage: 'released',
  parts: ['requestor'],
  ownRiskCount: 0,
  roundNumber: null,
  awaitingYourResponse: false,
  roundOpenedAt: null,
  yourResponseDraft: false,
  pendingDecideCount: 0,
  pendingApproveCount: 0,
  openContestPointCount: 0,
  viewerAnsweredPointCount: 0,
};

/* D10: the released view's projection, exactly what the view renders (no record id, generator or generation date). */
const releasedDetail: Extract<ReleasedAssessmentDetailForActor, { actor: 'participant' }> = {
  actor: 'participant',
  aiAssisted: true,
  stage: 'released',
  assessmentNumber: 'ASM-0042',
  assessmentStatus: 'approved',
  assessmentDate: '2026-08-30T01:00:00.000Z',
  nextReviewDate: '2027-02-28',
  approvalDate: '2026-08-30T01:00:00.000Z',
  summary: 'Released customer portal assessment.',
  overallRating: 'High',
  overallControlEffectiveness: 'Partially Effective',
  recommendationsSummary: 'Prioritise the planned access control.',
  overallRiskRationale: 'Internet exposure and privileged access drive the rating.',
  assessmentRequest: { documentId: 'request-42', requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', requestStatus: 'approved' },
  reviewedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' },
  approvedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' },
};

const risk: AssessmentRiskListItem = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  riskStatement: 'An attacker could misuse privileged access.',
  informationSystemImpacted: { documentId: 'system-1', name: 'Customer portal' },
  informationAssetImpacted: { documentId: 'asset-1', name: 'Customer records' },
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'Critical',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  treatmentAction: 'Treat',
  treatmentPlan: 'Enforce phishing-resistant MFA for administrators.',
  treatmentStatus: 'In Progress',
  riskOwner: { documentId: 'owner-2', displayName: 'Priya Nair' },
  treatmentOwner: { documentId: 'owner-3', displayName: 'Sam Lee' },
  targetDate: '2027-03-31',
};

const sparseRisk: AssessmentRiskListItem = {
  documentId: 'risk-2',
  riskNumber: 'RSK-0043',
  riskStatement: null,
  informationSystemImpacted: null,
  informationAssetImpacted: null,
  inherentLikelihood: null,
  highestInherentConsequence: null,
  inherentRating: null,
  residualLikelihood: null,
  highestResidualConsequence: null,
  residualRating: null,
  treatmentAction: null,
  treatmentPlan: null,
  treatmentStatus: null,
  riskOwner: null,
  treatmentOwner: null,
  targetDate: null,
};

/** The value beside a definition term, by the term's text. */
function definition(scope: HTMLElement, term: string): HTMLElement {
  const terms = within(scope).getAllByText(term, { selector: 'dt' });
  expect(terms, `exactly one ${term} row`).toHaveLength(1);
  const value = terms[0]!.nextElementSibling;
  expect(value?.tagName).toBe('DD');
  return value as HTMLElement;
}

const implementation: ControlImplementation = {
  documentId: 'implementation-1',
  control: 'control-1',
  controlSummary: {
    documentId: 'control-1',
    controlNumber: 'ACCESS-1a',
    name: 'ACCESS-1a — Establish Identities and Manage Authentication',
    framework: 'Essential Eight',
  },
  controlOwner: { documentId: 'owner-1', displayName: 'Jane Doe' },
  controlStatus: 'Planned',
  effectivenessRating: 'Partially Effective',
  evidence: 'Implementation plan approved.',
  implementationDueDate: '2026-11-30',
  implementedDate: null,
  reviewDate: '2027-01-31',
};

describe('owner-released assessment inventory', () => {
  it('renders encoded identifier RecordLinks and responsive DataTable variants', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[releasedSummary]} />);

    expect(container.querySelector('[data-slot="data-table-mobile"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="data-table-desktop"]')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'ASM-0042' })).toHaveLength(2);
    for (const link of screen.getAllByRole('link', { name: 'ASM-0042' })) {
      expect(link).toHaveAttribute('href', '/app/assessments/assessment%2Fid%20with%20spaces');
      expect(link).toHaveClass('record-link');
    }
    // The table's and the card's rating badges; the Overall rating select offers High as an option too.
    const ratings = [...container.querySelectorAll('[data-slot="data-table-desktop"], [data-slot="data-table-mobile"]')]
      .flatMap((surface) => within(surface as HTMLElement).getAllByText('High'))
      .map((rating) => rating.closest('[data-slot="badge"]'));
    expect(ratings).toHaveLength(2);
    for (const rating of ratings) {
      expect(rating).toBeInTheDocument();
      expect(rating?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    for (const title of screen.getAllByText('Customer portal assessment')) {
      expect(title.closest('a')).toBeNull();
    }
    expect(container.querySelector('tr[tabindex], article[tabindex]')).toBeNull();
  });

  /* 17.1-UI-SPEC §11.1 (17.1-16): Part adds Executive approver, Stage adds Awaiting acceptance, Response becomes Waiting for you. */
  it('offers the Part, Stage and Waiting for you filters with 17.1-UI-SPEC §11.1’s options, and no status select', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);

    const options = (name: string) => [...screen.getByRole('combobox', { name }).querySelectorAll('option')].map((option) => [option.value, option.textContent]);
    expect(options('Filter by part')).toEqual([['', 'All parts'], ['requestor', 'Requestor'], ['risk-owner', 'Risk owner'], ['executive-approver', 'Executive approver']]);
    expect(options('Filter by stage')).toEqual([['', 'All stages'], ['released-for-response', 'Released for response'], ['with-security-analyst', 'With the Security Analyst'], ['awaiting-acceptance', 'Awaiting acceptance'], ['released', 'Released']]);
    expect(options('Waiting for you')).toEqual([['', 'All'], ['response', 'Awaiting your response'], ['decision', 'Awaiting your decision']]);
    // The stage's Released replaces the status select, whose one option read Released too.
    expect(screen.queryByRole('combobox', { name: 'Filter by status' })).not.toBeInTheDocument();
  });

  /* 20-21 (D-22; 20-UI-SPEC §10 and pilot amendment 14): the type filters and the three controls are the analyst list's only. */
  it('offers the Requestor no Assessment type, Division or Business unit filter and none of the analyst list’s three controls', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);
    for (const name of ['Assessment type', 'Assigned to', 'Contest points', 'Peer approval']) expect(screen.queryByRole('combobox', { name })).not.toBeInTheDocument();
    for (const name of ['Division', 'Business unit']) expect(screen.queryByRole('textbox', { name })).not.toBeInTheDocument();
  });

  /* UL-08 (design direction §4 sizing): each select is a 44px touch target below 768px and 36px from 768px. */
  it('sizes the Part, Stage, Waiting for you and Overall rating selects as touch targets below 768px (UL-08)', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);
    for (const name of ['Filter by part', 'Filter by stage', 'Waiting for you', 'Filter by overall rating']) {
      const classes = screen.getByRole('combobox', { name }).className.split(/\s+/);
      expect(classes, name).toEqual(expect.arrayContaining(['h-11', 'md:h-9']));
      expect(classes, name).not.toContain('h-9');
    }
  });

  it('labels the status filter chip from the shared mapping, never with the stored value', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} query={{ q: '', status: 'approved', sort: 'generatedDate:desc', page: 1, pageSize: 25 }} />);

    // The chip agrees with the option beside it: the stored approved reads Released (CONTEXT.md).
    const chip = screen.getByRole('button', { name: 'Remove Status filter' }).parentElement;
    expect(chip).toHaveTextContent('Status: Released');
    expect(chip).not.toHaveTextContent(/approved/i);
  });

  it('renders deliberate loading, empty, error, and permission states', () => {
    const { rerender } = render(<ReleasedAssessmentListSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading risk assessments' })).toBeInTheDocument();

    rerender(<ReleasedAssessmentList assessments={[]} />);
    expect(screen.getByText('No risk assessments yet')).toBeInTheDocument();
    expect(screen.getByText('Risk assessments appear here when a Security Analyst releases one for your response, or releases one you requested.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    rerender(<ReleasedAssessmentList assessments={[]} state="error" />);
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load risk assessments');

    rerender(<ReleasedAssessmentList assessments={[]} state="permission" />);
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to risk assessments');
  });

  it('has no mutation affordance and routes only through the Requestor released inventory service', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[releasedSummary]} />);

    // The inventory gained read-only search and filter controls, so a blanket
    // "no controls" assertion no longer expresses the rule. What must stay true
    // is that none of them can mutate an assessment: a Next.js server action
    // surfaces as an action/formaction attribute, and navigation-only search
    // never has one.
    for (const control of container.querySelectorAll('form, button, input')) {
      expect(control.hasAttribute('action')).toBe(false);
      expect(control.hasAttribute('formaction')).toBe(false);
    }
    const controlNames = [...container.querySelectorAll('input, textarea, select, button')]
      .map((control) => control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '');
    expect(controlNames).toEqual([
      'Search risk assessments',
      'Search',
      'Filter by part',
      'Filter by stage',
      'Waiting for you',
      'Filter by overall rating',
      'Use compact density',
      'Sort by Assessment',
      'Sort by Released',
      'Rows per page',
      'Previous page',
      'Next page',
    ]);

    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments/page.tsx'), 'utf8');
    expect(route).toContain('listMyRiskAssessments');
    expect(route).not.toContain('listAnalystAssessments');
    expect(route).not.toContain('assessmentStatus ===');
  });
});

/*
 * UI-D29, D-55 and UI-SPEC §7.2: My risk assessments identifies each assessment by its request's title, reads its
 * release date in the viewer's zone in the long form, and narrows by overall rating, which a Home rating chip opens.
 */
describe('My risk assessments columns and overall rating filter', () => {
  function desktopRows(container: HTMLElement) {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]');
    expect(table).not.toBeNull();
    return within(table as HTMLElement).getAllByRole('row');
  }

  it('heads Assessment, Request title, Stage, Your part, Overall rating and Released, the release date long and local', () => {
    const { container } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <ReleasedAssessmentList assessments={[{ ...releasedSummary, approvalDate: '2026-09-26T23:30:00.000Z' }]} />
      </TimeZoneProvider>,
    );
    const [header, row] = desktopRows(container);

    expect(within(header).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Assessment', 'Request title', 'Stage', 'Your part', 'Overall rating', 'Released',
    ]);
    const cells = within(row).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual(['ASM-0042', 'Customer portal assessment', 'Released', 'Requestor', 'High', '27 September 2026']);
    expect(within(cells[5]).getByText('27 September 2026').tagName).toBe('TIME');
    expect(screen.queryByText('Released customer portal assessment.')).not.toBeInTheDocument();
  });

  it('wraps the request title as a long-text column and reads Not recorded when the request has none', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...releasedSummary, requestTitle: null }]} />);
    const title = within(desktopRows(container)[1]).getAllByRole('cell')[1];

    expect(title).toHaveClass('whitespace-normal');
    expect(within(title).getByText('Not recorded')).toHaveClass('line-clamp-2');
  });

  it('shows the number with its stage, the request title, the part, and the long local release date with the rating on each card', () => {
    const { container } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <ReleasedAssessmentList assessments={[{ ...releasedSummary, approvalDate: '2026-09-26T23:30:00.000Z' }]} />
      </TimeZoneProvider>,
    );
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    const lines = [...card.children] as HTMLElement[];

    expect(lines).toHaveLength(4);
    expect(within(lines[0]).getByRole('link', { name: 'ASM-0042' })).toBeInTheDocument();
    expect(within(lines[0]).getByText('Released').closest('[data-slot="badge"]')).not.toBeNull();
    expect(lines[1]).toHaveTextContent(/^Customer portal assessment$/);
    expect(lines[2]).toHaveTextContent(/^Your part: Requestor$/);
    expect(lines[3]).toHaveTextContent(/^Released 27 September 2026\s*High$/);
    expect(within(lines[3]).getByText('High').closest('[data-slot="badge"]')).not.toBeNull();
  });

  it('offers an Overall rating select, preselected and shown as a chip from the URL, and clears it with the other filters', () => {
    const replace = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ replace } as unknown as ReturnType<typeof useRouter>);
    const { rerender } = render(<ReleasedAssessmentList assessments={[releasedSummary]} />);
    const rating = screen.getByRole('combobox', { name: 'Filter by overall rating' });

    expect(rating.closest('label')?.firstChild?.textContent).toBe('Overall rating');
    expect([...rating.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['All ratings', ''], ['Low', 'Low'], ['Moderate', 'Moderate'], ['High', 'High'], ['Critical', 'Critical'],
    ]);
    fireEvent.change(rating, { target: { value: 'Critical' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?overallRating=Critical&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<ReleasedAssessmentList assessments={[releasedSummary]} query={{ q: 'portal', sort: 'generatedDate:desc', page: 1, pageSize: 25, overallRating: 'High' }} />);
    expect(screen.getByRole('combobox', { name: 'Filter by overall rating' })).toHaveValue('High');
    expect(screen.getByRole('button', { name: 'Remove Overall rating filter' }).parentElement).toHaveTextContent('Overall rating: High');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Overall rating filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?q=portal&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });
});

/*
 * Plan 17-18 (D-28; 17-UI-SPEC §14.1; SC2): My risk assessments lists every assessment the person takes part in, with
 * its stage, their part, the awaited response's link, and the Part, Stage and Response filters.
 */
describe('My risk assessments: every participation with its stage and part (17-18)', () => {
  const awaited = {
    ...releasedSummary,
    documentId: 'assessment-2',
    assessmentNumber: 'ASM-0043',
    assessmentStatus: 'in-review',
    overallRating: 'Moderate',
    approvalDate: null,
    requestTitle: 'Payroll access review',
    stage: 'released-for-response',
    parts: ['risk-owner'],
    ownRiskCount: 2,
    roundNumber: 1,
    awaitingYourResponse: true,
    roundOpenedAt: '2026-11-05T01:00:00.000Z',
    yourResponseDraft: false,
    pendingDecideCount: 0,
    pendingApproveCount: 0,
  } satisfies ReleasedAssessmentSummary;
  const query = { q: '', sort: 'generatedDate:desc', page: 1, pageSize: 25 } as const;

  function desktopCells(container: HTMLElement) {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    return within(within(table).getAllByRole('row')[1]).getAllByRole('cell');
  }

  it('shows the stage badge, the awaited round’s link to the response, the part, and Not released before release', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[awaited]} />);
    const cells = desktopCells(container);

    expect(cells.map((cell) => cell.textContent)).toEqual(['ASM-0043', 'Payroll access review', 'Released for responseRespond to round 1', 'Risk owner · 2 risks', 'Not released', 'Not released']);
    expect(within(cells[2]).getByText('Released for response').closest('[data-slot="badge"]')).not.toBeNull();
    expect(within(cells[2]).getByRole('link', { name: 'Respond to round 1' })).toHaveAttribute('href', '/app/assessments/assessment-2#your-response');
    expect(within(cells[4]).queryByText('Moderate')).not.toBeInTheDocument();
  });

  /* UL-16: a released row whose release date is missing reads Not recorded on both layouts, never Not released. */
  it('reads a released row with no release date as Not recorded on both layouts (UL-16)', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...releasedSummary, approvalDate: null }]} />);
    expect(desktopCells(container)[5]).toHaveTextContent(/^Not recorded$/);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect(card).toHaveTextContent('Released Not recorded');
    expect(card).not.toHaveTextContent('Not released');
  });

  it('links the number and the response to the analyst page for a viewer who may review assessments (WD-01; D-27)', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[awaited]} opensAnalystPage />);
    const cells = desktopCells(container);
    expect(within(cells[0]).getByRole('link', { name: 'ASM-0043' })).toHaveAttribute('href', '/app/review/assessments/assessment-2');
    expect(within(cells[2]).getByRole('link', { name: 'Respond to round 1' })).toHaveAttribute('href', '/app/review/assessments/assessment-2#your-response');
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]') as HTMLElement;
    expect(within(card).getByRole('link', { name: 'ASM-0043' })).toHaveAttribute('href', '/app/review/assessments/assessment-2');
    expect(within(card).getByRole('link', { name: 'Respond to round 1' })).toHaveAttribute('href', '/app/review/assessments/assessment-2#your-response');
  });

  it('reads a masked rating before release as Not released, on both layouts (open item 2)', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...awaited, overallRating: null }]} />);
    expect(desktopCells(container)[4]).toHaveTextContent(/^Not released$/);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]') as HTMLElement;
    expect(within(card).queryByText('Rating not recorded')).not.toBeInTheDocument();
  });

  it('names both parts, one owned risk in the singular, and offers no response link once nothing is awaited', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...awaited, stage: 'with-security-analyst', parts: ['requestor', 'risk-owner'], ownRiskCount: 1, awaitingYourResponse: false }]} />);
    const cells = desktopCells(container);

    expect(cells[2]).toHaveTextContent(/^With the Security Analyst$/);
    expect(cells[3]).toHaveTextContent(/^Requestor · Risk owner · 1 risk$/);
    expect(screen.queryByRole('link', { name: /^Respond to round/ })).not.toBeInTheDocument();
  });

  it('shows the number with the stage, the title, the part and the response link on an awaited card, with no release line', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[awaited]} />);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    const lines = [...card.children] as HTMLElement[];

    expect(lines.map((line) => line.textContent)).toEqual(['ASM-0043Released for response', 'Payroll access review', 'Your part: Risk owner · 2 risks', 'Respond to round 1']);
    expect(within(lines[3]).getByRole('link', { name: 'Respond to round 1' })).toHaveAttribute('href', '/app/assessments/assessment-2#your-response');
  });

  it('writes the Part, Stage and Waiting for you filters to the address, shows their chips, and clears them with the others', () => {
    const replace = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ replace } as unknown as ReturnType<typeof useRouter>);
    const { rerender } = render(<ReleasedAssessmentList assessments={[awaited]} query={query} />);

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by part' }), { target: { value: 'risk-owner' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?part=risk-owner&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by stage' }), { target: { value: 'released-for-response' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?stage=released-for-response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Waiting for you' }), { target: { value: 'response' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?awaiting=response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Waiting for you' }), { target: { value: 'decision' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?awaiting=decision&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<ReleasedAssessmentList assessments={[awaited]} query={{ ...query, part: 'risk-owner', stage: 'released-for-response', awaiting: 'response' }} />);
    expect(screen.getByRole('combobox', { name: 'Filter by part' })).toHaveValue('risk-owner');
    expect(screen.getByRole('combobox', { name: 'Filter by stage' })).toHaveValue('released-for-response');
    expect(screen.getByRole('combobox', { name: 'Waiting for you' })).toHaveValue('response');
    const chips = screen.getAllByRole('button', { name: /^Remove .+ filter$/ }).map((button) => button.parentElement?.textContent?.trim());
    expect(chips).toEqual(['Part: Risk owner', 'Stage: Released for response', 'Waiting for you: Awaiting your response']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Waiting for you filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?part=risk-owner&stage=released-for-response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  /*
   * Plan 17.1-16 (D-50; 17.1-UI-SPEC §11.1): while the viewer has acts in the open acceptance round, the Stage cell and
   * the phone card carry the acceptance stage and one step to their decisions; the executive approver is a part.
   */
  const deciding = {
    ...awaited,
    documentId: 'assessment-3',
    assessmentNumber: 'ASM-0044',
    requestTitle: 'Vendor portal acceptance',
    stage: 'awaiting-acceptance',
    parts: ['risk-owner'],
    ownRiskCount: 2,
    awaitingYourResponse: false,
    roundOpenedAt: null,
    pendingDecideCount: 2,
    pendingApproveCount: 0,
  } satisfies ReleasedAssessmentSummary;
  const approving = { ...deciding, documentId: 'assessment-4', assessmentNumber: 'ASM-0045', parts: ['executive-approver'], ownRiskCount: 0, pendingDecideCount: 0, pendingApproveCount: 1 } satisfies ReleasedAssessmentSummary;

  it('shows Awaiting acceptance with Decide 2 risks under it, linking to the viewer’s decisions', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[deciding]} />);
    const cells = desktopCells(container);

    expect(cells.map((cell) => cell.textContent)).toEqual(['ASM-0044', 'Vendor portal acceptance', 'Awaiting acceptanceDecide 2 risks', 'Risk owner · 2 risks', 'Not released', 'Not released']);
    expect(within(cells[2]).getByText('Awaiting acceptance').closest('[data-slot="badge"]')).not.toBeNull();
    expect(within(cells[2]).getByRole('link', { name: 'Decide 2 risks' })).toHaveAttribute('href', '/app/assessments/assessment-3#your-decisions');
    expect(within(cells[2]).getByRole('link', { name: 'Decide 2 risks' })).toHaveClass('font-medium');
  });

  it('names the executive approver’s part and links Approve 1 decision, on the row and the phone card', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[approving]} />);
    const cells = desktopCells(container);

    expect(cells[3]).toHaveTextContent(/^Executive approver$/);
    expect(within(cells[2]).getByRole('link', { name: 'Approve 1 decision' })).toHaveAttribute('href', '/app/assessments/assessment-4#your-decisions');
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    const lines = [...card.children] as HTMLElement[];
    expect(lines.map((line) => line.textContent)).toEqual(['ASM-0045Awaiting acceptance', 'Vendor portal acceptance', 'Your part: Executive approver', 'Approve 1 decision']);
    expect(within(lines[3]).getByRole('link', { name: 'Approve 1 decision' })).toHaveAttribute('href', '/app/assessments/assessment-4#your-decisions');
    // The phone card's action link is a 44px touch target below 768px.
    expect(within(lines[3]).getByRole('link', { name: 'Approve 1 decision' })).toHaveClass('min-h-11', 'md:min-h-6');
  });

  /* Phase 17.2 (17.2-14; 17.1-UI-SPEC §11.1; 17.2-PLAN-CHECK ruling 7): Your part counts the risks the viewer approves. */
  it('reads Executive approver · {k} risks from the served count, and Executive approver alone without it', () => {
    const counted = render(<ReleasedAssessmentList assessments={[{ ...approving, executiveApproverRiskCount: 2 }]} />);
    expect(desktopCells(counted.container)[3]).toHaveTextContent(/^Executive approver · 2 risks$/);
    const card = counted.container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect(card).toHaveTextContent('Your part: Executive approver · 2 risks');
    counted.unmount();
    const one = render(<ReleasedAssessmentList assessments={[{ ...approving, executiveApproverRiskCount: 1 }]} />);
    expect(desktopCells(one.container)[3]).toHaveTextContent(/^Executive approver · 1 risk$/);
    one.unmount();
    const { container } = render(<ReleasedAssessmentList assessments={[approving]} />);
    expect(desktopCells(container)[3]).toHaveTextContent(/^Executive approver$/);
  });

  /* Phase 17.2 (17.2-14; D-16; 17.2-UI-SPEC §11 and pilot amendment 2): the contest captions under the Stage badge. */
  it('captions the open points and links the viewer’s answered points with the query before the fragment', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...deciding, openContestPointCount: 1, viewerAnsweredPointCount: 2 }]} />);
    const stage = desktopCells(container)[2]!;
    expect(within(stage).getByText('1 open contest point')).toBeInTheDocument();
    const answered = within(stage).getByRole('link', { name: '2 of your points answered' });
    expect(answered).toHaveAttribute('href', '/app/assessments/assessment-3?mine=1&points=answered#contest-points');
    for (const link of container.querySelectorAll('a[href]')) expect(link.getAttribute('href')).not.toMatch(/#[^?]*\?/);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect(within(card).getByText('1 open contest point')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '2 of your points answered' })).toHaveAttribute('href', '/app/assessments/assessment-3?mine=1&points=answered#contest-points');
    /* WH-12: 17.2-UI-SPEC Typography, `tabular-nums` on every count, at both widths. */
    for (const scope of [stage, card]) {
      expect(within(scope).getByText('1 open contest point')).toHaveClass('tabular-nums');
      expect(within(scope).getByRole('link', { name: '2 of your points answered' })).toHaveClass('tabular-nums');
    }
  });

  it('shows neither caption at zero, and names open points in the plural', () => {
    const none = render(<ReleasedAssessmentList assessments={[deciding]} />);
    expect(none.container.textContent).not.toMatch(/open contest point|of your points answered/);
    none.unmount();
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...deciding, openContestPointCount: 3, viewerAnsweredPointCount: 0 }]} />);
    expect(within(desktopCells(container)[2]!).getByText('3 open contest points')).toBeInTheDocument();
    expect(container.textContent).not.toContain('of your points answered');
  });

  /* 17.2-PLAN-CHECK ruling 23: after a return the round no longer waits on the viewer; the list shows the open points only. */
  it('reads a returned round as the analyst’s rework: the open points, and no decision link', () => {
    const returned = { ...deciding, stage: 'with-security-analyst', pendingDecideCount: 0, pendingApproveCount: 0, openContestPointCount: 2, viewerAnsweredPointCount: 0 } satisfies ReleasedAssessmentSummary;
    const { container } = render(<ReleasedAssessmentList assessments={[returned]} />);
    const stage = desktopCells(container)[2]!;
    expect(within(stage).getByText('With the Security Analyst')).toBeInTheDocument();
    expect(within(stage).getByText('2 open contest points')).toBeInTheDocument();
    expect(within(stage).queryByRole('link', { name: /^Decide/ })).toBeNull();
  });

  it('links both acts once when the viewer decides and approves, and the analyst page for a reviewer (D-27)', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...deciding, parts: ['risk-owner', 'executive-approver'], pendingDecideCount: 1, pendingApproveCount: 1 }]} opensAnalystPage />);
    const cells = desktopCells(container);

    expect(cells[3]).toHaveTextContent(/^Risk owner · 2 risks · Executive approver$/);
    expect(within(cells[2]).getAllByRole('link')).toHaveLength(1);
    // Code review WL-01: one phrase, as Home's line 3 and Strapi's next action word the same acts.
    expect(within(cells[2]).getByRole('link', { name: 'Decide 1 risk and approve 1 decision' })).toHaveAttribute('href', '/app/review/assessments/assessment-3#your-decisions');
  });

  it('offers no decision link once nothing waits on the viewer, and reads a released row as Released', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[{ ...deciding, pendingDecideCount: 0 }, releasedSummary]} query={{ ...query, stage: 'released' }} />);

    expect(screen.queryByRole('link', { name: /^(Decide|Approve) / })).not.toBeInTheDocument();
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    expect(within(within(table).getAllByRole('row')[2]).getAllByRole('cell')[2]).toHaveTextContent(/^Released$/);
  });

  it('shows awaiting=me, the sidebar’s and Home’s link, as both kinds of waiting, each a chip that leaves the other', () => {
    const replace = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ replace } as unknown as ReturnType<typeof useRouter>);
    render(<ReleasedAssessmentList assessments={[deciding, awaited]} query={{ ...query, awaiting: 'me' }} />);

    // The select holds no single kind, so it shows none of its options as chosen.
    expect(screen.getByRole('combobox', { name: 'Waiting for you' })).toHaveValue('me');
    const chips = screen.getAllByRole('button', { name: /^Remove .+ filter$/ }).map((button) => button.parentElement?.textContent?.trim());
    expect(chips).toEqual(['Waiting for you: Awaiting your response', 'Waiting for you: Awaiting your decision']);
    const [removeResponse, removeDecision] = screen.getAllByRole('button', { name: 'Remove Waiting for you filter' });
    fireEvent.click(removeResponse);
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?awaiting=decision&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(removeDecision);
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?awaiting=response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('totals the list from the served pagination, equal to its rows and to the sidebar figure (X-10)', () => {
    const { container } = render(<ReleasedAssessmentList assessments={[deciding, awaited]} pagination={{ page: 1, pageSize: 25, pageCount: 1, total: 2 }} query={{ ...query, awaiting: 'me' }} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('2 results')).toBeInTheDocument();
  });

  /* Code review WL-08: the sentence is held once, in pageDescriptions, which the three files read. */
  it('describes the three parts on the page and its loading and error boundaries alike (17.1-UI-SPEC §11.1)', () => {
    const description = 'Risk assessments you take part in, as the Requestor, a risk owner or an executive approver. Open one to read it, respond when asked, and decide your risks when it’s submitted for acceptance.';
    expect(pageDescriptions.myRiskAssessments).toBe(description);
    for (const file of ['page.tsx', 'loading.tsx', 'error.tsx']) {
      const source = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments', file), 'utf8');
      expect(source, file).toContain('description={pageDescriptions.myRiskAssessments}');
    }
  });

  it('shows the shared filtered empty state with Clear filters and no first-use line', () => {
    render(<ReleasedAssessmentList assessments={[]} query={{ ...query, awaiting: 'me' }} />);

    expect(screen.getByText('No risk assessments match these filters')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Risk assessments appear here/)).not.toBeInTheDocument();
  });
});

describe('immutable released assessment detail', () => {
  it('renders all fields available from the strict released assessment projection', () => {
    render(
      <ReleasedAssessmentDetailView
        assessment={releasedDetail}
        controlsByRisk={{ [risk.documentId]: [implementation] }}
        risks={[risk]}
        state="populated"
      />,
    );

    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    expect(within(view).getByRole('heading', { level: 2, name: 'Assessment overview' })).toHaveClass('text-heading-md');
    expect(within(view).getByRole('heading', { level: 2, name: 'Identified risks' })).toHaveClass('text-heading-md');
    // UI-SPEC §15.2: h2 Identified risks, h3 per Risk, h4 per group, so no level is skipped.
    expect(within(view).getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
    for (const group of ['Ratings', 'Ownership and treatment', 'Mitigation control implementations']) {
      expect(within(view).getByRole('heading', { level: 4, name: group })).toHaveClass('text-heading-sm');
    }
    expect(within(view).getByRole('region', { name: 'Mitigation control implementations' })).toBeInTheDocument();
    for (const value of [
      'Released customer portal assessment.',
      'Internet exposure and privileged access drive the rating.',
      'Prioritise the planned access control.',
      'Partially Effective',
      'Bob Doe',
      'An attacker could misuse privileged access.',
      'Critical',
      'Moderate',
      'Jane Doe',
      'Planned',
      'Implementation plan approved.',
    ]) {
      expect(within(view).getAllByText(value).length).toBeGreaterThan(0);
    }
    expect(within(view).getByText('28 February 2027')).toBeInTheDocument();
    expect(within(view).getByText('30 November 2026')).toBeInTheDocument();
    expect(within(view).getByText('31 January 2027')).toBeInTheDocument();
    expect(within(view).getByRole('link', { name: 'RAR-2026-0042 · Customer portal security assessment' })).toHaveAttribute('href', '/app/requests/request-42');
    expect(within(view).getByRole('heading', { name: 'Current lifecycle state: Released' })).toBeInTheDocument();
    // UI-SPEC §15.1 and §15.3: the release is named as a release, and the description says what the list holds.
    expect(definition(view, 'Release date')).toBeInTheDocument();
    expect(definition(view, 'Released by')).toHaveTextContent(/^Bob Doe$/);
    expect(within(view).queryByText('Approval date')).not.toBeInTheDocument();
    expect(within(view).queryByText('Approved by')).not.toBeInTheDocument();
    expect(within(view).getByText('Each Risk with its ratings, treatment and the controls that mitigate it.')).toBeInTheDocument();
    expect(view.textContent).not.toMatch(/authoritative/i);
  });

  /*
   * Phase 20 (20-22; D-06; 20-UI-SPEC §8): the analyst's released record reads as released, says so once under
   * Identified risks, and links each risk number to its living state in the Risk register. Its values stay the
   * released read's. A participant's page keeps its own caption (20-18) and no register link.
   */
  it('captions the analyst’s released record and links each risk number to the register risk detail (D-06; §8)', () => {
    render(<ReleasedAssessmentDetailView assessment={{ ...releasedDetail, actor: 'analyst' }} controlsByRisk={{ [risk.documentId]: [implementation] }} risks={[risk]} state="populated" />);
    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    expect(within(view).getByText('Risks as they stood at release. The Risk register shows each risk now.')).toBeInTheDocument();
    const heading = within(view).getByRole('heading', { level: 3, name: 'RSK-0042' });
    expect(within(heading).getByRole('link', { name: 'RSK-0042' })).toHaveAttribute('href', `/app/risks/${encodeURIComponent(risk.documentId)}`);
    // The released read's values, unchanged.
    expect(within(view).getAllByText('Implementation plan approved.').length).toBeGreaterThan(0);
  });

  it('gives a Requestor reading the same view neither the analyst’s caption nor a register link', () => {
    render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{ [risk.documentId]: [implementation] }} risks={[risk]} state="populated" />);
    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    expect(within(view).queryByText(/The Risk register shows each risk now\./)).toBeNull();
    expect(within(within(view).getByRole('heading', { level: 3, name: 'RSK-0042' })).queryByRole('link')).toBeNull();
  });

  /* UAT-032 (12-UI-SPEC §10, D-23): the Requestor learns that AI assisted and an analyst reviewed, and nothing more. */
  it('tells the Requestor that AI assisted and a Security Analyst reviewed, with no generator row', () => {
    const { container } = render(<ReleasedAssessmentDetailView assessment={releasedDetail} risks={[risk]} controlsByRisk={{ [risk.documentId]: [implementation] }} state="populated" />);
    const overview = screen.getByRole('heading', { level: 2, name: 'Assessment overview' }).parentElement as HTMLElement;
    const notice = within(overview).getByText('AI helped prepare the first draft of this assessment. A Security Analyst reviewed it before releasing it to you.');
    expect(notice.parentElement?.querySelector('svg.lucide-sparkles')).toHaveAttribute('aria-hidden', 'true');
    expect(within(overview).queryByText('Generated by')).not.toBeInTheDocument();
    expect(definition(overview, 'Reviewed by')).toHaveTextContent(/^Bob Doe$/);
    expect(definition(overview, 'Released by')).toHaveTextContent(/^Bob Doe$/);
    expect(container.textContent).not.toMatch(/AI proposed|Provider|Model|run-/);
  });

  /* IN-302 (12-UI-SPEC §10.1, §10.2): the notice speaks to the Requestor; an analyst reading this view is not its recipient. */
  it('shows the AI notice to the Requestor only, never to an analyst reading the released view', () => {
    // FE4-01: the analyst's parse now keeps the AI fact for the paper; the screen still never shows them the sentence.
    render(<ReleasedAssessmentDetailView assessment={{ ...releasedDetail, aiAssisted: true, actor: 'analyst' }} risks={[risk]} controlsByRisk={{ [risk.documentId]: [implementation] }} state="populated" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Assessment overview' })).toBeInTheDocument();
    expect(screen.queryByText(/AI helped prepare/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('releasing it to you');
  });

  it('shows no AI notice for an assessment written without AI', () => {
    render(<ReleasedAssessmentDetailView assessment={{ ...releasedDetail, aiAssisted: false }} risks={[risk]} controlsByRisk={{ [risk.documentId]: [implementation] }} state="populated" />);
    expect(screen.queryByText(/AI helped prepare/)).not.toBeInTheDocument();
  });

  it('shows the assessment and release dates in the viewer’s local time and keeps calendar dates as stored (D-19)', () => {
    // 15:30 UTC on 30 August is 01:30 on 31 August in Brisbane: only a zone-aware render shows the 31st.
    const lateUtc: ReleasedAssessmentDetailForActor = {
      ...releasedDetail,
      assessmentDate: '2026-08-30T15:30:00.000Z',
      approvalDate: '2026-08-30T15:30:00.000Z',
    };
    const { unmount } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <ReleasedAssessmentDetailView assessment={lateUtc} controlsByRisk={{}} risks={[risk]} state="populated" />
      </TimeZoneProvider>,
    );

    let view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    for (const term of ['Assessment date', 'Release date']) {
      const value = definition(view, term);
      expect(value, term).toHaveTextContent(/^31 August 2026$/);
      expect(value.querySelector('time'), term).toHaveAttribute('dateTime', '2026-08-30T15:30:00.000Z');
    }
    expect(definition(view, 'Next review date')).toHaveTextContent(/^28 February 2027$/);
    expect(definition(view, 'Target date')).toHaveTextContent(/^31 March 2027$/);
    unmount();

    // Before the zone is known the instant renders in UTC, and a date-only render carries no label.
    render(<ReleasedAssessmentDetailView assessment={lateUtc} controlsByRisk={{}} risks={[risk]} state="populated" />);
    view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    expect(definition(view, 'Release date')).toHaveTextContent(/^30 August 2026$/);
  });

  it('renders a contract mismatch as the ordinary error state and never names the operation on the page (UI-SPEC §15.3)', () => {
    render(<ReleasedAssessmentDetailView state="contract-mismatch" />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load this risk assessment');
    // UL-05: the shared error state's own line, with its Try again button.
    expect(alert).toHaveTextContent('Please try again. If the problem continues, contact your administrator.');
    expect(document.body.textContent).not.toMatch(/contract|GET \/v1/i);

    const view = readFileSync(resolve(process.cwd(), 'src/features/assessments/released-assessment.tsx'), 'utf8');
    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments/[documentId]/page.tsx'), 'utf8');
    expect(view).not.toContain('Response contract mismatch');
    expect(view).not.toContain('diagnosticOperation');
    expect(route).not.toContain('diagnosticOperation');
  });

  it('names each mitigation control by its number and title, never by its internal id (D-34, D-36)', () => {
    const untitled: ControlImplementation = {
      ...implementation,
      documentId: 'implementation-2',
      control: 'control-2',
      controlSummary: { documentId: 'control-2', controlNumber: '5.1', name: '5.1', framework: 'ISO/IEC 27001 Information security management systems — Annex A' },
    };
    const unnamed: ControlImplementation = { ...implementation, documentId: 'implementation-3', control: 'control-3', controlSummary: null };
    render(
      <ReleasedAssessmentDetailView
        assessment={releasedDetail}
        controlsByRisk={{ [risk.documentId]: [implementation, untitled, unnamed] }}
        risks={[risk]}
        state="populated"
      />,
    );

    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    const controls = within(view).getAllByText('Control', { selector: 'dt' }).map((term) => term.nextElementSibling?.textContent);
    expect(controls).toEqual([
      'ACCESS-1a · Establish Identities and Manage Authentication',
      '5.1 · ISO/IEC 27001 Information security management systems — Annex A',
      'Not recorded',
    ]);
    expect(within(view).queryByText('Control reference')).not.toBeInTheDocument();
    for (const internalId of ['control-1', 'control-2', 'control-3', 'implementation-1']) {
      expect(view.textContent).not.toContain(internalId);
    }
  });

  it('shows each Risk’s system, asset, ratings, treatment and owners, never an internal id (D-34, UI-SPEC §15.2)', () => {
    render(
      <ReleasedAssessmentDetailView
        assessment={releasedDetail}
        controlsByRisk={{ [risk.documentId]: [implementation] }}
        risks={[risk]}
        state="populated"
      />,
    );

    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    expect(definition(view, 'Information system impacted')).toHaveTextContent(/^Customer portal$/);
    expect(definition(view, 'Information asset impacted')).toHaveTextContent(/^Customer records$/);
    expect(definition(view, 'Inherent likelihood')).toHaveTextContent(/^Likely$/);
    expect(definition(view, 'Highest inherent consequence')).toHaveTextContent(/^Major$/);
    expect(definition(view, 'Inherent risk rating').querySelector('[data-slot="badge"]')).toHaveTextContent('Critical');
    expect(definition(view, 'Residual likelihood')).toHaveTextContent(/^Possible$/);
    expect(definition(view, 'Highest residual consequence')).toHaveTextContent(/^Moderate$/);
    expect(definition(view, 'Residual risk rating').querySelector('[data-slot="badge"]')).toHaveTextContent('Moderate');
    expect(definition(view, 'Risk owner')).toHaveTextContent(/^Priya Nair$/);
    expect(definition(view, 'Treatment owner')).toHaveTextContent(/^Sam Lee$/);
    expect(definition(view, 'Treatment action')).toHaveTextContent(/^Treat$/);
    expect(definition(view, 'Treatment status').querySelector('[data-slot="badge"]')).toHaveTextContent('In progress');
    // A calendar date stays a calendar date (D-19).
    expect(definition(view, 'Target date')).toHaveTextContent(/^31 March 2027$/);
    expect(definition(view, 'Treatment plan')).toHaveTextContent(/^Enforce phishing-resistant MFA for administrators\.$/);
    for (const internalId of ['risk-1', 'system-1', 'asset-1', 'owner-2', 'owner-3', 'control-1', 'implementation-1']) {
      expect(view.textContent).not.toContain(internalId);
    }
  });

  it('reads an absent fact as plain Not recorded, never as a badge', () => {
    render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{}} risks={[sparseRisk]} state="populated" />);

    const view = screen.getByRole('article', { name: 'Released risk assessment ASM-0042' });
    for (const term of [
      'Information system impacted', 'Information asset impacted', 'Inherent likelihood', 'Highest inherent consequence',
      'Inherent risk rating', 'Residual likelihood', 'Highest residual consequence', 'Residual risk rating', 'Risk owner',
      'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment plan',
    ]) {
      const value = definition(view, term);
      expect(value, term).toHaveTextContent(/^Not recorded$/);
      expect(value.querySelector('[data-slot="badge"]'), term).toBeNull();
    }
    expect(within(view).getByText('No mitigation control implementations are recorded.')).toBeInTheDocument();
  });

  it('lays a Risk out in one column, two from 640px and three from 1024px, with micro-labels and wide plan rows', () => {
    const { container } = render(<ReleasedRiskDetails groupHeadingLevel={4} implementations={[implementation]} risk={risk} />);

    const lists = [...container.querySelectorAll('dl')];
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(list).toHaveClass('grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3');
    }
    for (const term of container.querySelectorAll('dt')) expect(term).toHaveClass('micro-label');
    for (const value of container.querySelectorAll('dd')) expect(value).toHaveClass('text-sm');
    for (const wide of ['Treatment plan', 'Evidence']) {
      expect(screen.getByText(wide, { selector: 'dt' }).parentElement).toHaveClass('sm:col-span-2', 'lg:col-span-3');
    }
  });

  it('takes its group heading level from its page, so the analyst’s read-only editor uses h3', () => {
    render(<ReleasedRiskDetails groupHeadingLevel={3} implementations={[]} risk={risk} />);

    for (const group of ['Ratings', 'Ownership and treatment', 'Mitigation control implementations']) {
      expect(screen.getByRole('heading', { level: 3, name: group })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
  });

  /*
   * UL-14: the parse always gives a participant its `participation`, so these two tests drive the participant branch with
   * one, as production does (the generic branch is the analyst actor's).
   */
  const withParticipation = (detail: ReleasedAssessmentDetailForActor) => ({
    ...detail,
    participation: {
      parts: ['requestor'], ownRiskIds: [], requestorName: 'Jane Doe', responseRound: null,
      request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
    },
  }) as unknown as ReleasedAssessmentDetailForActor;

  /* Phase 17 (17-UI-SPEC §6.1, UI-D6): participants read before release, so the page is titled Risk assessment. */
  it('titles the participant page Risk assessment and keeps the article named for its number', () => {
    render(<ReleasedAssessmentDetailView assessment={withParticipation(releasedDetail)} controlsByRisk={{}} risks={[risk]} state="populated" />);
    const view = screen.getByRole('article', { name: 'Risk assessment ASM-0042' });
    expect(within(view).getByRole('heading', { level: 1, name: 'Risk assessment' })).toBeInTheDocument();
    expect(within(view).queryByRole('heading', { level: 1, name: 'Released risk assessment' })).not.toBeInTheDocument();
  });

  /* Phase 17 (17-UI-SPEC §6.1, §6.6): Print report and Export render once released, and never before. */
  it('shows the participant page’s header actions only once the assessment is released', () => {
    const action = <button type="button">Print report</button>;
    const { rerender } = render(<ReleasedAssessmentDetailView assessment={withParticipation(releasedDetail)} controlsByRisk={{}} headerAction={action} risks={[risk]} state="populated" />);
    expect(screen.getByRole('button', { name: 'Print report' })).toBeInTheDocument();
    const shared: ReleasedAssessmentDetailForActor = {
      ...releasedDetail,
      stage: 'with-security-analyst',
      assessmentStatus: 'in-review',
      assessmentDate: null,
      approvalDate: null,
      approvedBy: null,
    };
    rerender(<ReleasedAssessmentDetailView assessment={withParticipation(shared)} controlsByRisk={{}} headerAction={action} risks={[risk]} state="populated" />);
    expect(screen.queryByRole('button', { name: 'Print report' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Risk assessment' })).toBeInTheDocument();
    // The release date and the releaser render only when present.
    const overview = screen.getByRole('heading', { level: 2, name: 'Assessment overview' }).parentElement as HTMLElement;
    expect(within(overview).queryByText('Release date', { selector: 'dt' })).not.toBeInTheDocument();
    expect(within(overview).queryByText('Released by', { selector: 'dt' })).not.toBeInTheDocument();
  });

  /* Phase 17 (D-26; 17-UI-SPEC §6.1): a risk the Security Analyst is still preparing shows its number and one line. */
  it('renders a risk being prepared as its number and the preparing line only', () => {
    const prepared = { ...sparseRisk, riskNumber: 'RSK-0099', documentId: 'risk-99', beingPrepared: true };
    render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{ 'risk-99': [implementation] }} risks={[risk, prepared]} state="populated" />);
    const card = screen.getByRole('heading', { level: 3, name: 'RSK-0099' }).closest('[role="listitem"]') as HTMLElement;
    expect(card).toHaveTextContent('RSK-0099The Security Analyst is still preparing this risk. It shows here once it’s ready.');
    expect(within(card).queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
    expect(card.textContent).not.toMatch(/Not recorded|ACCESS-1a/);
    // The other risk still renders in full.
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
  });

  it('shows the header status as the shared Released assessment badge', () => {
    const { container } = render(
      <ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{}} risks={[risk]} state="populated" />,
    );

    const badge = container.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
    expect(badge).toHaveTextContent(/^Released$/);
    expect(badge).toHaveAttribute('data-tone', 'success');
    expect(badge).toHaveAttribute('data-variant', 'success');
    expect(badge?.querySelectorAll('svg')).toHaveLength(1);
  });

  it('contains no editor, mutation, release, or disabled-control affordance', () => {
    const { container } = render(
      <ReleasedAssessmentDetailView
        assessment={releasedDetail}
        controlsByRisk={{ [risk.documentId]: [implementation] }}
        risks={[risk]}
        state="populated"
      />,
    );

    expect(container.querySelector('form, input, textarea, select, button')).not.toBeInTheDocument();
    expect(container.querySelector('[disabled]')).not.toBeInTheDocument();
    expect(screen.queryByText(/edit|delete|release assessment/i)).not.toBeInTheDocument();
  });

  it('discards sensitive data for failed and mismatched reads', () => {
    for (const state of ['error', 'contract-mismatch'] as const) {
      const { unmount } = render(
        <ReleasedAssessmentDetailView
          assessment={releasedDetail}
          controlsByRisk={{ [risk.documentId]: [implementation] }}
          risks={[risk]}
          state={state}
        />,
      );
      expect(screen.queryByText('An attacker could misuse privileged access.')).not.toBeInTheDocument();
      expect(screen.queryByText('Implementation plan approved.')).not.toBeInTheDocument();
      unmount();
    }
  });

  /*
   * UL-06 (17-UI-SPEC §15, R1 item 4): the route skeleton mirrors the participant page, in its order: the header (eyebrow
   * and h1), the notice line, the panel card, a definition-list card and two risk cards, named `Loading risk assessment`.
   */
  it('renders §15’s participant-page skeleton, named Loading risk assessment (UL-06)', () => {
    render(<ReleasedAssessmentDetailSkeleton />);
    const status = screen.getByRole('status', { name: 'Loading risk assessment' });
    expect(screen.queryByRole('status', { name: 'Loading released risk assessment' })).not.toBeInTheDocument();
    const parts = [...status.querySelectorAll<HTMLElement>('[data-skeleton-part]')].map((part) => part.dataset.skeletonPart);
    expect(parts).toEqual(['header', 'notice', 'panel', 'definition-list', 'risk', 'risk']);
    expect(status.querySelector('[data-skeleton-part="header"]')?.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
  });

  /*
   * UL-04, UL-05 (17-UI-SPEC §15, §6.5): the participant page's error is §15's `We couldn’t load this risk assessment`
   * with `Try again`, under the page's h1; a refused reader gets the in-shell not-found from the route, so no Phase 10
   * Requestor-only refusal or "released" line is left on the page.
   */
  it('renders the error and contract-mismatch states as §15’s error with Try again, under the page’s h1 (UL-04, UL-05)', () => {
    const refresh = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ refresh, replace: vi.fn() } as unknown as ReturnType<typeof useRouter>);
    for (const state of ['error', 'contract-mismatch'] as const) {
      const { unmount } = render(<ReleasedAssessmentDetailView state={state} />);
      expect(screen.getByRole('heading', { level: 1, name: 'Risk assessment' })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load this risk assessment');
      expect(document.body.textContent).not.toMatch(/released assessments|Released assessment details|unavailable|permission/i);
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      unmount();
    }
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  /* UL-04 (R1 item 3): before release nothing on the participant page says "released"; the risk check shows once released. */
  it('names no risk Released risk before release, and reads R1’s empty line at every stage (UL-04)', () => {
    const participation = { parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe', request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] }, responseRound: null };
    const at = (stage: ReleasedAssessmentDetailForActor['stage']) => ({ ...releasedDetail, ...(stage === 'released' ? {} : { assessmentStatus: 'in-review', approvalDate: null, approvedBy: null }), stage, participation }) as unknown as ReleasedAssessmentDetailForActor;
    const { rerender } = render(<ReleasedAssessmentDetailView assessment={at('released-for-response')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    expect(screen.queryByLabelText('Released risk')).not.toBeInTheDocument();
    rerender(<ReleasedAssessmentDetailView assessment={at('with-security-analyst')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    expect(screen.queryByLabelText('Released risk')).not.toBeInTheDocument();
    rerender(<ReleasedAssessmentDetailView assessment={at('released')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    expect(screen.getByLabelText('Released risk')).toBeInTheDocument();
    for (const stage of ['released-for-response', 'with-security-analyst', 'released'] as const) {
      rerender(<ReleasedAssessmentDetailView assessment={at(stage)} controlsByRisk={{}} risks={[]} state="populated" />);
      expect(screen.getByText('No risks are available.')).toBeInTheDocument();
      expect(screen.queryByText('No released risks are available.')).not.toBeInTheDocument();
    }
  });

  /* UL-04 (17-UI-SPEC §14.1): the list holds every stage, so its table is named for the page, `My risk assessments`. */
  it('names the My list’s table My risk assessments (UL-04)', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);
    expect(screen.getByRole('table', { name: 'My risk assessments' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'My released risk assessments' })).not.toBeInTheDocument();
  });

  it('uses only released detail descendants and maps missing records through notFound', () => {
    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments/[documentId]/page.tsx'), 'utf8');
    // Phase 19 (19-12, D-23): the reads moved to the shared loader the report routes use too; the Requestor's loader
    // makes exactly the released reads, and the page maps its not-found result through notFound().
    const loader = readFileSync(resolve(process.cwd(), 'src/features/assessments/released-assessment-report.ts'), 'utf8');
    const requestorLoader = loader.slice(loader.indexOf('export const readReleasedAssessment'), loader.indexOf('export const readAnalystReleasedAssessment'));
    expect(loader).toContain('cache(getParticipantAssessment)');
    expect(requestorLoader).toContain('listReleasedAssessmentRisks');
    expect(requestorLoader).toContain('listReleasedControlImplementations');
    expect(requestorLoader).not.toContain('getAnalystAssessment');
    // WD-01 (D-27): an analyst reading their own released assessment here reads the analyst's risk list, as Strapi serves it.
    expect(requestorLoader).toContain("assessmentResult.data.actor === 'analyst'\n    ? risksRead(await listAssessmentRisks(documentId)");
    expect(route).toContain('loadRequestorReleasedAssessment');
    expect(route).toContain('notFound()');
    expect(route).not.toContain('getAnalystAssessment');
    expect(route).not.toContain('listAssessmentRisks');
    expect(route).not.toContain('AssessmentEditor');
    expect(route).not.toContain('assessmentStatus ===');
  });

  it('provides concrete route loading and recoverable error boundaries', () => {
    const loading = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments/[documentId]/loading.tsx'), 'utf8');
    const error = readFileSync(resolve(process.cwd(), 'app/(app)/app/assessments/[documentId]/error.tsx'), 'utf8');
    expect(loading).toContain('ReleasedAssessmentDetailSkeleton');
    expect(error).toContain("'use client'");
    expect(error).toContain('reset');
  });
});

/*
 * Phase 17 (17-17 Task 3; 17-UI-SPEC §6.1, §6.2, §6.6; D-22 to D-27, D-69): the participant page in every stage, for
 * each reader. The page's own reads and the response form are 17-17 Task 1's (participant-response.test.tsx).
 */
describe('the participant page in every stage (17-17 Task 3; §6.1, §6.2)', () => {
  const request = {
    requestNumber: 'RAR-2026-0042',
    title: 'Customer portal security assessment',
    description: 'Assess the customer portal before go-live.',
    assessmentType: 'Project' as const,
    division: 'Digital',
    businessUnit: 'Payments',
    businessCriticality: 'High' as const,
    informationSystems: ['Customer portal', 'Identity provider'],
    informationAssets: ['Customer records'],
  };
  const closedRound = { number: 1, openedAt: '2026-11-07T01:00:00.000Z', openedByName: 'Bob Doe', message: null, closedAt: '2026-11-08T01:00:00.000Z', yourResponseStatus: 'submitted' as const };
  const beforeRelease = { assessmentStatus: 'in-review' as const, assessmentDate: null, approvalDate: null, approvedBy: null };
  const viewOf = (stage: ReleasedAssessmentDetailForActor['stage'], participation: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
    ...releasedDetail,
    ...(stage === 'released' ? {} : beforeRelease),
    stage,
    ...extra,
    participation: { parts: ['requestor'], ownRiskIds: [], requestorName: 'Jane Doe', request, responseRound: closedRound, ...participation },
  }) as unknown as ReleasedAssessmentDetailForActor;
  const action = <button type="button">Print report</button>;

  /* 18-18 (18-UI-SPEC pilot amendment 5; ruling 16; F-W17): the cards first, the grid on request, the card's anchor. */
  it('opens on the cards, and `Show as table` from 768px toggles the grid above them without removing a card', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} riskTable={{ documentId: 'assessment-1', memoryKey: null }} risks={[risk]} state="populated" />);
    const toggle = screen.getByRole('button', { name: 'Show as table' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveClass('max-md:hidden');
    expect(screen.queryByRole('region', { name: '1 risk' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show as cards' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: '1 risk' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: risk.riskNumber })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show as cards' }));
    expect(screen.getByRole('button', { name: 'Show as table' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('region', { name: '1 risk' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: risk.riskNumber })).toBeInTheDocument();
  });

  /*
   * 18-UI-REVIEW U-11 (pilot amendment 5: "the region's height, its header row and five row placeholders"): while the grid's
   * code loads, the skeleton stands in at the grid's own measures, a region at least 20rem tall (min-h-80), a 40px header
   * row (h-10) and five 44px rows (h-11), so the region does not jump when the grid lands.
   */
  it('shows the grid skeleton at the grid’s measures while its code loads (U-11)', async () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} riskTable={{ documentId: 'assessment-1', memoryKey: null }} risks={[risk]} state="populated" />);
    fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    const loading = document.querySelector<HTMLElement>('[data-slot="participant-grid-loading"]');
    expect(loading, 'the skeleton shows while the grid loads').not.toBeNull();
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading).toHaveClass('min-h-80');
    expect(loading).not.toHaveClass('h-[60dvh]');
    const [header, ...rows] = Array.from(loading!.children);
    expect(header).toHaveClass('h-10');
    expect(rows).toHaveLength(5);
    for (const row of rows) expect(row).toHaveClass('h-11');
    await screen.findByRole('grid', { name: 'Risks' });
  });

  /* WR-20 (D-26): the grid shows a risk being prepared with the card's preparing line, never as blank cells. */
  it('shows a risk being prepared in the grid with the card’s preparing line in its statement (WR-20)', async () => {
    const prepared = { ...risk, riskNumber: 'RSK-0099', documentId: 'risk-99', riskStatement: null, beingPrepared: true };
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} riskTable={{ documentId: 'assessment-1', memoryKey: null }} risks={[risk, prepared]} state="populated" />);
    fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    const grid = await screen.findByRole('grid', { name: 'Risks' });
    const row = within(grid).getAllByRole('row').find((entry) => within(entry).queryByRole('link', { name: 'RSK-0099' }))!;
    expect(row, 'the grid shows the risk being prepared as blank cells').toHaveTextContent('The Security Analyst is still preparing this risk. It shows here once it’s ready.');
  });

  it('gives each card the id the grid links to, and its h3 the focus a link lands on', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    const heading = screen.getByRole('heading', { level: 3, name: risk.riskNumber });
    expect(heading.closest('[role="listitem"]')).toHaveAttribute('id', riskCardId(risk.documentId));
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('lets Identified risks take the focus `Skip to risks` moves to (UAT-063)', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Identified risks' })).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('heading', { level: 2, name: 'Identified risks' })).toHaveAttribute('id', 'released-risks');
  });

  /* Phase 20 (20-18; D-21; 20-UI-SPEC §8): once released, `Track this risk` on exactly the viewer's own risks. */
  it('links Track this risk on the viewer’s trackable released risks only, with the caption', () => {
    const second = { ...risk, documentId: 'risk-2', riskNumber: 'RSK-0002' };
    const third = { ...risk, documentId: 'risk-3', riskNumber: 'RSK-0003' };
    render(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-2'] })} controlsByRisk={{}} risks={[risk, second, third]} state="populated" trackableRiskIds={['risk-2']} />);
    expect(screen.getByText('Risks as they stood at release. Open Track this risk on yours to see its treatment now.')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Track this risk' });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/app/my-risks/risk-2');
    expect(links[0]!.closest('[role="listitem"]')).toHaveAttribute('id', riskCardId('risk-2'));
    expect(screen.getByRole('heading', { level: 2, name: 'Identified risks' })).toHaveAttribute('id', 'released-risks');
  });

  it('shows no caption and no link with no trackable risk, or before release', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('released')} controlsByRisk={{}} risks={[risk]} state="populated" trackableRiskIds={[]} />);
    expect(screen.queryByText(/Risks as they stood at release\./)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Track this risk' })).not.toBeInTheDocument();
    cleanup();
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst', { parts: ['risk-owner'], ownRiskIds: [risk.documentId] })} controlsByRisk={{}} risks={[risk]} state="populated" trackableRiskIds={[risk.documentId]} />);
    expect(screen.queryByText(/Risks as they stood at release\./)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Track this risk' })).not.toBeInTheDocument();
  });

  it('imports nothing of the grid statically: it loads only through next/dynamic (ruling 16)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/assessments/released-assessment.tsx'), 'utf8');
    expect(source).toContain("import('@/features/risk-table/participant-risk-table')");
    expect(source).not.toMatch(/^import .*(participant-risk-table|risk-table\/risk-table|risk-curation-domain)/m);
  });

  it('says the Security Analyst is deciding, and words the AI notice for a draft shared before release', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} headerAction={action} risks={[risk]} state="populated" />);
    expect(screen.getByText('The Security Analyst is deciding the responses and may still change this assessment. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(screen.getByText('AI helped prepare the first draft of this assessment. A Security Analyst reviewed it before sharing it with you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print report' })).not.toBeInTheDocument();
    expect(screen.getAllByText('With the Security Analyst').length).toBeGreaterThan(0);
    expect(screen.getByText('Your part: Requestor')).toBeInTheDocument();
  });

  it('says the assessment is released, with Print report and Export, and the released AI notice', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('released')} controlsByRisk={{}} headerAction={action} risks={[risk]} state="populated" />);
    expect(screen.getByText('This is the released risk assessment. The request is closed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print report' })).toBeInTheDocument();
    expect(screen.getByText('AI helped prepare the first draft of this assessment. A Security Analyst reviewed it before releasing it to you.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Risk assessment' })).toBeInTheDocument();
    expect(screen.getByText('Customer portal security assessment', { selector: '.page-header p' })).toBeInTheDocument();
  });

  it('summarises the request without its questionnaire, notes or attachments, linking it only for the Requestor', () => {
    const { rerender } = render(<ReleasedAssessmentDetailView assessment={viewOf('released')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    const summary = screen.getByRole('heading', { level: 2, name: 'Request summary' }).closest('section') as HTMLElement;
    expect(within(summary).getByRole('link', { name: 'RAR-2026-0042' })).toHaveAttribute('href', '/app/requests/request-42');
    for (const [term, value] of [
      ['Title', 'Customer portal security assessment'],
      ['Description', 'Assess the customer portal before go-live.'],
      ['Assessment type', 'Project'],
      ['Division', 'Digital'],
      ['Business unit', 'Payments'],
      ['Business criticality', 'High'],
      ['Information systems in scope', 'Customer portal, Identity provider'],
      ['Information assets in scope', 'Customer records'],
    ]) {
      expect(within(summary).getByText(term as string, { selector: 'dt' }).nextElementSibling).toHaveTextContent(value as string);
    }
    for (const name of [/questionnaire/i, /notes/i, /attachments/i, /files/i]) expect(screen.queryByRole('heading', { name })).not.toBeInTheDocument();
    rerender(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-1'] })} controlsByRisk={{}} risks={[risk]} state="populated" />);
    const ownerSummary = screen.getByRole('heading', { level: 2, name: 'Request summary' }).closest('section') as HTMLElement;
    expect(within(ownerSummary).queryByRole('link', { name: 'RAR-2026-0042' })).not.toBeInTheDocument();
    expect(within(ownerSummary).getByText('RAR-2026-0042')).toBeInTheDocument();
  });

  it('offers Show only to a viewer who owns some but not all risks, and keeps the choice in the address', () => {
    window.history.replaceState(null, '', '/app/assessments/assessment-1');
    const { rerender } = render(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-1'] })} controlsByRisk={{}} risks={[risk, sparseRisk]} state="populated" />);
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Your risks (1)' }));
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'RSK-0043' })).not.toBeInTheDocument();
    expect(window.location.search).toBe('?risks=mine');
    fireEvent.click(screen.getByRole('radio', { name: 'All risks (2)' }));
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0043' })).toBeInTheDocument();
    expect(window.location.search).toBe('');

    rerender(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-1', 'risk-2'] })} controlsByRisk={{}} risks={[risk, sparseRisk]} state="populated" />);
    expect(screen.queryByRole('radiogroup', { name: 'Show' })).not.toBeInTheDocument();
    rerender(<ReleasedAssessmentDetailView assessment={viewOf('released')} controlsByRisk={{}} risks={[risk, sparseRisk]} state="populated" />);
    expect(screen.queryByRole('radiogroup', { name: 'Show' })).not.toBeInTheDocument();
  });

  it('opens on the viewer’s own risks when the address asks for them', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-2'] })} controlsByRisk={{}} risks={[risk, sparseRisk]} show="mine" state="populated" />);
    expect(screen.getByRole('radio', { name: 'Your risks (1)' })).toBeChecked();
    expect(screen.queryByRole('heading', { level: 3, name: 'RSK-0042' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('heading', { level: 3, name: 'RSK-0043' }).closest('[role="listitem"]') as HTMLElement).getByText('Your risk')).toBeInTheDocument();
  });

  /*
   * F4 (17-UI-SPEC Typography, §6.1 item 4; 10 §15.2): every definition label on the page is a micro-label (400), as the
   * risk cards' are, never the uppercase 500 `text-xs` the overview and Request summary used.
   */
  const expectMicroLabels = (terms: Iterable<Element>) => {
    const list = [...terms];
    expect(list.length).toBeGreaterThan(0);
    for (const term of list) {
      expect(term, term.textContent ?? '').toHaveClass('micro-label', 'text-muted-foreground');
      for (const other of ['text-xs', 'font-medium', 'uppercase', 'tracking-wide']) expect(term, `${term.textContent} has ${other}`).not.toHaveClass(other);
    }
  };

  it('labels every definition on the participant page as a micro-label (F4)', () => {
    const { container } = render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{ [risk.documentId]: [implementation] }} risks={[risk]} state="populated" />);
    for (const name of ['Request summary', 'Assessment overview']) {
      const section = screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement;
      expectMicroLabels(section.querySelectorAll('dt'));
    }
    expectMicroLabels(container.querySelectorAll('dt'));
  });

  it('labels every definition on the analyst’s released view as a micro-label (F4)', () => {
    const { container } = render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{ [risk.documentId]: [implementation] }} risks={[risk]} state="populated" />);
    expectMicroLabels(container.querySelectorAll('dt'));
  });

  /*
   * F6 (17-UI-SPEC Spacing: 16px card padding; §6.1 items 4 and 5): each definition card has 16px on every side, never
   * 48px at the top and 24px at the bottom, and its definitions sit 16px apart, as the risk cards' do (10 §15.2).
   */
  const expectEvenDefinitionCard = (list: Element) => {
    const content = list.parentElement as HTMLElement;
    const card = content.parentElement as HTMLElement;
    expect(content).toHaveAttribute('data-slot', 'card-content');
    expect(card).toHaveAttribute('data-slot', 'card');
    expect(card).toHaveClass('py-4');
    expect(card).not.toHaveClass('py-6');
    expect(content).toHaveClass('px-4');
    for (const other of ['pt-6', 'px-6']) expect(content).not.toHaveClass(other);
    expect(list).toHaveClass('grid', 'gap-4');
    expect(list).not.toHaveClass('gap-5');
  };

  it('pads the participant page’s definition cards evenly, 16px on every side (F6)', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('with-security-analyst')} controlsByRisk={{}} risks={[risk]} state="populated" />);
    for (const name of ['Request summary', 'Assessment overview']) {
      const section = screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement;
      const lists = section.querySelectorAll('dl');
      expect(lists).toHaveLength(1);
      expectEvenDefinitionCard(lists[0]!);
    }
  });

  it('pads the analyst’s released overview card evenly, 16px on every side (F6)', () => {
    render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{}} risks={[risk]} state="populated" />);
    const section = screen.getByRole('heading', { level: 2, name: 'Assessment overview' }).closest('section') as HTMLElement;
    const lists = section.querySelectorAll('dl');
    expect(lists).toHaveLength(1);
    expectEvenDefinitionCard(lists[0]!);
  });

  it('renders a legacy released assessment without the round panel or responses', () => {
    render(<ReleasedAssessmentDetailView assessment={viewOf('released', { responseRound: null })} controlsByRisk={{}} risks={[risk]} state="populated" />);
    expect(screen.getByText('This is the released risk assessment. The request is closed.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^Round \d|^Response rounds$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Responses' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your response' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Request summary' })).toBeInTheDocument();
  });

  it('lists each round with the viewer’s own response once no round is open', () => {
    const roundsView = {
      rounds: [{
        round: { number: 1, openedAt: closedRound.openedAt, openedBy: null, message: null, closedAt: closedRound.closedAt, closedBy: null, askedCount: 2, submittedCount: 1 },
        responses: [],
      }],
    };
    const mine = { round: { number: 1, openedAt: closedRound.openedAt, closedAt: closedRound.closedAt }, status: 'submitted' as const, savedAt: closedRound.openedAt, submittedAt: closedRound.openedAt, nothingToAdd: true, carriedFromRound: null, draft: { schemaVersion: 1 as const, nothingToAdd: true, risks: [] }, permittedRiskIds: [], people: [], assignedAnalystId: null };
    render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <ReleasedAssessmentDetailView assessment={viewOf('released')} controlsByRisk={{}} response={{ assessmentId: 'assessment-1', myResponse: mine, roundsView, searchOwners: vi.fn() }} risks={[risk]} state="populated" />
      </TimeZoneProvider>,
    );
    const panel = screen.getByRole('heading', { level: 2, name: 'Response rounds' }).closest('section') as HTMLElement;
    expect(panel).toHaveTextContent(/Round 1 · .+ to .+ · Your response: Submitted/);
  });
});

/* UL-15: the other participants are told apart by documentId, so two people who share a display name are both named. */
describe('the participant page’s other participants (UL-15)', () => {
  it('removes duplicates by documentId, never by display name', () => {
    const owner = (documentId: string, displayName: string) => ({ documentId, displayName });
    const participation = { parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe' } as unknown as Parameters<typeof participantsOf>[0];
    const risks = [
      { ...risk, documentId: 'risk-1', riskOwner: owner('owner-2', 'Priya Nair') },
      { ...risk, documentId: 'risk-2', riskOwner: owner('owner-7', 'Sam Lee') },
      { ...risk, documentId: 'risk-3', riskOwner: owner('owner-8', 'Sam Lee') },
      { ...risk, documentId: 'risk-4', riskOwner: owner('owner-7', 'Sam Lee') },
    ];
    expect(participantsOf(participation, risks)).toEqual({ viewerId: 'owner-2', isRequestor: false, otherNames: ['Jane Doe', 'Sam Lee', 'Sam Lee'] });
  });

  /* The Requestor is known to the page by name alone, so a risk they own does not name them a second time. */
  it('names the Requestor once when they also own a risk', () => {
    const participation = { parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe' } as unknown as Parameters<typeof participantsOf>[0];
    const risks = [
      { ...risk, documentId: 'risk-1', riskOwner: { documentId: 'owner-2', displayName: 'Priya Nair' } },
      { ...risk, documentId: 'risk-2', riskOwner: { documentId: 'jane-id', displayName: 'Jane Doe' } },
    ];
    expect(participantsOf(participation, risks).otherNames).toEqual(['Jane Doe']);
  });
});

/*
 * Phase 17.1 (17.1-12; D-51, D-64; X-45; 17.1-UI-SPEC §8, §9; Pitfall 17): the decision record, rendered directly for its
 * own cases and through the released view for the released record's.
 */
type DecisionRow = import('./assessment-schema').RiskDecisionView;
const person = (documentId: string, displayName: string) => ({ documentId, displayName });
const RILEY = person('owner-riley', 'Riley Chen');
const MORGAN = person('exec-morgan', 'Morgan Lee');
function decisionRow(overrides: Partial<DecisionRow> & Pick<DecisionRow, 'id'>): DecisionRow {
  return {
    riskId: 'risk-1', riskNumber: 'RSK-0042', roundNumber: 1, act: 'decide', part: 'risk-owner', actor: RILEY, choice: 'Accept',
    rationale: null, comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: null,
    authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [],
    voidCause: null, voidRoundNumber: null, recordedAt: '2026-11-02T03:00:00.000Z',
    ...overrides,
  };
}
const moderateAuthority = { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false };
const highAuthority = { kind: 'risk-owner-with-executive-approval' as const, reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: true };
const criticalAuthority = { kind: 'executive-exception' as const, reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true, treatmentExpected: true };
const acceptBlock = {
  authority: moderateAuthority,
  decisions: [decisionRow({ id: 'd-accept', rationale: 'Within appetite: retain it.', reviewDate: '2027-11-02' })],
};
const treatBlock = {
  authority: highAuthority,
  decisions: [
    decisionRow({ id: 'd-treat', choice: 'Treat', authority: 'risk-owner-with-executive-approval', residualRating: 'High', treatmentPlan: 'Patch the gateway.', treatmentOwner: RILEY, treatmentResolveDate: '2027-05-31' }),
    decisionRow({ id: 'd-approve', act: 'approve', part: 'executive-approver', actor: MORGAN, choice: null, authority: 'risk-owner-with-executive-approval', residualRating: 'High', approvesId: 'd-treat', reviewDate: '2027-05-02', recordedAt: '2026-11-03T02:00:00.000Z' }),
  ],
};
const exceptionBlock = {
  authority: criticalAuthority,
  decisions: [
    decisionRow({ id: 'd-propose', act: 'propose', authority: 'executive-exception', residualRating: 'Critical', rationale: 'Treatment isn’t practicable before go-live.' }),
    decisionRow({ id: 'd-exception', part: 'executive-approver', actor: MORGAN, authority: 'executive-exception', residualRating: 'Critical', rationale: 'The organisation runs this risk until the vendor patch.', reviewDate: '2027-02-01', recordedAt: '2026-11-03T02:00:00.000Z' }),
  ],
};
/* Round 1's Accept voided by a change in round 2, then a Treat revised once in round 2: three entries behind the current one. */
const historyBlock = {
  authority: moderateAuthority,
  decisions: [
    decisionRow({ id: 'd-r1', rationale: 'Within appetite in round 1.', recordedAt: '2026-11-01T01:00:00.000Z' }),
    decisionRow({ id: 'd-void', act: 'void', part: null, actor: person('analyst-1', 'Bob Doe'), choice: null, authority: null, roundNumber: 2, voidsIds: ['d-r1'], voidCause: 'risk-changed', voidRoundNumber: 2, recordedAt: '2026-11-04T01:00:00.000Z' }),
    decisionRow({ id: 'd-r2a', roundNumber: 2, choice: 'Treat', treatmentPlan: 'First plan.', treatmentOwner: RILEY, treatmentResolveDate: '2027-04-30', reviewDate: '2027-11-05', recordedAt: '2026-11-05T01:00:00.000Z' }),
    decisionRow({ id: 'd-r2b', roundNumber: 2, revision: 2, supersedesId: 'd-r2a', choice: 'Treat', treatmentPlan: 'Second plan.', treatmentOwner: RILEY, treatmentResolveDate: '2027-04-30', reviewDate: '2027-11-06', recordedAt: '2026-11-06T01:00:00.000Z' }),
  ],
};

describe('the decision record (X-45; 17.1-UI-SPEC §8, §9)', () => {
  it('shows an Accept on a Moderate risk: the decision, who decided with their part, the authority, the rationale and the review date, and no approval', () => {
    render(<DecisionRecord block={acceptBlock} variant="released" />);
    const record = screen.getByRole('region', { name: 'Decision' });
    expect(within(record).getByRole('heading', { level: 4, name: 'Decision' })).toBeInTheDocument();
    expect(definition(record, 'Decision')).toHaveTextContent(/^Accept$/);
    expect(definition(record, 'Decided by')).toHaveTextContent(/^Riley Chen · Risk owner$/);
    expect(definition(record, 'Authority')).toHaveTextContent(/^Risk owner$/);
    expect(definition(record, 'Rationale')).toHaveTextContent(/^Within appetite: retain it\.$/);
    expect(definition(record, 'Review by')).toHaveTextContent(/^2 November 2027$/);
    expect(within(record).queryByText('Approved by', { selector: 'dt' })).toBeNull();
    expect(within(record).queryByText('Time-limited exception')).toBeNull();
    expect(within(record).queryByText(/^Decision history/)).toBeNull();
  });

  it('shows a High Treat with the executive approver’s approval, the treatment owner and the resolve date', () => {
    render(<DecisionRecord block={treatBlock} variant="released" />);
    const record = screen.getByRole('region', { name: 'Decision' });
    expect(definition(record, 'Decision')).toHaveTextContent(/^Treat$/);
    expect(definition(record, 'Authority')).toHaveTextContent(/^Risk owner, approved by the executive approver$/);
    expect(definition(record, 'Approved by')).toHaveTextContent(/^Morgan Lee · Executive approver · 3 November 2026$/);
    expect(definition(record, 'Treatment owner')).toHaveTextContent(/^Riley Chen$/);
    expect(definition(record, 'Resolve by')).toHaveTextContent(/^31 May 2027$/);
    expect(definition(record, 'Treatment plan')).toHaveTextContent(/^Patch the gateway\.$/);
    expect(definition(record, 'Review by')).toHaveTextContent(/^2 May 2027$/);
  });

  it('shows a Critical exception with the neutral Time-limited exception tag and its review date', () => {
    render(<DecisionRecord block={exceptionBlock} variant="released" />);
    const record = screen.getByRole('region', { name: 'Decision' });
    const tag = within(record).getByText('Time-limited exception');
    expect(tag).toHaveAttribute('data-slot', 'badge');
    expect(tag).toHaveAttribute('data-variant', 'muted');
    expect(within(record).getByText('Exception review by 1 February 2027')).toBeInTheDocument();
    // The current decision's own list; the history behind it holds its own.
    const current = record.querySelector(':scope > dl') as HTMLElement;
    expect(definition(current, 'Decided by')).toHaveTextContent(/^Morgan Lee · Executive approver$/);
    expect(definition(current, 'Authority')).toHaveTextContent(/^Executive approver, as a time-limited exception$/);
    // The owner's proposal is history behind the record.
    expect(within(record).getByText('Decision history (1)')).toBeInTheDocument();
    expect(within(record).getByText('Proposed: Accept')).toBeInTheDocument();
  });

  it('keeps the released history behind Decision history (3), newest first: the replaced Treat, the void and the voided Accept', () => {
    render(<TimeZoneProvider zone="UTC"><DecisionRecord block={historyBlock} variant="released" /></TimeZoneProvider>);
    const record = screen.getByRole('region', { name: 'Decision' });
    expect(definition(record.querySelector(':scope > dl') as HTMLElement, 'Treatment plan')).toHaveTextContent(/^Second plan\.$/);
    const summary = within(record).getByText('Decision history (3)');
    const disclosure = summary.closest('details');
    expect(disclosure).not.toBeNull();
    expect(disclosure).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(disclosure).toHaveAttribute('open');
    const entries = within(disclosure as HTMLElement).getAllByRole('listitem');
    expect(entries.map((entry) => entry.querySelector('p')?.textContent)).toEqual(['Decided: Treat', 'Voided', 'Decided: Accept']);
    expect(within(entries[0]!).getByText('Replaced by revision 2')).toBeInTheDocument();
    expect(entries[0]).toHaveTextContent('Riley Chen · Risk owner · Round 2 · 5 Nov 2026, 1:00 am');
    expect(within(entries[1]!).getByText('Superseded by a change in round 2.')).toBeInTheDocument();
    expect(within(entries[2]!).getByText('Rationale', { selector: 'dt' })).toBeInTheDocument();
  });

  it('renders no Accept control, and nothing for a block with no current decision', () => {
    const { container } = render(<>{[acceptBlock, treatBlock, exceptionBlock, historyBlock].map((block, index) => <DecisionRecord block={block} key={index} variant="released" />)}</>);
    expect(screen.queryByRole('button', { name: /Accept/ })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(container.querySelector('input, select, textarea, [role="radiogroup"]')).toBeNull();
    const empty = render(<DecisionRecord block={{ authority: moderateAuthority, decisions: [] }} variant="released" />);
    expect(empty.container).toBeEmptyDOMElement();
  });

  it('shows the group under each released risk, after Ownership and treatment, and for a legacy release one line and no group', () => {
    const closed = [{ ...risk, decision: acceptBlock }, { ...risk, documentId: 'risk-9', riskNumber: 'RSK-0049', decision: treatBlock }];
    const { unmount } = render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{}} risks={closed} state="populated" />);
    const groups = screen.getAllByRole('region', { name: 'Decision' });
    expect(groups).toHaveLength(2);
    const ownership = screen.getAllByRole('heading', { level: 4, name: 'Ownership and treatment' })[0]!;
    expect(ownership.compareDocumentPosition(groups[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Released before risk owners recorded decisions/)).toBeNull();
    unmount();

    const legacy = [{ ...risk, decision: { authority: moderateAuthority, decisions: [] } }];
    render(<ReleasedAssessmentDetailView assessment={releasedDetail} controlsByRisk={{}} risks={legacy} state="populated" />);
    expect(screen.queryByRole('region', { name: 'Decision' })).toBeNull();
    expect(screen.getAllByText('Released before risk owners recorded decisions in CSRM. Each risk shows the treatment recorded at release.')).toHaveLength(1);
  });

  it('shows the group and the legacy line on the participant page of a released assessment, and no group before release', () => {
    const participation = { parts: ['requestor'], ownRiskIds: [], requestorName: 'Jane Doe', responseRound: null, request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: 'Project', division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] } };
    const view = (stage: string, decision: unknown) => render(
      <ReleasedAssessmentDetailView
        assessment={{ ...releasedDetail, stage, participation } as unknown as ReleasedAssessmentDetailForActor}
        controlsByRisk={{}}
        risks={[{ ...risk, decision } as never]}
        state="populated"
      />,
    );
    const released = view('released', acceptBlock);
    expect(screen.getByRole('region', { name: 'Decision' })).toBeInTheDocument();
    released.unmount();
    const legacy = view('released', { authority: moderateAuthority, decisions: [] });
    expect(screen.getByText('Released before risk owners recorded decisions in CSRM. Each risk shows the treatment recorded at release.')).toBeInTheDocument();
    legacy.unmount();
    view('awaiting-acceptance', acceptBlock);
    expect(screen.queryByRole('region', { name: 'Decision' })).toBeNull();
    expect(screen.queryByText(/Released before risk owners recorded decisions/)).toBeNull();
  });
});

/*
 * 17.2-PLAN-CHECK ruling 23 (17.2-12): the participant reader this plan touches renders a returned round correctly. The
 * round is closed, so the served raise act is refused and no Contest control renders; the markers still read the counts;
 * and the return is never worded as the Security Analyst's recall.
 */
describe('a returned acceptance round on the participant page (17.2-12; ruling 23)', () => {
  const returnedRound = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: '2026-11-13T01:00:00.000Z', outcome: 'returned', outcomeReason: null };
  const returned = {
    ...releasedDetail,
    assessmentStatus: 'in-review',
    approvalDate: null,
    approvedBy: null,
    stage: 'with-security-analyst',
    participation: {
      parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe',
      request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
      responseRound: null,
      acceptanceRound: returnedRound,
      viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 1 } },
      contestTargetVocabulary: { assessmentFields: [], riskFields: [], controlImplementationCovers: [] },
      contestPoints: { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [], byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }] },
    },
  } as unknown as ReleasedAssessmentDetailForActor;

  it('offers no Contest control, keeps the roll-up marker, and never words the return as a recall', async () => {
    render(<ReleasedAssessmentDetailView assessment={returned} controlsByRisk={{}} risks={[risk]} state="populated" />);
    /* The participant page's marker loads on demand (its route budget). */
    expect(await screen.findByRole('button', { name: '1 contest point on RSK-0042: 1 open, 0 answered' })).toHaveTextContent('1 open');
    expect(screen.queryByRole('button', { name: /^Contest/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/recalled acceptance round 1/)).not.toBeInTheDocument();
  });
});

/*
 * Phase 17.2's code review, WH-01 (ruling 39 decision 3) and WH-02: during an open acceptance round the participant page
 * marks every served target with points, as §2 requires: the six rows of `Recommended treatment`, `Summary`,
 * `Recommendations` and the risk statement, each named from the served vocabulary; a target with none shows nothing.
 */
describe('the participant page’s field markers during a round (WH-01, WH-02; §2)', () => {
  const openRound = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null };
  const counts = (key: string, open: number, answered = 0) => ({ key, open, answered, closed: 0 });
  const deciding = {
    ...releasedDetail,
    assessmentStatus: 'in-review',
    approvalDate: null,
    approvedBy: null,
    stage: 'awaiting-acceptance',
    participation: {
      parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe',
      request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
      responseRound: null,
      acceptanceRound: openRound,
      viewerContestActs: { raise: { allowed: false, reason: 'NOT_A_PARTICIPANT' }, sendBack: { allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 } },
      contestTargetVocabulary: {
        assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }, { key: 'recommendationsSummary', label: 'Recommendations', covers: ['recommendationsSummary'] }],
        riskFields: [
          { key: 'riskStatement', label: 'Risk statement', covers: ['riskStatement'] },
          { key: 'riskOwner', label: 'Risk owner', covers: ['riskOwner'] },
          { key: 'executiveApprover', label: 'Executive approver', covers: ['executiveApprover'] },
          { key: 'treatmentAction', label: 'Treatment action', covers: ['treatmentAction'] },
          { key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] },
          { key: 'treatmentOwner', label: 'Treatment owner', covers: ['treatmentOwner'] },
          { key: 'treatmentResolveDate', label: 'Treatment resolve date', covers: ['treatmentResolveDate'] },
        ],
        controlImplementationCovers: [],
      },
      contestPoints: {
        counts: { open: 4, answered: 1, closed: 0 },
        byTarget: [counts('risk:risk-1:treatmentPlan', 1), counts('risk:risk-1:executiveApprover', 1), counts('assessment:summary', 1), counts('assessment:recommendationsSummary', 0, 1), counts('risk:risk-1:riskStatement', 1)],
        byRisk: [{ riskId: 'risk-1', open: 3, answered: 0, closed: 0 }],
      },
    },
  } as unknown as ReleasedAssessmentDetailForActor;
  const recommended = {
    ...risk,
    executiveApprover: { documentId: 'approver-1', displayName: 'Alex Kim' },
    recommendation: { treatmentAction: 'Treat', advice: 'Enforce phishing-resistant MFA for administrators.', suggestedTreatmentOwner: null, suggestedResolveDate: null },
  };
  const term = (label: string) => screen.getAllByText(label, { selector: 'dt' }).at(-1)!;

  it('marks Advice and Executive approver in Recommended treatment from the served labels, and no row without points', async () => {
    render(<ReleasedAssessmentDetailView assessment={deciding} controlsByRisk={{}} risks={[recommended as never]} state="populated" />);
    const treatment = await screen.findByRole('region', { name: 'Recommended treatment' });
    expect(await within(treatment).findByRole('button', { name: '1 contest point on RSK-0042 · Treatment plan: 1 open, 0 answered' })).toHaveTextContent('1 open');
    expect(within(term('Advice')).getByRole('button', { name: '1 contest point on RSK-0042 · Treatment plan: 1 open, 0 answered' })).toBeInTheDocument();
    expect(within(term('Executive approver')).getByRole('button', { name: '1 contest point on RSK-0042 · Executive approver: 1 open, 0 answered' })).toBeInTheDocument();
    for (const label of ['Risk owner', 'Recommendation', 'Suggested treatment owner', 'Suggested resolve date']) {
      expect(within(within(treatment).getByText(label, { selector: 'dt' })).queryByRole('button')).not.toBeInTheDocument();
    }
  });

  it('marks Summary, Recommendations and the risk statement', async () => {
    render(<ReleasedAssessmentDetailView assessment={deciding} controlsByRisk={{}} risks={[recommended as never]} state="populated" />);
    expect(await screen.findByRole('button', { name: '1 contest point on Assessment details · Summary: 1 open, 0 answered' })).toHaveTextContent('1 open');
    expect(within(term('Summary')).getByRole('button', { name: '1 contest point on Assessment details · Summary: 1 open, 0 answered' })).toBeInTheDocument();
    expect(within(term('Recommendations')).getByRole('button', { name: '1 contest point on Assessment details · Recommendations: 0 open, 1 answered' })).toHaveTextContent('1 answered');
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Risk statement: 1 open, 0 answered' })).toHaveTextContent('1 open');
  });
});

/*
 * 17.2-UI-SPEC pilot amendment 10 (17.2-PLAN-CHECK ruling 43; 17.2-UI-REVIEW U-01): every served contest target shows
 * where the participant reads it, with its marker. The participant card adds `Issue statement`, `Risk cause` and
 * `Potential impact` after the risk statement at every stage, `Target date` in the in-round `Recommended treatment` and
 * `Executive approver` and `Treatment resolve date` in the released `Ownership and treatment`. A row renders only while the
 * served vocabulary names its target or a served point targets it; its label is the vocabulary's and its value the served
 * projection's. 10 §15.2's other consumers (the released view without participation, the analyst's read-only editor and
 * the report) are unchanged.
 */
describe('the participant card shows every served contest target (pilot amendment 10; U-01)', () => {
  const field = (key: string, label: string) => ({ key, label, covers: [key] });
  const servedVocabulary = {
    assessmentFields: [],
    riskFields: [
      field('issueStatement', 'Issue statement'), field('riskStatement', 'Risk statement'), field('riskCause', 'Risk cause'), field('potentialImpact', 'Potential impact'),
      field('riskOwner', 'Risk owner'), field('executiveApprover', 'Executive approver'), field('treatmentAction', 'Treatment action'), field('treatmentPlan', 'Treatment plan'),
      field('treatmentOwner', 'Treatment owner'), field('treatmentResolveDate', 'Treatment resolve date'), field('targetDate', 'Target date'),
    ],
    controlImplementationCovers: [],
  };
  /* A vocabulary that names none of the six rows' targets: the gate is closed unless a served point targets one. */
  const narrowVocabulary = { assessmentFields: [], riskFields: [field('riskStatement', 'Risk statement')], controlImplementationCovers: [] };
  const counts = (key: string, open: number, answered = 0) => ({ key, open, answered, closed: 0 });
  const pointsOn = (...rows: ReturnType<typeof counts>[]) => ({
    counts: { open: rows.reduce((sum, row) => sum + row.open, 0), answered: rows.reduce((sum, row) => sum + row.answered, 0), closed: 0 },
    byTarget: rows,
    byRisk: rows.length > 0 ? [{ riskId: 'risk-1', open: rows.reduce((sum, row) => sum + row.open, 0), answered: rows.reduce((sum, row) => sum + row.answered, 0), closed: 0 }] : [],
  });
  const openRound = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null };
  const completedRound = { ...openRound, closedAt: '2026-11-13T01:00:00.000Z', outcome: 'completed' };
  const request = { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] };
  type Stage = 'with-security-analyst' | 'awaiting-acceptance' | 'released';
  const viewOf = (stage: Stage, vocabulary: unknown, points: unknown) => ({
    ...releasedDetail,
    ...(stage === 'released' ? {} : { assessmentStatus: 'in-review', approvalDate: null, approvedBy: null }),
    stage,
    participation: {
      parts: ['risk-owner'], ownRiskIds: ['risk-1'], requestorName: 'Jane Doe', request, responseRound: null,
      acceptanceRound: stage === 'awaiting-acceptance' ? openRound : stage === 'released' ? completedRound : null,
      viewerContestActs: { raise: { allowed: false, reason: 'NOT_A_PARTICIPANT' }, sendBack: { allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 } },
      contestTargetVocabulary: vocabulary,
      contestPoints: points,
    },
  }) as unknown as ReleasedAssessmentDetailForActor;
  const narrative = {
    issueStatement: 'Administrators sign in to the portal with passwords alone.',
    riskCause: 'No phishing-resistant factor is enforced for privileged accounts.',
    potentialImpact: 'Customer records could be read or changed by an attacker.',
  };
  const inRound = {
    ...risk,
    ...narrative,
    executiveApprover: { documentId: 'approver-1', displayName: 'Alex Kim' },
    authority: highAuthority,
    recommendation: { treatmentAction: 'Treat', advice: 'Enforce phishing-resistant MFA for administrators.', suggestedTreatmentOwner: null, suggestedResolveDate: '2027-04-30' },
  };
  const releasedRisk = { ...inRound, recommendation: null, decision: treatBlock };
  const riskFor = (stage: Stage) => (stage === 'released' ? releasedRisk : inRound);
  const show = (stage: Stage, vocabulary: unknown, points: unknown, viewRisk: unknown = riskFor(stage)) => render(
    <ReleasedAssessmentDetailView assessment={viewOf(stage, vocabulary, points)} controlsByRisk={{}} risks={[viewRisk as never]} state="populated" />,
  );
  const card = () => document.getElementById('risk-risk-1')!;
  const terms = (scope: HTMLElement) => Array.from(scope.querySelectorAll('dt')).map((term) => term.firstChild?.textContent ?? '');
  const termOf = (scope: HTMLElement, label: string) => within(scope).getByText(label, { selector: 'dt' });
  const ORIGINAL_OWNERSHIP = ['Risk owner', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment plan'];

  it('shows Issue statement, Risk cause and Potential impact after the risk statement, in the editor’s order, at every stage', () => {
    for (const stage of ['with-security-analyst', 'awaiting-acceptance', 'released'] as const) {
      const { unmount } = show(stage, servedVocabulary, pointsOn());
      const scope = card();
      expect(terms(scope).slice(0, 4), stage).toEqual(['Issue statement', 'Risk cause', 'Potential impact', 'Information system impacted']);
      const statement = within(scope).getByText(risk.riskStatement!);
      expect(statement.compareDocumentPosition(termOf(scope, 'Issue statement')) & Node.DOCUMENT_POSITION_FOLLOWING, stage).toBeTruthy();
      expect(definition(scope, 'Issue statement')).toHaveTextContent(new RegExp(`^${narrative.issueStatement}$`));
      expect(definition(scope, 'Risk cause')).toHaveTextContent(new RegExp(`^${narrative.riskCause}$`));
      expect(definition(scope, 'Potential impact')).toHaveTextContent(new RegExp(`^${narrative.potentialImpact}$`));
      // Long text keeps its line breaks and wraps at any point, as the card's other long rows do.
      expect(definition(scope, 'Issue statement')).toHaveClass('whitespace-pre-wrap', '[overflow-wrap:anywhere]');
      unmount();
    }
  });

  it('marks each with its served target’s marker after the label, wrapping under it below 768px, and none without points', async () => {
    show('awaiting-acceptance', servedVocabulary, pointsOn(counts('risk:risk-1:issueStatement', 1), counts('risk:risk-1:riskCause', 0, 1)));
    const scope = card();
    const issue = termOf(scope, 'Issue statement');
    expect(await within(issue).findByRole('button', { name: '1 contest point on RSK-0042 · Issue statement: 1 open, 0 answered' })).toHaveTextContent('1 open');
    expect(within(termOf(scope, 'Risk cause')).getByRole('button', { name: '1 contest point on RSK-0042 · Risk cause: 0 open, 1 answered' })).toHaveTextContent('1 answered');
    // 1440: inline after the label; 375: under it (§2), as every other marked term on the card.
    expect(issue).toHaveClass('micro-label', 'flex', 'flex-wrap', 'items-center', 'gap-x-2', 'max-md:flex-col', 'max-md:items-start');
    const impact = termOf(scope, 'Potential impact');
    expect(within(impact).queryByRole('button')).not.toBeInTheDocument();
    expect(impact).not.toHaveClass('flex');
  });

  it('reads an empty value in the card’s existing forms: Not recorded, and Not needed for an approver the rating needs none of', () => {
    const empty = { ...inRound, issueStatement: null, riskCause: '   ', potentialImpact: null, targetDate: null };
    const { unmount } = show('awaiting-acceptance', servedVocabulary, pointsOn(), empty);
    for (const label of ['Issue statement', 'Risk cause', 'Potential impact']) expect(definition(card(), label)).toHaveTextContent(/^Not recorded$/);
    expect(definition(screen.getByRole('region', { name: 'Recommended treatment' }), 'Target date')).toHaveTextContent(/^Not recorded$/);
    unmount();
    show('released', servedVocabulary, pointsOn(), { ...releasedRisk, executiveApprover: null, authority: moderateAuthority, decision: acceptBlock });
    const ownership = screen.getByRole('region', { name: 'Ownership and treatment' });
    expect(definition(ownership, 'Executive approver')).toHaveTextContent(/^Not needed$/);
    expect(definition(ownership, 'Treatment resolve date')).toHaveTextContent(/^Not recorded$/);
  });

  it('shows Target date in the in-round Recommended treatment group, before Suggested resolve date, with its marker', async () => {
    show('awaiting-acceptance', servedVocabulary, pointsOn(counts('risk:risk-1:targetDate', 1)));
    const treatment = screen.getByRole('region', { name: 'Recommended treatment' });
    expect(terms(treatment)).toEqual(['Risk owner', 'Recommendation', 'Advice', 'Suggested treatment owner', 'Target date', 'Suggested resolve date', 'Executive approver']);
    expect(definition(treatment, 'Target date')).toHaveTextContent(/^31 March 2027$/);
    expect(await within(termOf(treatment, 'Target date')).findByRole('button', { name: '1 contest point on RSK-0042 · Target date: 1 open, 0 answered' })).toHaveTextContent('1 open');
  });

  it('shows Executive approver and Treatment resolve date in the released Ownership and treatment group, with their markers', async () => {
    show('released', servedVocabulary, pointsOn(counts('risk:risk-1:executiveApprover', 1), counts('risk:risk-1:treatmentResolveDate', 0, 1)));
    const ownership = screen.getByRole('region', { name: 'Ownership and treatment' });
    expect(terms(ownership)).toEqual(['Risk owner', 'Executive approver', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment resolve date', 'Treatment plan']);
    expect(definition(ownership, 'Executive approver')).toHaveTextContent(/^Alex Kim$/);
    // The served decision block's current decision, which release writes into the risk's treatment resolve date.
    expect(definition(ownership, 'Treatment resolve date')).toHaveTextContent(/^31 May 2027$/);
    expect(await within(termOf(ownership, 'Executive approver')).findByRole('button', { name: '1 contest point on RSK-0042 · Executive approver: 1 open, 0 answered' })).toHaveTextContent('1 open');
    expect(within(termOf(ownership, 'Treatment resolve date')).getByRole('button', { name: '1 contest point on RSK-0042 · Treatment resolve date: 0 open, 1 answered' })).toHaveTextContent('1 answered');
  });

  it('renders none of the six rows while the gate is closed: no served target and no point on it', () => {
    for (const stage of ['awaiting-acceptance', 'released'] as const) {
      const { unmount } = show(stage, narrowVocabulary, pointsOn(counts('risk:risk-1:riskStatement', 1)));
      for (const label of ['Issue statement', 'Risk cause', 'Potential impact', 'Treatment resolve date']) expect(within(card()).queryByText(label, { selector: 'dt' }), `${stage}: ${label}`).toBeNull();
      if (stage === 'released') expect(terms(screen.getByRole('region', { name: 'Ownership and treatment' }))).toEqual(ORIGINAL_OWNERSHIP);
      else expect(terms(screen.getByRole('region', { name: 'Recommended treatment' }))).toEqual(['Risk owner', 'Recommendation', 'Advice', 'Suggested treatment owner', 'Suggested resolve date', 'Executive approver']);
      unmount();
    }
  });

  it('opens a row on a served point alone, with its marker', async () => {
    const { unmount } = show('awaiting-acceptance', narrowVocabulary, pointsOn(counts('risk:risk-1:potentialImpact', 1), counts('risk:risk-1:targetDate', 1)));
    expect(terms(card()).slice(0, 2)).toEqual(['Potential impact', 'Information system impacted']);
    expect(await within(termOf(card(), 'Potential impact')).findByRole('button', { name: '1 contest point on RSK-0042 · Potential impact: 1 open, 0 answered' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Recommended treatment' })).getByText('Target date', { selector: 'dt' })).toBeInTheDocument();
    unmount();
    show('released', narrowVocabulary, pointsOn(counts('risk:risk-1:treatmentResolveDate', 1)));
    expect(terms(screen.getByRole('region', { name: 'Ownership and treatment' }))).toEqual(['Risk owner', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment resolve date', 'Treatment plan']);
  });

  it('leaves 10 §15.2’s other consumers unchanged: the released view without participation, the read-only editor and the report', () => {
    // The released view a reader without participation facts reads (10 §15.2), the analyst's among them.
    for (const assessment of [releasedDetail, { ...releasedDetail, actor: 'analyst' }] as ReleasedAssessmentDetailForActor[]) {
      const { unmount } = render(<ReleasedAssessmentDetailView assessment={assessment} controlsByRisk={{}} risks={[releasedRisk as never]} state="populated" />);
      for (const label of ['Issue statement', 'Risk cause', 'Potential impact', 'Executive approver', 'Treatment resolve date']) expect(screen.queryByText(label, { selector: 'dt' }), label).toBeNull();
      expect(terms(screen.getByRole('region', { name: 'Ownership and treatment' }))).toEqual(ORIGINAL_OWNERSHIP);
      unmount();
    }
    // The shared read-only Risk as the report and the editor's details render it (no marker), and as the editor's
    // read-only Risk renders it (with its field markers): neither gains a row.
    for (const fieldMarker of [undefined, () => <span>marker</span>]) {
      const { unmount } = render(<ReleasedRiskDetails groupHeadingLevel={4} implementations={[]} risk={releasedRisk as never} {...(fieldMarker ? { fieldMarker } : {})} />);
      expect(terms(screen.getByRole('region', { name: 'Ownership and treatment' }))).toEqual(ORIGINAL_OWNERSHIP);
      for (const label of ['Issue statement', 'Executive approver', 'Treatment resolve date']) expect(screen.queryByText(label, { selector: 'dt' })).toBeNull();
      unmount();
    }
    // The participant card passes the amendment's rows, and (pilot amendment 11) so does the editor's read-only risk, which
    // assessment-editor.test.tsx proves; the report never does.
    expect(readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-report.tsx'), 'utf8')).not.toMatch(/ownershipRows/);
    // 18-15 (F-B19): the editor's read-only risk is its extracted card.
    expect(readFileSync(resolve(process.cwd(), 'src/features/assessments/risk-card.tsx'), 'utf8').match(/ownershipRows=/g) ?? []).toHaveLength(1);
    expect(readFileSync(resolve(process.cwd(), 'src/features/assessments/released-assessment.tsx'), 'utf8')).toMatch(/ownershipRows=/);
  });
});
