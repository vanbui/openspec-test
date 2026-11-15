import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/app/assessments', useRouter: vi.fn(() => ({ replace: vi.fn() })) }));
/* 17-17: the participant view reaches the response stage's Server Actions, which run only on the server. */
vi.mock('@/features/responses/response-actions', () => ({ saveMyResponseAction: vi.fn(), submitMyResponseAction: vi.fn(), closeResponseRoundAction: vi.fn() }));

import { useRouter } from 'next/navigation';

import { TimeZoneProvider } from '@/components/csrm/local-time';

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
  ReleasedAssessmentList,
  ReleasedAssessmentListSkeleton,
  participantsOf,
} from './released-assessment';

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

  it('offers the Part, Stage and Response filters with 17-UI-SPEC §14.1’s options, and no status select', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);

    const options = (name: string) => [...screen.getByRole('combobox', { name }).querySelectorAll('option')].map((option) => [option.value, option.textContent]);
    expect(options('Filter by part')).toEqual([['', 'All parts'], ['requestor', 'Requestor'], ['risk-owner', 'Risk owner']]);
    expect(options('Filter by stage')).toEqual([['', 'All stages'], ['released-for-response', 'Released for response'], ['with-security-analyst', 'With the Security Analyst'], ['released', 'Released']]);
    expect(options('Filter by response')).toEqual([['', 'All'], ['me', 'Awaiting your response']]);
    // The stage's Released replaces the status select, whose one option read Released too.
    expect(screen.queryByRole('combobox', { name: 'Filter by status' })).not.toBeInTheDocument();
  });

  /* UL-08 (design direction §4 sizing): each select is a 44px touch target below 768px and 36px from 768px. */
  it('sizes the Part, Stage, Response and Overall rating selects as touch targets below 768px (UL-08)', () => {
    render(<ReleasedAssessmentList assessments={[releasedSummary]} />);
    for (const name of ['Filter by part', 'Filter by stage', 'Filter by response', 'Filter by overall rating']) {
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
      'Filter by response',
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

  it('writes the Part, Stage and Response filters to the address, shows their chips, and clears them with the others', () => {
    const replace = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ replace } as unknown as ReturnType<typeof useRouter>);
    const { rerender } = render(<ReleasedAssessmentList assessments={[awaited]} query={query} />);

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by part' }), { target: { value: 'risk-owner' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?part=risk-owner&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by stage' }), { target: { value: 'released-for-response' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?stage=released-for-response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by response' }), { target: { value: 'me' } });
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?awaiting=me&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<ReleasedAssessmentList assessments={[awaited]} query={{ ...query, part: 'risk-owner', stage: 'released-for-response', awaiting: 'me' }} />);
    expect(screen.getByRole('combobox', { name: 'Filter by part' })).toHaveValue('risk-owner');
    expect(screen.getByRole('combobox', { name: 'Filter by stage' })).toHaveValue('released-for-response');
    expect(screen.getByRole('combobox', { name: 'Filter by response' })).toHaveValue('me');
    const chips = screen.getAllByRole('button', { name: /^Remove .+ filter$/ }).map((button) => button.parentElement?.textContent?.trim());
    expect(chips).toEqual(['Part: Risk owner', 'Stage: Released for response', 'Response: Awaiting your response']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Response filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?part=risk-owner&stage=released-for-response&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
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
    expect(definition(view, 'Treatment status').querySelector('[data-slot="badge"]')).toHaveTextContent('In Progress');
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
    expect(screen.getByText('This is the released risk assessment.')).toBeInTheDocument();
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
    render(<ReleasedAssessmentDetailView assessment={viewOf('released', { parts: ['risk-owner'], ownRiskIds: ['risk-2'] })} controlsByRisk={{}} risks={[risk, sparseRisk]} showMine state="populated" />);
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
    expect(screen.getByText('This is the released risk assessment.')).toBeInTheDocument();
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
