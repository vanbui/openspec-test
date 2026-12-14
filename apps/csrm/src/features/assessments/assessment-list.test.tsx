import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const navigationMocks = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
const assignmentMocks = vi.hoisted(() => ({ changeAssigneeAction: vi.fn(), successToast: vi.fn(), toastError: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments',
  useRouter: () => navigationMocks,
}));
vi.mock('@/features/request-assignment/assignment-actions', () => ({ changeAssigneeAction: assignmentMocks.changeAssigneeAction }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: assignmentMocks.successToast }));
vi.mock('sonner', () => ({ toast: { error: assignmentMocks.toastError } }));
/* X-67: the Division and Business unit suggestion fields ask the values in use through the request's Server Action. */
const suggestRequestFieldValuesAction = vi.hoisted(() => vi.fn(async (): Promise<readonly string[]> => ['Finance', 'Facilities']));
/* 22-30 (D-19): the fields read the Admin's lists through it too; no list (null) is the field as before. */
const loadRequestListsAction = vi.hoisted(() => vi.fn(async (): Promise<readonly unknown[] | null> => null));
vi.mock('@/features/requests/request-actions', () => ({ suggestRequestFieldValuesAction, loadRequestListsAction }));
/* 18-03: the lists' column chooser loads through next/dynamic, the App Router's as the app bundles it. */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

afterEach(() => {
  assignmentMocks.changeAssigneeAction.mockReset();
  assignmentMocks.successToast.mockReset();
  assignmentMocks.toastError.mockReset();
  navigationMocks.refresh.mockReset();
});

import { TimeZoneProvider } from '@/components/csrm/local-time';
import { AssessmentList, AssessmentRequestList, AssessmentRequestListHeader, AssessmentRequestListSkeleton, AssignedRequestListHeader } from './assessment-list';
import type { AssessmentRequestQueueItem, AssessmentSummary } from './assessment-schema';

const assessmentRequest: AssessmentRequestQueueItem = {
  documentId: 'request-id',
  requestNumber: 'REQ-0042',
  title: 'Customer portal assessment',
  requestStatus: 'submitted',
  submittedDate: '2026-08-30T01:01:00.000Z',
  requestorName: 'Jane Doe',
  assessmentType: 'BAU',
  businessCriticality: 'Moderate',
  dueDate: '2026-10-15',
  daysSinceSubmission: 2,
  assignee: null,
  pickUp: 'allowed',
  unreadNotes: 0,
  inStage: null,
};

const viewer = { documentId: 'bob-id', displayName: 'Bob Doe' };

const assessment: AssessmentSummary = {
  documentId: 'assessment/id with spaces',
  assessmentNumber: 'ASM-0042',
  assessmentStatus: 'draft',
  summary: 'Reviewable deterministic draft.',
  overallRating: 'High',
  generatedDate: '2026-08-30T01:01:00.000Z',
  generatedBy: { documentId: 'bob-id', displayName: 'Bob Doe' },
  approvalDate: null,
  requestTitle: 'Customer portal assessment',
  riskCount: 0,
  highestResidualRating: null,
  stage: 'not-shared',
  readyToReleaseAndClose: false,
  openContestPointCount: 0,
};

/* W-3: a refused list is the page header (the route's) and the permission state alone, as the Risk Register's is. */
function expectOnlyTheRefusal(heading: string) {
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(screen.queryByText(/^Queue:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^\d+ results?$/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Page \d+ of \d+$/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^(Previous page|Next page|Use (compact|default) density)$/ })).not.toBeInTheDocument();
}

describe('the analyst review lists refused to their reader', () => {
  it('shows only the refusal on the assessment request queue', () => {
    render(<AssessmentRequestList requests={[assessmentRequest]} state="permission" />);
    expectOnlyTheRefusal('You don’t have access to assessment requests');
    expect(screen.queryByText(assessmentRequest.title)).not.toBeInTheDocument();
  });

  it('shows only the refusal on the risk assessment list', () => {
    render(<AssessmentList assessments={[assessment]} state="permission" />);
    expectOnlyTheRefusal('You don’t have access to risk assessments');
    expect(screen.queryByText(assessment.assessmentNumber)).not.toBeInTheDocument();
  });
});

/*
 * Verdict 4a: both analyst review lists show the direction's filter chips (section 4 DataTable) for their status and
 * search filters, so a filtered list never looks, or prints, like an unfiltered one. The queue has its own line.
 */
describe('filter chips on the analyst review lists', () => {
  it('shows the status and search of the request queue as chips, each removable', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentRequestList query={{ q: 'portal', queue: 'released', sort: 'submittedDate:desc', page: 1, pageSize: 25, status: 'approved' }} requests={[assessmentRequest]} />);

    expect(screen.getByText('Search: portal')).toBeInTheDocument();
    expect(screen.getByText('Status: Released')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Status filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?q=portal&queue=released&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Search filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?status=approved&queue=released&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    // The chips' Clear filters clears what the chips show and keeps the chosen queue.
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=released&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows the status of the risk assessment list by its label, Released for approved', () => {
    render(<AssessmentList assessments={[assessment]} query={{ q: 'vendor', sort: 'generatedDate:desc', page: 1, pageSize: 25, status: 'approved' }} />);

    expect(screen.getByText('Search: vendor')).toBeInTheDocument();
    expect(screen.getByText('Status: Released')).toBeInTheDocument();
    expect(screen.queryByText('Status: approved')).not.toBeInTheDocument();
  });

  it('shows no chip while no filter is active', () => {
    render(<AssessmentList assessments={[assessment]} />);
    expect(screen.queryByText(/^(Status|Search): /)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
});

describe('assessment review list record navigation', () => {
  it('uses the encoded identifier as the only record opener in card and table variants', () => {
    const { container } = render(<AssessmentList assessments={[assessment]} />);
    const links = screen.getAllByRole('link', { name: 'ASM-0042' });

    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/app/review/assessments/assessment%2Fid%20with%20spaces');
      expect(link).toHaveClass('record-link');
    }
    expect(screen.queryByRole('link', { name: /open asm-0042/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Customer portal assessment').every((title) => title.closest('a') === null)).toBe(true);
    expect(container.querySelectorAll('tr[tabindex], [role="listitem"][tabindex]')).toHaveLength(0);
    expect(container.querySelectorAll('tr[role="link"], [role="listitem"][role="link"]')).toHaveLength(0);
  });

  it('uses the shared micro-label token for both desktop table headers', () => {
    const { container } = render(
      <>
        <AssessmentRequestList requests={[assessmentRequest]} />
        <AssessmentList assessments={[assessment]} />
      </>,
    );

    const headers = container.querySelectorAll('th');
    // Nine triage columns, Assigned to and (21-07) In stage on the request queue (D-29; 13-12), nine on the risk assessment
    // list (D-31; 20-21's Assessment type; 17.2-PLAN-CHECK ruling 36: Contest points always last).
    expect(headers).toHaveLength(20);
    for (const header of headers) {
      expect(header).toHaveClass(
        'font-mono',
        'text-[length:var(--text-micro-size)]',
        'font-normal',
        'uppercase',
        'tracking-[var(--tracking-micro)]',
        'text-muted-foreground',
      );
      expect(header).not.toHaveClass('text-xs', 'tracking-wide');
    }
  });

  it('clears request filters to the request collection default sort', () => {
    render(
      <AssessmentRequestList
        query={{
          q: 'portal',
          queue: 'requires-attention',
          sort: 'submittedDate:desc',
          page: 2,
          pageSize: 25,
          status: 'submitted',
        }}
        requests={[]}
      />,
    );

    // The empty state's Clear filters; the chip row above the table offers its own (verdict 4a).
    fireEvent.click(within(document.querySelector<HTMLElement>('[data-state-kind="empty"]')!).getByRole('button', { name: 'Clear filters' }));

    expect(navigationMocks.replace).toHaveBeenCalledWith(
      '/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('names and navigates the analyst queue buckets', () => {
    render(<AssessmentRequestList requests={[]} />);

    expect(screen.getByText('Queue:')).toHaveTextContent('Requires attention');
    expect(screen.getByRole('combobox', { name: 'Filter by queue' })).toHaveValue('requires-attention');
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by queue' }), { target: { value: 'released' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?queue=released&sort=submittedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('offers released statuses and a return to the default queue when empty', () => {
    render(<AssessmentRequestList query={{ q: '', queue: 'released', sort: 'submittedDate:desc', page: 1, pageSize: 25 }} requests={[]} />);

    // The queue select has its own Released bucket, so the request status options are read inside their select.
    const statusFilter = screen.getByRole('combobox', { name: 'Filter by status' });
    expect(within(statusFilter).getByRole('option', { name: 'Released' })).toHaveValue('approved');
    expect(within(statusFilter).getByRole('option', { name: 'Closed' })).toBeInTheDocument();
    expect(screen.getByText('No assessment requests match these filters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('keeps complete human-readable request statuses independent of queue and applies shared select focus treatment', () => {
    const { rerender } = render(<AssessmentRequestList requests={[]} />);
    const expectedLabels = ['Draft', 'Submitted', 'Questionnaire in progress', 'Risk assessment drafted', 'Under review', 'Released', 'Closed'];
    const statusOptions = () => [...screen.getByRole('combobox', { name: 'Filter by status' }).querySelectorAll('option')].slice(1).map((option) => option.textContent);

    expect(statusOptions()).toEqual(expectedLabels);
    expect(screen.getByRole('combobox', { name: 'Filter by status' })).toHaveClass('focus-visible:ring-ring');
    expect(screen.getByRole('combobox', { name: 'Filter by queue' })).toHaveClass('focus-visible:ring-ring');

    rerender(<AssessmentRequestList query={{ q: '', queue: 'released', sort: 'submittedDate:desc', page: 1, pageSize: 25 }} requests={[]} />);
    expect(statusOptions()).toEqual(expectedLabels);
  });

  it('names each search input after the records it searches, visible label and name alike (D-30)', () => {
    // The retired generic label, in any capitalisation.
    const genericSearchLabel = /search collection/i;
    const view = render(<AssessmentRequestList requests={[]} />);
    // The queue search matches the request number or the title (D-30, UI-SPEC §7.1).
    const requestSearch = screen.getByRole('searchbox', { name: 'Search by number or title' });
    expect(requestSearch.closest('label')?.firstChild?.textContent).toBe('Search by number or title');
    expect(screen.queryByText(genericSearchLabel)).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: genericSearchLabel })).not.toBeInTheDocument();
    view.unmount();

    render(<AssessmentList assessments={[]} />);
    const assessmentSearch = screen.getByRole('searchbox', { name: 'Search risk assessments' });
    expect(assessmentSearch.closest('label')?.firstChild?.textContent).toBe('Search risk assessments');
    expect(screen.queryByText(genericSearchLabel)).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: genericSearchLabel })).not.toBeInTheDocument();
  });

  it('offers all labelled assessment statuses, the released one as Released', () => {
    render(<AssessmentList assessments={[]} />);

    const options = [...screen.getByRole('combobox', { name: 'Filter by status' }).querySelectorAll('option')];
    expect(options.map((option) => option.textContent)).toEqual([
      'All statuses', 'Draft', 'In review', 'Released', 'Closed',
    ]);
    // Only the label changes: the stored value and query parameter stay approved.
    expect(options.map((option) => option.value)).toEqual(['', 'draft', 'in-review', 'approved', 'closed']);
  });

  it('shows each risk assessment status through the shared tinted badge in the table and the cards', () => {
    const released: AssessmentSummary = { ...assessment, documentId: 'released-id', assessmentNumber: 'ASM-0043', assessmentStatus: 'approved' };
    const { container } = render(<AssessmentList assessments={[assessment, released]} />);

    for (const slot of ['data-table-desktop', 'data-table-mobile']) {
      const surface = container.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      expect(surface, slot).not.toBeNull();
      const badges = [...(surface as HTMLElement).querySelectorAll<HTMLElement>('[data-slot="badge"]')];
      expect(badges.map((badge) => [badge.textContent, badge.dataset.tone, badge.dataset.variant]), slot).toEqual([
        ['Draft', 'warning', 'warning'],
        ['Released', 'success', 'success'],
      ]);
      for (const badge of badges) expect(badge.querySelectorAll('svg'), `${slot} ${badge.textContent}`).toHaveLength(1);
    }
    expect(screen.queryByText('Approved')).not.toBeInTheDocument();
  });

  it('keeps the request badges on the request review list, in the submitted success tone', () => {
    const { container } = render(<AssessmentRequestList requests={[assessmentRequest]} />);

    const badges = [...container.querySelectorAll<HTMLElement>('[data-slot="badge"]')];
    expect(badges).toHaveLength(2);
    for (const badge of badges) {
      expect(badge).toHaveTextContent('Submitted');
      expect(badge).toHaveAttribute('data-tone', 'success');
    }
  });
});

/*
 * D-29 and UI-SPEC §7.1: the request queue shows the facts the analyst triages by, all from the server. Business
 * criticality is a business attribute in plain text, never the risk severity badge (UI-D27); the age is the server's
 * daysSinceSubmission; the submission instant reads in the viewer's time zone and the due date as its calendar day (D-55).
 */
describe('the request queue triage columns', () => {
  const triageRequest: AssessmentRequestQueueItem = {
    documentId: 'triage-id',
    requestNumber: 'RAR-2026-TRIAGE',
    title: 'Customer portal',
    requestStatus: 'submitted',
    submittedDate: '2026-09-27T23:30:00.000Z',
    requestorName: 'Jane Requestor',
    assessmentType: 'Project',
    businessCriticality: 'High',
    dueDate: '2026-10-30',
    daysSinceSubmission: 4,
    assignee: null,
    pickUp: 'not-offered',
    unreadNotes: 0,
    inStage: null,
  };

  function desktopRows(container: HTMLElement) {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]');
    expect(table).not.toBeNull();
    return within(table as HTMLElement).getAllByRole('row').slice(1);
  }

  const cellTexts = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

  it('heads the ten columns in order, Assigned to after Status (13-UI-SPEC §2.2)', () => {
    const { container } = render(<AssessmentRequestList requests={[triageRequest]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;

    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Assigned to', 'Due date', 'Age', 'In stage', 'Submitted',
    ]);
  });

  it('shows who asked, what kind, how critical, when due, how old and when submitted, in the viewer’s zone', () => {
    const { container } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <AssessmentRequestList requests={[triageRequest]} />
      </TimeZoneProvider>,
    );
    const [row] = desktopRows(container);

    expect(cellTexts(row)).toEqual([
      'RAR-2026-TRIAGE', 'Customer portal', 'Jane Requestor', 'Project', 'High', 'Submitted', 'Not picked up', '30 Oct 2026', '4 days', 'Not recorded', '28 Sept 2026',
    ]);
    const cells = within(row).getAllByRole('cell');
    expect(cells[4].querySelector('[data-slot="badge"]'), 'business criticality is plain text').toBeNull();
    expect(cells[4].querySelector('svg')).toBeNull();
    expect(cells[10].querySelector('time')).toHaveAttribute('dateTime', '2026-09-27T23:30:00.000Z');
  });

  it('writes the age out in days, zero and one included', () => {
    const { container } = render(
      <AssessmentRequestList
        requests={[
          { ...triageRequest, documentId: 'today', requestNumber: 'RAR-2026-TODAY', daysSinceSubmission: 0 },
          { ...triageRequest, documentId: 'yesterday', requestNumber: 'RAR-2026-YESTERDAY', daysSinceSubmission: 1 },
        ]}
      />,
    );

    expect(desktopRows(container).map((row) => cellTexts(row)[8])).toEqual(['0 days', '1 day']);
  });

  it('reads Not recorded or Not provided for each fact the request does not carry', () => {
    const { container } = render(
      <AssessmentRequestList
        requests={[{
          ...triageRequest,
          submittedDate: null,
          requestorName: null,
          assessmentType: null,
          businessCriticality: null,
          dueDate: null,
          daysSinceSubmission: null,
        }]}
      />,
    );
    const [row] = desktopRows(container);

    expect(cellTexts(row).slice(2)).toEqual([
      'Not recorded', 'Not provided', 'Not provided', 'Submitted', 'Not picked up', 'Not provided', 'Not recorded', 'Not recorded', 'Not recorded',
    ]);
  });

  it('sorts by request, title, status, due date, time in stage and submission, where the server sorts, and not by age', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentRequestList requests={[triageRequest]} />);

    for (const header of ['Request', 'Title', 'Status', 'Due date', 'In stage', 'Submitted']) {
      expect(screen.getByRole('button', { name: `Sort by ${header}` })).toBeInTheDocument();
    }
    for (const header of ['Requestor', 'Assessment type', 'Business criticality', 'Assigned to', 'Age']) {
      expect(screen.queryByRole('button', { name: `Sort by ${header}` })).not.toBeInTheDocument();
    }
    // The default order is the newest submission first.
    expect(screen.getByRole('columnheader', { name: /Submitted/ })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: 'Sort by Due date' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?sort=dueDate%3Aasc&pageSize=25',
      { scroll: false },
    );
  });
});

/*
 * D-30 and UI-SPEC §7.1: All requests lists every request in review scope, and on a phone each request is a card
 * with the triage facts: the number with its status, the title, who asked and when it is due, and its age.
 */
describe('the request queue views and phone cards', () => {
  const cardRequest: AssessmentRequestQueueItem = {
    documentId: 'card-id',
    requestNumber: 'RAR-2026-CARD',
    title: 'Customer portal',
    requestStatus: 'submitted',
    submittedDate: '2026-09-27T23:30:00.000Z',
    requestorName: 'Jane Requestor',
    assessmentType: 'Project',
    businessCriticality: 'High',
    dueDate: '2026-10-30',
    daysSinceSubmission: 4,
    assignee: null,
    pickUp: 'not-offered',
    unreadNotes: 0,
    inStage: null,
  };

  function mobileCards(container: HTMLElement) {
    const list = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    expect(list).not.toBeNull();
    return [...(list as HTMLElement).querySelectorAll<HTMLElement>('article')];
  }

  it('offers All requests after the other queues, and names it above the controls when chosen', () => {
    navigationMocks.replace.mockClear();
    const { rerender } = render(<AssessmentRequestList requests={[]} />);
    const queue = screen.getByRole('combobox', { name: 'Filter by queue' });

    expect([...queue.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['Requires attention', 'requires-attention'],
      ['Awaiting the business', 'awaiting-requestor'],
      ['Generation in progress', 'generation-in-progress'],
      ['All open', 'open'],
      ['Released', 'released'],
      ['All requests', 'all'],
    ]);
    fireEvent.change(queue, { target: { value: 'all' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?queue=all&sort=submittedDate%3Adesc&pageSize=25',
      { scroll: false },
    );

    rerender(<AssessmentRequestList query={{ q: '', queue: 'all', sort: 'submittedDate:desc', page: 1, pageSize: 25 }} requests={[cardRequest]} />);
    expect(screen.getByText('Queue:')).toHaveTextContent('Queue: All requests');
    expect(screen.getByRole('combobox', { name: 'Filter by queue' })).toHaveValue('all');
  });

  it('shows the number with its status, the title, who holds it, who asked with the due date, and the age on each card', () => {
    const { container } = render(<AssessmentRequestList requests={[cardRequest]} />);
    const [card] = mobileCards(container);
    const lines = [...card.children] as HTMLElement[];

    expect(lines).toHaveLength(5);
    expect(within(lines[0]).getByRole('link', { name: 'RAR-2026-CARD' })).toHaveAttribute('href', '/app/review/requests/card-id');
    expect(within(lines[0]).getByText('Submitted').closest('[data-slot="badge"]')).not.toBeNull();
    expect(within(lines[1]).getByRole('link', { name: 'Customer portal' })).toHaveAttribute('href', '/app/review/requests/card-id');
    expect(lines[2]).toHaveTextContent(/^Not picked up$/);
    expect(lines[3]).toHaveTextContent(/^Jane Requestor · Due 30 Oct 2026$/);
    expect(lines[4]).toHaveTextContent(/^Age 4 days$/);
  });

  it('says No due date, and Not recorded for a missing requestor or age, on a card', () => {
    const { container } = render(
      <AssessmentRequestList
        requests={[
          { ...cardRequest, documentId: 'bare', requestNumber: 'RAR-2026-BARE', requestorName: null, dueDate: null, daysSinceSubmission: null },
          { ...cardRequest, documentId: 'new', requestNumber: 'RAR-2026-NEW', dueDate: null, daysSinceSubmission: 1 },
        ]}
      />,
    );
    const [bare, recent] = mobileCards(container).map((card) => [...card.children] as HTMLElement[]);

    expect(bare[3]).toHaveTextContent(/^Not recorded · No due date$/);
    expect(bare[4]).toHaveTextContent(/^Age not recorded$/);
    expect(recent[3]).toHaveTextContent(/^Jane Requestor · No due date$/);
    expect(recent[4]).toHaveTextContent(/^Age 1 day$/);
  });
});

/*
 * 13-UI-SPEC §2.2, §2.3 and §7 (D-13, D-16, D-07): the Requests queue names who holds each request in an Assigned to
 * column after Status, offers Pick up where Strapi says this viewer may take it, and says You raised it on the viewer's
 * own request. The server's pickUp decides; the web never infers it.
 */
describe('the Assigned to column and Pick up on the Requests queue', () => {
  const base: AssessmentRequestQueueItem = {
    documentId: 'held-id',
    requestNumber: 'RAR-2026-HELD',
    title: 'Held request',
    requestStatus: 'submitted',
    submittedDate: '2026-09-27T23:30:00.000Z',
    requestorName: 'Jane Requestor',
    assessmentType: 'Project',
    businessCriticality: 'High',
    dueDate: '2026-10-30',
    daysSinceSubmission: 4,
    assignee: { documentId: 'sam-id', displayName: 'Sam Analyst' },
    pickUp: 'not-offered',
    unreadNotes: 0,
    inStage: null,
  };
  const open: AssessmentRequestQueueItem = { ...base, documentId: 'open-id', requestNumber: 'RAR-2026-OPEN', assignee: null, pickUp: 'allowed' };
  const waiting: AssessmentRequestQueueItem = { ...base, documentId: 'waiting-id', requestNumber: 'RAR-2026-WAIT', assignee: null, pickUp: 'not-offered' };
  const own: AssessmentRequestQueueItem = { ...base, documentId: 'own-id', requestNumber: 'RAR-2026-OWN', assignee: null, pickUp: 'own-request' };

  const assignedCell = (container: HTMLElement, requestNumber: string) => {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const row = within(table).getByRole('link', { name: requestNumber }).closest('tr') as HTMLElement;
    return within(row).getAllByRole('cell')[6];
  };
  const card = (container: HTMLElement, requestNumber: string) => {
    const list = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]') as HTMLElement;
    return within(list).getByRole('link', { name: requestNumber }).closest('article') as HTMLElement;
  };

  it('shows the holder’s name, Pick up, Not picked up, and You raised it on the viewer’s own request', () => {
    const { container } = render(<AssessmentRequestList requests={[base, open, waiting, own]} viewer={viewer} />);

    expect(assignedCell(container, 'RAR-2026-HELD')).toHaveTextContent(/^Sam Analyst$/);
    expect(within(assignedCell(container, 'RAR-2026-OPEN')).getByRole('button', { name: 'Pick up RAR-2026-OPEN' })).toHaveTextContent('Pick up');
    expect(assignedCell(container, 'RAR-2026-WAIT')).toHaveTextContent(/^Not picked up$/);
    expect(within(assignedCell(container, 'RAR-2026-WAIT')).queryByRole('button')).not.toBeInTheDocument();
    const ownCell = assignedCell(container, 'RAR-2026-OWN');
    expect(within(ownCell).getByText('Not picked up')).toBeInTheDocument();
    expect(within(ownCell).getByText('You raised it')).toBeInTheDocument();
    expect(within(ownCell).queryByRole('button')).not.toBeInTheDocument();
  });

  it('says who holds the request on each card, with a full-width Pick up as the card’s last element', () => {
    const { container } = render(<AssessmentRequestList requests={[base, open, own]} viewer={viewer} />);

    expect(card(container, 'RAR-2026-HELD')).toHaveTextContent('Assigned to Sam Analyst');
    const openCard = card(container, 'RAR-2026-OPEN');
    expect(openCard).toHaveTextContent('Not picked up');
    const pickUp = within(openCard).getByRole('button', { name: 'Pick up RAR-2026-OPEN' });
    expect(pickUp.className).toMatch(/\bw-full\b/);
    expect(openCard.lastElementChild?.contains(pickUp)).toBe(true);
    expect(card(container, 'RAR-2026-OWN')).toHaveTextContent('You raised it');
    expect(within(card(container, 'RAR-2026-OWN')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('picks the request up from its row with the viewer’s name shown at once and an Undo toast', async () => {
    const user = userEvent.setup();
    assignmentMocks.changeAssigneeAction.mockResolvedValueOnce({
      ok: true,
      data: { assignee: viewer, assignedBy: viewer, assignedAt: '2026-10-09T01:02:03.000Z', actions: ['reassign', 'unassign'], ownRequest: false, history: [], viewer },
    });
    const { container } = render(<AssessmentRequestList requests={[open]} viewer={viewer} />);

    await user.click(within(assignedCell(container, 'RAR-2026-OPEN')).getByRole('button', { name: 'Pick up RAR-2026-OPEN' }));
    expect(assignedCell(container, 'RAR-2026-OPEN')).toHaveTextContent('Bob Doe');
    expect(assignmentMocks.changeAssigneeAction).toHaveBeenCalledWith({ requestId: 'open-id', requestNumber: 'RAR-2026-OPEN', analyst: 'bob-id', expectedAnalyst: null });
    await waitFor(() => expect(assignmentMocks.successToast).toHaveBeenCalledWith('You picked up RAR-2026-OPEN.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })));
    await act(async () => undefined);
  });

  it('offers no Pick up without a viewer the read named, and hides the column where the view asks', () => {
    const { container, rerender } = render(<AssessmentRequestList requests={[open]} />);
    expect(within(assignedCell(container, 'RAR-2026-OPEN')).queryByRole('button')).not.toBeInTheDocument();
    expect(assignedCell(container, 'RAR-2026-OPEN')).toHaveTextContent(/^Not picked up$/);

    rerender(<AssessmentRequestList requests={[open]} showAssignee={false} viewer={viewer} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    expect(within(table).queryByRole('columnheader', { name: 'Assigned to' })).not.toBeInTheDocument();
  });
});

/*
 * 13-UI-SPEC §2.2 and §16 U2 (D-13, D-24; UI-D9, UI-D10, UI-D30): Requests filters by who holds a request and by new
 * notes, each with its chip; All open joins the queue select; Requires attention drops "my"; an unread line under the
 * title opens the request's notes; and the description says the queue is the team's pick-up pool.
 */
describe('the Requests queue filters, unread line and labels (13-12)', () => {
  const base: AssessmentRequestQueueItem = {
    documentId: 'unread-id',
    requestNumber: 'RAR-2026-NOTES',
    title: 'Vendor support platform',
    requestStatus: 'submitted',
    submittedDate: '2026-09-27T23:30:00.000Z',
    requestorName: 'Jane Requestor',
    assessmentType: 'Project',
    businessCriticality: 'High',
    dueDate: '2026-10-30',
    daysSinceSubmission: 4,
    assignee: null,
    pickUp: 'allowed',
    unreadNotes: 2,
    inStage: null,
  };
  const defaults = { q: '', queue: 'requires-attention' as const, sort: 'submittedDate:desc' as const, page: 1, pageSize: 25 as const };

  it('names the default queue Requires attention and offers All open between Generation in progress and Released', () => {
    render(<AssessmentRequestList requests={[]} />);
    expect(screen.getByText('Queue:')).toHaveTextContent('Queue: Requires attention');
    expect([...screen.getByRole('combobox', { name: 'Filter by queue' }).querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['Requires attention', 'requires-attention'],
      ['Awaiting the business', 'awaiting-requestor'],
      ['Generation in progress', 'generation-in-progress'],
      ['All open', 'open'],
      ['Released', 'released'],
      ['All requests', 'all'],
    ]);
  });

  it('describes Requests as the team’s submitted requests to pick up', () => {
    render(<AssessmentRequestListHeader />);
    expect(screen.getByText('Submitted requests across the team. Pick up a request to make it yours.')).toBeInTheDocument();
    expect(screen.queryByText('Review submitted requests and start draft generation.')).not.toBeInTheDocument();
  });

  it('filters by Assigned to and Notes, each shown as a removable chip', () => {
    navigationMocks.replace.mockClear();
    const { rerender } = render(<AssessmentRequestList query={defaults} requests={[base]} viewer={viewer} />);

    const assignedTo = screen.getByRole('combobox', { name: 'Assigned to' });
    expect([...assignedTo.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['Anyone', ''], ['Me', 'me'], ['Not picked up', 'unassigned'],
    ]);
    fireEvent.change(assignedTo, { target: { value: 'unassigned' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assignee=unassigned&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    const notes = screen.getByRole('combobox', { name: 'Notes' });
    expect([...notes.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['All requests', ''], ['With new notes', 'unread'],
    ]);
    fireEvent.change(notes, { target: { value: 'unread' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?notes=unread&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<AssessmentRequestList query={{ ...defaults, queue: 'open', assignee: 'me', notes: 'unread' }} requests={[base]} viewer={viewer} />);
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveValue('me');
    expect(screen.getByRole('combobox', { name: 'Notes' })).toHaveValue('unread');
    expect(screen.getByText('Assigned to: Me')).toBeInTheDocument();
    expect(screen.getByText('Notes: New notes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Assigned to filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&notes=unread&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Notes filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&assignee=me&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<AssessmentRequestList query={{ ...defaults, assignee: 'unassigned' }} requests={[base]} viewer={viewer} />);
    expect(screen.getByText('Assigned to: Not picked up')).toBeInTheDocument();
  });

  it('clears the Assigned to and Notes filters with the rest, and counts them as filters when the list is empty', () => {
    navigationMocks.replace.mockClear();
    const { rerender } = render(<AssessmentRequestList query={{ ...defaults, queue: 'open', assignee: 'me', notes: 'unread', q: 'vendor' }} requests={[base]} viewer={viewer} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<AssessmentRequestList query={{ ...defaults, notes: 'unread' }} requests={[]} viewer={viewer} />);
    expect(screen.getByText('No assessment requests match these filters')).toBeInTheDocument();
    fireEvent.click(within(document.querySelector<HTMLElement>('[data-state-kind="empty"]')!).getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows the new notes under the title, outside its clamp, as a link to the request’s notes', () => {
    const { container } = render(<AssessmentRequestList requests={[base, { ...base, documentId: 'one-id', requestNumber: 'RAR-2026-ONE', unreadNotes: 1 }, { ...base, documentId: 'none-id', requestNumber: 'RAR-2026-NONE', unreadNotes: 0 }]} viewer={viewer} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const titleCell = (requestNumber: string) => within(within(table).getByRole('link', { name: requestNumber }).closest('tr') as HTMLElement).getAllByRole('cell')[1];

    const two = within(titleCell('RAR-2026-NOTES')).getByRole('link', { name: '2 new notes on RAR-2026-NOTES' });
    expect(two).toHaveAttribute('href', '/app/review/requests/unread-id#notes');
    expect(two).toHaveTextContent(/^2 new notes$/);
    expect(two.closest('.line-clamp-2')).toBeNull();
    expect(within(titleCell('RAR-2026-ONE')).getByRole('link', { name: '1 new note on RAR-2026-ONE' })).toHaveTextContent(/^1 new note$/);
    expect(within(titleCell('RAR-2026-NONE')).queryByText(/new note/)).not.toBeInTheDocument();
  });

  it('shows the unread line, then who holds the request, after the title on a card, with Pick up last', () => {
    const { container } = render(<AssessmentRequestList requests={[base]} viewer={viewer} />);
    const list = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]') as HTMLElement;
    const card = list.querySelector('article') as HTMLElement;
    const lines = [...card.children] as HTMLElement[];

    expect(within(lines[2]).getByRole('link', { name: '2 new notes on RAR-2026-NOTES' })).toHaveAttribute('href', '/app/review/requests/unread-id#notes');
    expect(lines[3]).toHaveTextContent(/^Not picked up$/);
    expect(lines[4]).toHaveTextContent(/^Jane Requestor · Due 30 Oct 2026$/);
    expect(lines[5]).toHaveTextContent(/^Age 4 days$/);
    expect(within(lines[6]).queryByRole('button') ?? lines[6]).toHaveAccessibleName('Pick up RAR-2026-NOTES');
    expect(lines).toHaveLength(7);
  });
});

/*
 * D-31 and UI-SPEC §7.2: the risk assessment list identifies each assessment by its request's title and shows how much
 * risk it holds: the server's Risk count and highest residual rating, the severity badge with its text and icon. The
 * release instant reads in the viewer's zone (D-55).
 */
describe('the risk assessment list columns', () => {
  const rated: AssessmentSummary = {
    documentId: 'rated-id',
    assessmentNumber: 'ASM-2026-2XX26G',
    assessmentStatus: 'approved',
    summary: 'Summary no longer shown in the list.',
    overallRating: 'High',
    generatedDate: '2026-09-20T01:00:00.000Z',
    generatedBy: { documentId: 'bob-id', displayName: 'Bob Doe' },
    approvalDate: '2026-09-26T23:30:00.000Z',
    requestTitle: 'UAT-A: Brightwage People cloud HR and payroll platform',
    riskCount: 4,
    highestResidualRating: 'Critical',
    stage: 'released',
    readyToReleaseAndClose: false,
    openContestPointCount: 0,
  };
  const bare: AssessmentSummary = {
    ...rated,
    documentId: 'bare-id',
    assessmentNumber: 'ASM-2026-BARE',
    assessmentStatus: 'draft',
    generatedBy: null,
    approvalDate: null,
    requestTitle: null,
    riskCount: 0,
    highestResidualRating: null,
    stage: 'not-shared',
  };

  function desktopRows(container: HTMLElement) {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]');
    expect(table).not.toBeNull();
    return within(table as HTMLElement).getAllByRole('row').slice(1);
  }

  function mobileCards(container: HTMLElement) {
    const list = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    expect(list).not.toBeNull();
    return [...(list as HTMLElement).querySelectorAll<HTMLElement>('article')];
  }

  const cellTexts = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

  /* 17.2-PLAN-CHECK ruling 36; 17.2-UI-SPEC pilot amendment 7: Contest points is always the last column, on every page. */
  it('heads the nine columns in order, Request title in place of Summary, Assessment type before Contest points last, on a page with or without an open point (20-21)', () => {
    const headers = [
      'Assessment', 'Request title', 'Status', 'Risks', 'Highest residual rating', 'Draft initiated by', 'Released', 'Assessment type', 'Contest points',
    ];
    const plain = render(<AssessmentList assessments={[rated]} />);
    expect(within(plain.container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]')!).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(headers);
    plain.unmount();
    const { container } = render(<AssessmentList assessments={[rated, { ...rated, documentId: 'contested-id', openContestPointCount: 2 }]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;

    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(headers);
    expect(screen.queryByText('Summary no longer shown in the list.')).not.toBeInTheDocument();
  });

  it('shows the request title, the Risk count, the highest residual rating and the local release date', () => {
    const { container } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <AssessmentList assessments={[rated]} />
      </TimeZoneProvider>,
    );
    const [row] = desktopRows(container);

    expect(cellTexts(row)).toEqual([
      'ASM-2026-2XX26G', 'UAT-A: Brightwage People cloud HR and payroll platform', 'Released', '4', 'Critical', 'Bob Doe', '27 Sept 2026', 'Not set', '',
    ]);
    const cells = within(row).getAllByRole('cell');
    const rating = within(cells[4]).getByLabelText('Severity: critical (4 of 4)');
    expect(rating.closest('[data-slot="badge"]')).not.toBeNull();
    expect(rating.querySelectorAll('svg')).toHaveLength(1);
    expect(within(cells[6]).getByText('27 Sept 2026').tagName).toBe('TIME');
  });

  it('wraps the request title as a long-text column, clamped to two lines with its full text in the DOM', () => {
    const { container } = render(<AssessmentList assessments={[rated]} />);
    const [row] = desktopRows(container);
    const title = within(row).getAllByRole('cell')[1];

    expect(title).toHaveClass('whitespace-normal');
    expect(within(title).getByText('UAT-A: Brightwage People cloud HR and payroll platform')).toHaveClass('line-clamp-2');
  });

  it('reads Not recorded, Not rated and Not released for each fact an assessment does not carry', () => {
    const { container } = render(<AssessmentList assessments={[bare]} />);
    const [row] = desktopRows(container);

    expect(cellTexts(row)).toEqual(['ASM-2026-BARE', 'Not recorded', 'Draft', '0', 'Not rated', 'Not recorded', 'Not released', 'Not set', '']);
  });

  it('shows the number with its status, the request title, the Risks with the highest residual rating, who drafted it and when it was released on each card', () => {
    const { container } = render(
      <TimeZoneProvider zone="Australia/Brisbane">
        <AssessmentList
          assessments={[
            rated,
            { ...rated, documentId: 'one-id', assessmentNumber: 'ASM-2026-ONE', riskCount: 1, highestResidualRating: 'Low' },
            { ...rated, documentId: 'unrated-id', assessmentNumber: 'ASM-2026-UNRATED', riskCount: 2, highestResidualRating: null },
            bare,
          ]}
        />
      </TimeZoneProvider>,
    );
    const [first, one, unrated, empty] = mobileCards(container).map((card) => [...card.children] as HTMLElement[]);

    expect(first).toHaveLength(5);
    expect(within(first[0]).getByRole('link', { name: 'ASM-2026-2XX26G' })).toHaveAttribute('href', '/app/review/assessments/rated-id');
    expect(within(first[0]).getByText('Released').closest('[data-slot="badge"]')).not.toBeNull();
    expect(first[1]).toHaveTextContent(/^UAT-A: Brightwage People cloud HR and payroll platform$/);
    expect(first[2]).toHaveTextContent(/^4 Risks · Highest residual Critical$/);
    expect(within(first[2]).getByLabelText('Severity: critical (4 of 4)')).toBeInTheDocument();
    expect(first[3]).toHaveTextContent(/^Draft initiated by Bob Doe$/);
    expect(first[4]).toHaveTextContent(/^Released 27 Sept 2026$/);
    expect(one[2]).toHaveTextContent(/^1 Risk · Highest residual Low$/);
    expect(unrated[2]).toHaveTextContent(/^2 Risks · Highest residual Not rated$/);

    expect(empty).toHaveLength(4);
    expect(empty[1]).toHaveTextContent(/^Not recorded$/);
    expect(empty[2]).toHaveTextContent(/^No Risks yet$/);
    expect(empty[3]).toHaveTextContent(/^Draft initiated by Not recorded$/);
  });
});

/*
 * Plan 17-18 (D-06; 17-UI-SPEC §14.3; UI-D17): while the business responds or the analyst decides the responses, the
 * Status cell and the card add the stage badge on a second line; no new column or filter.
 */
describe('the risk assessment list’s stage line (17-18)', () => {
  const shared = (stage: AssessmentSummary['stage']): AssessmentSummary => ({ ...assessment, documentId: `id-${stage}`, assessmentNumber: `ASM-${stage}`, assessmentStatus: 'in-review', stage });

  it.each(['released-for-response', 'with-security-analyst'] as const)('adds the %s stage badge under the status in the cell and on the card', (stage) => {
    const { container } = render(<AssessmentList assessments={[shared(stage)]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const status = within(within(table).getAllByRole('row')[1]).getAllByRole('cell')[2];
    const label = stage === 'released-for-response' ? 'Released for response' : 'With the Security Analyst';

    expect(status).toHaveTextContent(`In review${label}`);
    const badges = [...status.querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent);
    expect(badges).toEqual(['In review', label]);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect([...(card.children[0] as HTMLElement).querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent)).toEqual(['In review', label]);
  });

  it.each(['not-shared', 'released'] as const)('shows the status alone at %s', (stage) => {
    const { container } = render(<AssessmentList assessments={[shared(stage)]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const status = within(within(table).getAllByRole('row')[1]).getAllByRole('cell')[2];

    expect([...status.querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent)).toEqual(['In review']);
  });
});

/*
 * Plan 17.1-16 (D-50, UI-D14; 17.1-UI-SPEC §11.3): while an acceptance round is open the Status cell and the card add
 * the Awaiting acceptance stage badge, and once every risk is decided the caption Ready to release and close.
 */
describe('the risk assessment list’s acceptance stage and ready caption (17.1-16)', () => {
  const accepting = (readyToReleaseAndClose: boolean): AssessmentSummary => ({ ...assessment, documentId: 'id-accepting', assessmentNumber: 'ASM-0050', assessmentStatus: 'in-review', stage: 'awaiting-acceptance', readyToReleaseAndClose });

  it('adds the Awaiting acceptance badge under the status in the cell and on the card, with no caption while risks wait', () => {
    const { container } = render(<AssessmentList assessments={[accepting(false)]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const status = within(within(table).getAllByRole('row')[1]).getAllByRole('cell')[2];

    expect([...status.querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent)).toEqual(['In review', 'Awaiting acceptance']);
    expect(status).toHaveTextContent(/^In reviewAwaiting acceptance$/);
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect([...(card.children[0] as HTMLElement).querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent)).toEqual(['In review', 'Awaiting acceptance']);
    expect(screen.queryByText('Ready to release and close')).not.toBeInTheDocument();
  });

  it('adds the caption Ready to release and close under the badge when every risk is decided, in the cell and on the card', () => {
    const { container } = render(<AssessmentList assessments={[accepting(true)]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const status = within(within(table).getAllByRole('row')[1]).getAllByRole('cell')[2];

    expect(status).toHaveTextContent(/^In reviewAwaiting acceptanceReady to release and close$/);
    const caption = within(status).getByText('Ready to release and close');
    expect(caption.closest('[data-slot="badge"]')).toBeNull();
    expect(caption).toHaveClass('text-xs', 'text-muted-foreground');
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect(within(card).getByText('Ready to release and close')).toBeInTheDocument();
  });
});

/*
 * Plan 17.1-16 (UI-D14; 17.1-UI-SPEC §11.3): peer=me, which the analyst Home's Peer approvals for you opens, narrows the
 * list to the assessments whose peer approval is asked of the viewer. It has no control: it shows only as its chip.
 */
describe('the risk assessment list’s peer approval filter (17.1-16)', () => {
  const asked = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const, peer: 'me' as const };

  it('shows the chip Peer approval: Asked of you, keeps peer=me on every navigation, and is removed alone or with the others', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[assessment]} pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }} query={asked} />);

    expect(screen.getByRole('button', { name: 'Remove Peer approval filter' }).parentElement).toHaveTextContent('Peer approval: Asked of you');
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0]);
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?peer=me&sort=generatedDate%3Adesc&page=2&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Peer approval filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('treats an empty list narrowed only by peer=me as filtered', () => {
    render(<AssessmentList assessments={[]} query={asked} />);
    expect(screen.getByText('No risk assessments match these filters')).toBeInTheDocument();
  });
});

/*
 * Phase 17.2 (17.2-14; D-16; 17.2-UI-SPEC §11 and pilot amendments 1 and 4; rulings 15 and 20): the analyst list's
 * Contest points column, its contestPoints=open filter and the assigned=me chip, which the Home row's address carries.
 */
describe('the risk assessment list’s contest points (17.2-14)', () => {
  const contested: AssessmentSummary = { ...assessment, documentId: 'contested-id', assessmentNumber: 'ASM-0050', stage: 'awaiting-acceptance', openContestPointCount: 1 };
  const base = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const };

  it('shows {o} open in the Contest points column, tabular, and a blank cell at zero', () => {
    const { container } = render(<AssessmentList assessments={[contested, assessment]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]')!;
    const [first, second] = within(table).getAllByRole('row').slice(1);
    const firstCells = within(first!).getAllByRole('cell');
    expect(firstCells.at(-1)).toHaveTextContent(/^1 open$/);
    expect(within(firstCells.at(-1)!).getByText('1 open')).toHaveClass('tabular-nums');
    expect(within(second!).getAllByRole('cell').at(-1)).toHaveTextContent(/^$/);
  });

  it('shows the chip Contest points: Open for contestPoints=open, keeps it on every navigation and removes it', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[contested]} pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }} query={{ ...base, contestPoints: 'open' }} />);
    expect(screen.getByRole('button', { name: 'Remove Contest points filter' }).parentElement).toHaveTextContent('Contest points: Open');
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0]!);
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?contestPoints=open&sort=generatedDate%3Adesc&page=2&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Contest points filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows Assigned to: Me beside Contest points: Open for the Home row’s address, its control set to Me, and Clear filters removes both', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[contested]} pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }} query={{ ...base, assigned: 'me', contestPoints: 'open' }} />);
    const chips = screen.getAllByRole('button', { name: /^Remove .+ filter$/ }).map((button) => button.parentElement?.textContent?.trim());
    expect(chips).toEqual(['Assigned to: Me', 'Contest points: Open']);
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveValue('me');
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0]!);
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assigned=me&contestPoints=open&sort=generatedDate%3Adesc&page=2&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  /* 17.2-PLAN-CHECK ruling 36: a table's columns never depend on the page's contents. */
  it('heads nine columns with Contest points last on a page without an open point, its cells blank, filtered or not', () => {
    for (const query of [base, { ...base, contestPoints: 'open' as const }]) {
      const view = render(<AssessmentList assessments={[assessment, { ...assessment, documentId: 'second-id', assessmentNumber: 'ASM-0051' }]} query={query} />);
      const table = view.container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]')!;
      const headers = within(table).getAllByRole('columnheader').map((header) => header.textContent);
      expect(headers).toHaveLength(9);
      expect(headers.at(-1)).toBe('Contest points');
      for (const row of within(table).getAllByRole('row').slice(1)) {
        const cells = within(row).getAllByRole('cell');
        expect(cells).toHaveLength(9);
        expect(cells.at(-1)).toHaveTextContent(/^$/);
      }
      view.unmount();
    }
  });

  it('reads as filtered when narrowed only by assigned=me, and shows no Assigned to chip without it', () => {
    const { unmount } = render(<AssessmentList assessments={[]} query={{ ...base, assigned: 'me' }} />);
    expect(screen.getByText('No risk assessments match these filters')).toBeInTheDocument();
    unmount();
    render(<AssessmentList assessments={[contested]} query={base} />);
    expect(screen.queryByRole('button', { name: 'Remove Assigned to filter' })).toBeNull();
  });
});

/*
 * UI-SPEC §7.2 and UI-D30: the risk assessment list narrows by overall rating through a select, and by the released
 * date range only through removable chips (the throughput figures set it). Clear filters clears every one of them.
 */
describe('the risk assessment list filters', () => {
  const filtered = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const, overallRating: 'High' as const, approvedFrom: '2026-09-01', approvedTo: '2026-09-30' };

  it('offers an Overall rating select with All ratings and the four ratings, and filters by the one chosen', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[assessment]} />);
    const rating = screen.getByRole('combobox', { name: 'Filter by overall rating' });

    expect(rating.closest('label')?.firstChild?.textContent).toBe('Overall rating');
    expect([...rating.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['All ratings', ''], ['Low', 'Low'], ['Moderate', 'Moderate'], ['High', 'High'], ['Critical', 'Critical'],
    ]);
    fireEvent.change(rating, { target: { value: 'High' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?overallRating=High&sort=generatedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('shows the overall rating and the released date range as chips, with no visible date control', () => {
    render(<AssessmentList assessments={[assessment]} query={filtered} />);

    expect(screen.getByRole('combobox', { name: 'Filter by overall rating' })).toHaveValue('High');
    expect(screen.getByRole('button', { name: 'Remove Overall rating filter' }).parentElement).toHaveTextContent('Overall rating: High');
    expect(screen.getByRole('button', { name: 'Remove Released from (UTC) filter' }).parentElement).toHaveTextContent('Released from (UTC): 1 Sept 2026');
    expect(screen.getByRole('button', { name: 'Remove Released to (UTC) filter' }).parentElement).toHaveTextContent('Released to (UTC): 30 Sept 2026');
    expect(screen.queryByLabelText(/^Released (from|to)$/)).not.toBeInTheDocument();
  });

  it('removes each chip alone, keeps the others on every navigation, and clears all of them together', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[assessment]} pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }} query={filtered} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Released from (UTC) filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?overallRating=High&approvedTo=2026-09-30&sort=generatedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove Overall rating filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?approvedFrom=2026-09-01&approvedTo=2026-09-30&sort=generatedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0]);
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?overallRating=High&approvedFrom=2026-09-01&approvedTo=2026-09-30&sort=generatedDate%3Adesc&page=2&pageSize=25',
      { scroll: false },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith(
      '/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('treats a list narrowed only by a rating or a date as filtered when it is empty', () => {
    const { rerender } = render(<AssessmentList assessments={[]} query={{ ...filtered, approvedFrom: undefined, approvedTo: undefined }} />);
    expect(screen.getByText('No risk assessments match these filters')).toBeInTheDocument();

    rerender(<AssessmentList assessments={[]} query={{ ...filtered, overallRating: undefined, approvedFrom: undefined }} />);
    expect(screen.getByText('No risk assessments match these filters')).toBeInTheDocument();
  });
});

/*
 * 13-UI-SPEC §2.1 (D-14; UI-D6, UI-D10): Assigned to me is the viewer’s own requests. Its scope is fixed by the
 * page, never a chip or a control; it opens on All open; it leaves out the Assigned to column and filter; and its
 * empty view says where requests waiting for pick-up are.
 */
describe('the Assigned to me view (13-13)', () => {
  const open = { q: '', queue: 'open' as const, sort: 'submittedDate:desc' as const, page: 1, pageSize: 25 as const };
  const held: AssessmentRequestQueueItem = { ...assessmentRequest, documentId: 'held-id', requestNumber: 'RAR-2026-HELD', assignee: viewer, pickUp: 'not-offered', unreadNotes: 1 };

  beforeEach(() => navigationMocks.replace.mockClear());

  it('heads the page Assigned to me with what the view is for', () => {
    render(<AssignedRequestListHeader />);
    expect(screen.getByRole('heading', { level: 1, name: 'Assigned to me' })).toBeInTheDocument();
    expect(screen.getByText('Requests you’re accountable for, and what each needs next.')).toBeInTheDocument();
  });

  it('shows the ten queue columns without Assigned to, and no Assigned to filter, holder line or Pick up', () => {
    const { container } = render(<AssessmentRequestList query={open} requests={[held]} view="assigned" viewer={viewer} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;

    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Due date', 'Age', 'In stage', 'Submitted',
    ]);
    expect(screen.queryByRole('combobox', { name: 'Assigned to' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pick up/ })).not.toBeInTheDocument();
    const card = container.querySelector<HTMLElement>('[data-slot="data-table-mobile"] article') as HTMLElement;
    expect(within(card).getByRole('link', { name: '1 new note on RAR-2026-HELD' })).toBeInTheDocument();
    expect(card).not.toHaveTextContent('Assigned to');
  });

  it('names All open as its default queue, and keeps the URL free of it and of the assignee', () => {
    // The page's fixed scope reaches the list, which never shows it as a chip or carries it into the URL.
    render(<AssessmentRequestList query={{ ...open, assignee: 'me' }} requests={[held]} view="assigned" viewer={viewer} />);
    expect(screen.getByText('Queue:')).toHaveTextContent('Queue: All open');
    const queue = screen.getByRole('combobox', { name: 'Filter by queue' });
    expect(queue).toHaveValue('open');
    expect(screen.queryByText(/^Assigned to:/)).not.toBeInTheDocument();

    fireEvent.change(queue, { target: { value: 'requires-attention' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=requires-attention&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Notes' }), { target: { value: 'unread' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?notes=unread&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('says no open requests are assigned to the viewer, and where requests waiting for pick-up are, with no action', () => {
    render(<AssessmentRequestList query={open} requests={[]} view="assigned" viewer={viewer} />);
    const empty = document.querySelector<HTMLElement>('[data-state-kind="empty"]') as HTMLElement;

    expect(within(empty).getByRole('heading', { name: 'No open requests assigned to you' })).toBeInTheDocument();
    expect(within(empty).getByText('Requests you pick up, or that another Security Analyst assigns to you, appear here until they’re released. Requests waiting for pick-up are in Requests.')).toBeInTheDocument();
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument();
    expect(within(empty).queryByRole('link')).not.toBeInTheDocument();
  });

  it.each([
    ['a notes filter', { ...open, notes: 'unread' as const }],
    ['another queue', { ...open, queue: 'requires-attention' as const }],
    ['a search', { ...open, q: 'vendor' }],
  ])('says no requests match %s, and Clear filters returns to All open', (_name, query) => {
    render(<AssessmentRequestList query={query} requests={[]} view="assigned" viewer={viewer} />);
    const empty = document.querySelector<HTMLElement>('[data-state-kind="empty"]') as HTMLElement;

    expect(within(empty).getByRole('heading', { name: 'No requests match these filters' })).toBeInTheDocument();
    fireEvent.click(within(empty).getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('loads with the ten-column queue skeleton', () => {
    const { container } = render(<AssessmentRequestListSkeleton view="assigned" />);
    const layout = container.querySelector<HTMLElement>('[data-slot="data-table-loading-desktop"]') as HTMLElement;
    expect(within(layout).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Due date', 'Age', 'In stage', 'Submitted',
    ]);
  });
});

/*
 * 18-PLAN-CHECK ruling 14 (17.2's ruling 22's form): the queues' loading boundaries render their headers and skeleton
 * from the server module, which sends no client code, under the queue's default columns.
 */
describe('the review queues’ server skeleton (18-03)', () => {
  it('heads the Requests skeleton with the eleven default columns, Assigned to after Status and In stage after Age, under the queue’s loading name', async () => {
    const { AssessmentRequestListSkeleton: ServerSkeleton } = await import('./assessment-list-skeleton');
    const { container } = render(<ServerSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading assessment requests for review' })).toBeInTheDocument();
    const layout = container.querySelector<HTMLElement>('[data-slot="data-table-loading-desktop"]') as HTMLElement;
    expect(within(layout).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Assigned to', 'Due date', 'Age', 'In stage', 'Submitted',
    ]);
  });

  it('heads the Assigned to me skeleton with the ten columns, without Assigned to', async () => {
    const { AssessmentRequestListSkeleton: ServerSkeleton } = await import('./assessment-list-skeleton');
    const { container } = render(<ServerSkeleton view="assigned" />);
    expect(screen.getByRole('status', { name: 'Loading assessment requests for review' })).toBeInTheDocument();
    const layout = container.querySelector<HTMLElement>('[data-slot="data-table-loading-desktop"]') as HTMLElement;
    expect(within(layout).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Due date', 'Age', 'In stage', 'Submitted',
    ]);
  });

  it('renders the two queue headers from the server module', async () => {
    const { AssessmentRequestListHeader: RequestsHeader, AssignedRequestListHeader: AssignedHeader } = await import('./assessment-list-skeleton');
    const { unmount } = render(<RequestsHeader />);
    expect(screen.getByText('Submitted requests across the team. Pick up a request to make it yours.')).toBeInTheDocument();
    unmount();
    render(<AssignedHeader />);
    expect(screen.getByRole('heading', { level: 1, name: 'Assigned to me' })).toBeInTheDocument();
  });
});

/*
 * 18-03 (D-10, X-61; 18-UI-SPEC §5.4, pilot amendment 6; ruling 20; the re-check's ruling 11): the review lists gain
 * `Columns` beside the density toggle. On Requests `Assigned to` is offered after Status and checked by default; on Assigned
 * to me it is not offered. On Risk assessments `Contest points` is offered last, checked by default and hideable.
 * `Reset to default` restores each list's default.
 */
describe('the review lists’ column chooser (18-03)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  const queueItem: AssessmentRequestQueueItem = { ...assessmentRequest, assignee: { documentId: 'sam-id', displayName: 'Sam Analyst' }, pickUp: 'not-offered' };
  const headersOf = (container: HTMLElement) => within(container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement)
    .getAllByRole('columnheader').map((header) => header.textContent);
  const chooserLabels = () => Array.from(document.querySelectorAll<HTMLLabelElement>('[data-slot="column-chooser"] label')).map((label) => label.textContent);

  it('offers Assigned to on Requests after Status, checked by default, and Reset to default restores it', async () => {
    const user = userEvent.setup();
    const { container } = render(<AssessmentRequestList requests={[queueItem]} viewer={viewer} />);
    const columnsButton = await screen.findByRole('button', { name: 'Columns' });
    expect(columnsButton.parentElement).toBe(screen.getByRole('button', { name: 'Use compact density' }).parentElement);

    await user.click(columnsButton);
    const assignedTo = await screen.findByRole('checkbox', { name: 'Assigned to' });
    expect(assignedTo).toBeChecked();
    expect(chooserLabels()).toEqual(['Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Assigned to', 'Due date', 'Age', 'In stage', 'Submitted']);

    await user.click(assignedTo);
    expect(headersOf(container)).not.toContain('Assigned to');
    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(screen.getByRole('checkbox', { name: 'Assigned to' })).toBeChecked();
    expect(headersOf(container)).toContain('Assigned to');
  });

  it('offers no Assigned to on Assigned to me, and keeps its choice apart from Requests’', async () => {
    window.localStorage.setItem('csrm:data-table-columns:review-requests', JSON.stringify({ visible: ['requestNumber', 'title'], order: ['requestNumber', 'title'] }));
    const user = userEvent.setup();
    const { container } = render(<AssessmentRequestList query={{ q: '', queue: 'open', sort: 'submittedDate:desc', page: 1, pageSize: 25 }} requests={[queueItem]} view="assigned" viewer={viewer} />);
    await user.click(await screen.findByRole('button', { name: 'Columns' }));
    await screen.findByRole('checkbox', { name: 'Request' });
    expect(screen.queryByRole('checkbox', { name: 'Assigned to' })).not.toBeInTheDocument();
    expect(headersOf(container)).toEqual(['Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status', 'Due date', 'Age', 'In stage', 'Submitted']);
  });

  /*
   * 21-07 (D-27; 21-UI-SPEC §7): In stage is offered after Age and shown by default, also for a column choice stored
   * before it existed (its order names no In stage); a choice that hid it after it existed keeps it hidden.
   */
  it('shows In stage for a choice stored before it existed, and keeps it hidden where the viewer hid it (21-07)', async () => {
    const before = ['requestNumber', 'title', 'requestorName', 'assessmentType', 'businessCriticality', 'requestStatus', 'assignee', 'dueDate', 'daysSinceSubmission', 'submittedDate'];
    window.localStorage.setItem('csrm:data-table-columns:review-requests', JSON.stringify({ visible: before.filter((id) => id !== 'assessmentType'), order: before }));
    const { container, unmount } = render(<AssessmentRequestList requests={[queueItem]} viewer={viewer} />);
    await waitFor(() => expect(headersOf(container)).not.toContain('Assessment type'));
    expect(headersOf(container)).toContain('In stage');
    unmount();

    window.localStorage.setItem('csrm:data-table-columns:review-requests', JSON.stringify({ visible: before, order: [...before, 'inStage'] }));
    const hidden = render(<AssessmentRequestList requests={[queueItem]} viewer={viewer} />);
    await waitFor(() => expect(headersOf(hidden.container)).toContain('Assessment type'));
    expect(headersOf(hidden.container)).not.toContain('In stage');
  });

  it('offers Contest points last on Risk assessments, checked by default and hideable, and Reset to default restores it', async () => {
    const user = userEvent.setup();
    const { container } = render(<AssessmentList assessments={[assessment]} />);
    const columnsButton = await screen.findByRole('button', { name: 'Columns' });
    expect(columnsButton.parentElement).toBe(screen.getByRole('button', { name: 'Use compact density' }).parentElement);

    await user.click(columnsButton);
    const contestPoints = await screen.findByRole('checkbox', { name: 'Contest points' });
    expect(contestPoints).toBeChecked();
    expect(chooserLabels().at(-1)).toBe('Contest points');

    await user.click(contestPoints);
    expect(headersOf(container)).not.toContain('Contest points');
    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(headersOf(container).at(-1)).toBe('Contest points');
  });
});

/*
 * 20-21 Task 2 (D-22, D-24; 20-UI-SPEC §10; F-W23): the review queue filters by the request's type, division, business
 * unit, Information system and Information asset, each with its chip by label.
 */
describe('the review queue’s type and inventory filters (20-21)', () => {
  const defaults = { q: '', queue: 'requires-attention' as const, sort: 'submittedDate:desc' as const, page: 1, pageSize: 25 as const };
  const optionPairs = (select: HTMLElement) => [...select.querySelectorAll('option')].map((option) => [option.textContent, option.value]);

  it('offers Assessment type with Not set and writes it', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
    const type = screen.getByRole('combobox', { name: 'Assessment type' });
    expect(optionPairs(type)).toEqual([['All', ''], ['Project', 'Project'], ['BAU', 'BAU'], ['Other', 'Other'], ['Not set', 'none']]);
    fireEvent.change(type, { target: { value: 'Project' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assessmentType=Project&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('filters by an exact Division through its suggestion field', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'Finance{Enter}');
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?division=Finance&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    expect(screen.getByRole('textbox', { name: 'Business unit' })).toBeInTheDocument();
  });

  /* Phase 20 review WA-08 (G-4; WCAG 2.4.3): the URL arriving from Division's commit keeps the focus and the typing in Business unit. */
  it('keeps the focus and the typed text in Business unit when Division’s filter arrives (WA-08)', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    const view = render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'Finance');
    await user.tab();
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?division=Finance&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    await user.keyboard('Pay');
    view.rerender(<AssessmentRequestList query={{ ...defaults, division: 'Finance' }} requests={[assessmentRequest]} viewer={viewer} />);
    const businessUnit = screen.getByRole('textbox', { name: 'Business unit' });
    expect(businessUnit).toHaveFocus();
    expect(businessUnit).toHaveValue('Pay');
    expect(screen.getByRole('textbox', { name: 'Division' })).toHaveValue('Finance');
    // A filter the URL clears (Clear filters, a chip) still empties the field.
    view.rerender(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
    expect(screen.getByRole('textbox', { name: 'Division' })).toHaveValue('');
  });

  /* Phase 20 review WA-12: choosing a value in use applies the filter at once. */
  it('applies the Division chosen from the values in use (WA-12)', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
    await user.type(screen.getByRole('textbox', { name: 'Division' }), 'F');
    await user.click(await screen.findByRole('option', { name: 'Finance' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?division=Finance&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  /* 22-30 (D-19; 22-UI-SPEC §7.4; rulings 26 and 33): the queue's Division offers the Admin's lists, then values not on them. */
  it('offers the Admin’s lists in Division, retired ones after, and the recorded values not on the list (22-30)', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    loadRequestListsAction.mockResolvedValue([
      { id: 'div-fin', label: 'Finance', isActive: true, businessUnits: [] },
      { id: 'div-old', label: 'Facilities', isActive: false, businessUnits: [] },
    ]);
    try {
      render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} viewer={viewer} />);
      const division = screen.getByRole('textbox', { name: 'Division' });
      await user.click(division);
      const list = await screen.findByRole('listbox', { name: 'Division' });
      expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Finance', 'Facilities (retired)']);
      suggestRequestFieldValuesAction.mockResolvedValueOnce(['Field Ops']);
      await user.type(division, 'f');
      const offList = await screen.findByRole('group', { name: 'Not on the list' });
      await user.click(within(offList).getByRole('option', { name: 'Field Ops' }));
      expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?division=Field+Ops&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    } finally {
      loadRequestListsAction.mockReset();
      loadRequestListsAction.mockResolvedValue(null);
    }
  });

  it('picks an Information system and an Information asset from their record pickers', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    const searchInventory = vi.fn(async ({ kind }: { kind: 'systems' | 'assets'; search: string }) => ({
      ok: true as const,
      data: kind === 'systems' ? [{ documentId: 'system-portal', label: 'Customer portal' }] : [{ documentId: 'asset-identity', label: 'Identity records' }],
    }));
    render(<AssessmentRequestList query={defaults} requests={[assessmentRequest]} searchInventory={searchInventory} viewer={viewer} />);
    await user.type(screen.getByRole('combobox', { name: 'Information system' }), 'Cust');
    await user.click(await screen.findByRole('option', { name: 'Customer portal' }));
    expect(searchInventory).toHaveBeenCalledWith({ kind: 'systems', search: 'Cust' });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?informationSystem=system-portal&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    await user.type(screen.getByRole('combobox', { name: 'Information asset' }), 'Iden');
    await user.click(await screen.findByRole('option', { name: 'Identity records' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?informationAsset=asset-identity&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows each filter as a chip by its label, keeps them on every navigation, and Clear filters removes them', () => {
    navigationMocks.replace.mockClear();
    const query = { ...defaults, assessmentType: 'Project' as const, division: 'Finance', businessUnit: 'Payroll', informationSystem: 'system-portal', informationAsset: 'asset-identity' };
    render(<AssessmentRequestList pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }} query={query} requests={[assessmentRequest]} selectedLabels={{ informationSystem: 'Customer portal', informationAsset: 'Identity records' }} viewer={viewer} />);
    const chips = screen.getAllByRole('button', { name: /^Remove .+ filter$/ }).map((button) => button.parentElement?.textContent?.trim());
    expect(chips).toEqual(['Assessment type: Project', 'Division: Finance', 'Business unit: Payroll', 'Information system: Customer portal', 'Information asset: Identity records']);
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0]!);
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assessmentType=Project&division=Finance&businessUnit=Payroll&informationSystem=system-portal&informationAsset=asset-identity&sort=submittedDate%3Adesc&page=2&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
  });
});

/*
 * 20-21 Task 2 (D-22; 20-UI-SPEC §10 and pilot amendment 14; ruling 13): the analyst's Risk assessments list filters by
 * type, division and business unit, shows the Assessment type column with Division and Business unit in Columns, and its
 * three chip-only filters gain native selects after Overall rating.
 */
describe('the analyst list’s type filters, column and filter controls (20-21)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());
  const base = { q: '', sort: 'generatedDate:desc' as const, page: 1, pageSize: 25 as const };
  const optionPairs = (select: HTMLElement) => [...select.querySelectorAll('option')].map((option) => [option.textContent, option.value]);

  it('offers Assessment type, Division and Business unit, each writing its parameter and showing its chip', async () => {
    navigationMocks.replace.mockClear();
    const user = userEvent.setup();
    const view = render(<AssessmentList assessments={[assessment]} query={base} />);
    const type = screen.getByRole('combobox', { name: 'Assessment type' });
    expect(optionPairs(type)).toEqual([['All', ''], ['Project', 'Project'], ['BAU', 'BAU'], ['Other', 'Other'], ['Not set', 'none']]);
    fireEvent.change(type, { target: { value: 'BAU' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assessmentType=BAU&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    await user.type(screen.getByRole('textbox', { name: 'Business unit' }), 'Payroll{Enter}');
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?businessUnit=Payroll&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    expect(screen.getByRole('textbox', { name: 'Division' })).toBeInTheDocument();
    view.unmount();

    render(<AssessmentList assessments={[assessment]} query={{ ...base, assessmentType: 'none', division: 'Finance', businessUnit: 'Payroll' }} />);
    expect(screen.getByText('Assessment type: Not set')).toBeInTheDocument();
    expect(screen.getByText('Division: Finance')).toBeInTheDocument();
    expect(screen.getByText('Business unit: Payroll')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows the request’s type, Not set without one, and offers Division and Business unit unchecked in Columns before Contest points', async () => {
    const user = userEvent.setup();
    const { container } = render(<AssessmentList assessments={[{ ...assessment, assessmentType: 'Project', division: 'Finance', businessUnit: 'Payroll' }, { ...assessment, documentId: 'untyped-id', assessmentNumber: 'ASM-0043' }]} />);
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]')!;
    const [typed, untyped] = within(table).getAllByRole('row').slice(1);
    expect(within(typed!).getAllByRole('cell').at(-2)).toHaveTextContent(/^Project$/);
    expect(within(untyped!).getAllByRole('cell').at(-2)).toHaveTextContent(/^Not set$/);

    await user.click(await screen.findByRole('button', { name: 'Columns' }));
    expect(await screen.findByRole('checkbox', { name: 'Division' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Business unit' })).not.toBeChecked();
    const labels = Array.from(document.querySelectorAll<HTMLLabelElement>('[data-slot="column-chooser"] label')).map((label) => label.textContent);
    expect(labels.slice(-4)).toEqual(['Assessment type', 'Division', 'Business unit', 'Contest points']);
    await user.click(screen.getByRole('checkbox', { name: 'Division' }));
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toContain('Division');
  });

  it('adds Assigned to, Contest points and Peer approval selects after Overall rating, each writing its parameter', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[assessment]} query={base} />);
    const selects = screen.getAllByRole('combobox').map((select) => select.getAttribute('aria-label') ?? select.closest('label')?.firstChild?.textContent);
    const rating = selects.indexOf('Filter by overall rating');
    expect(selects.slice(rating + 1, rating + 4)).toEqual(['Assigned to', 'Contest points', 'Peer approval']);

    const assigned = screen.getByRole('combobox', { name: 'Assigned to' });
    expect(optionPairs(assigned)).toEqual([['Anyone', ''], ['Me', 'me']]);
    fireEvent.change(assigned, { target: { value: 'me' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assigned=me&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });

    const contest = screen.getByRole('combobox', { name: 'Contest points' });
    expect(optionPairs(contest)).toEqual([['All', ''], ['Open', 'open']]);
    fireEvent.change(contest, { target: { value: 'open' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?contestPoints=open&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });

    const peer = screen.getByRole('combobox', { name: 'Peer approval' });
    expect(optionPairs(peer)).toEqual([['All', ''], ['Asked of you', 'me']]);
    fireEvent.change(peer, { target: { value: 'me' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?peer=me&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows each control’s value with its chip, and Anyone or All clears it, resetting the page', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentList assessments={[assessment]} query={{ ...base, page: 3, assigned: 'me', contestPoints: 'open', peer: 'me' }} />);
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveValue('me');
    expect(screen.getByRole('combobox', { name: 'Contest points' })).toHaveValue('open');
    expect(screen.getByRole('combobox', { name: 'Peer approval' })).toHaveValue('me');
    expect(screen.getByText('Peer approval: Asked of you')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Contest points' }), { target: { value: '' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?assigned=me&peer=me&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.change(screen.getByRole('combobox', { name: 'Assigned to' }), { target: { value: '' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?contestPoints=open&peer=me&sort=generatedDate%3Adesc&pageSize=25', { scroll: false });
  });
});

/*
 * 21-07 (D-12, D-27; 21-UI-SPEC §7 and §11 Z1; pilot amendment 10): the queue shows how long each open request has been in
 * its current recorded stage, filters by the stage and the working days in it, and reads a refused filter value as the
 * filtered error with Clear filters.
 */
describe('the queue’s In stage column, Stage and Time in stage filters and filtered error (21-07)', () => {
  const staged: AssessmentRequestQueueItem = {
    ...assessmentRequest,
    documentId: 'staged-id',
    requestNumber: 'RAR-2026-STAGED',
    inStage: { stage: 'rework', enteredAt: '2026-11-02T09:00:00.000Z', workingDays: 12, calendarDays: 16 },
  };
  const defaults = { q: '', queue: 'requires-attention' as const, sort: 'submittedDate:desc' as const, page: 1, pageSize: 25 as const };
  const desktopCell = (container: HTMLElement, rowIndex: number, header: string) => {
    const table = container.querySelector<HTMLElement>('[data-slot="data-table-desktop"]') as HTMLElement;
    const headers = within(table).getAllByRole('columnheader').map((cell) => cell.textContent);
    const row = within(table).getAllByRole('row')[rowIndex + 1];
    return within(row).getAllByRole('cell')[headers.indexOf(header)];
  };

  it('shows 12 working days above Rework in the In stage column after Age, and Not recorded without a stage history', () => {
    const { container } = render(<AssessmentRequestList requests={[staged, { ...staged, documentId: 'bare-id', requestNumber: 'RAR-2026-BARE', inStage: null }]} />);
    const cell = desktopCell(container, 0, 'In stage');
    expect(cell).toHaveTextContent(/^12 working daysRework$/);
    expect(within(cell).getByText('12 working days')).toBeInTheDocument();
    expect(within(cell).getByText('Rework')).toBeInTheDocument();
    expect(cell.className).toContain('text-right');
    expect(cell.className).toContain('tabular-nums');
    const bare = desktopCell(container, 1, 'In stage');
    expect(bare).toHaveTextContent(/^Not recorded$/);
    expect(within(bare).getByText('Not recorded')).toHaveClass('text-foreground-secondary');
    const { container: one } = render(<AssessmentRequestList requests={[{ ...staged, inStage: { ...staged.inStage!, stage: 'intake', workingDays: 1 } }]} />);
    expect(desktopCell(one, 0, 'In stage')).toHaveTextContent(/^1 working dayIntake$/);
  });

  it('sorts by In stage longest first when chosen', () => {
    navigationMocks.replace.mockClear();
    render(<AssessmentRequestList query={defaults} requests={[staged]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by In stage' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?sort=inStage%3Adesc&pageSize=25', { scroll: false });
  });

  it('offers Stage and Time in stage, each a removable chip, and Clear filters resets both', () => {
    navigationMocks.replace.mockClear();
    const { rerender } = render(<AssessmentRequestList query={defaults} requests={[staged]} viewer={viewer} />);
    const stage = screen.getByRole('combobox', { name: 'Stage' });
    expect([...stage.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['All stages', ''], ['Intake', 'intake'], ['Questionnaire', 'questionnaire'], ['Drafting', 'drafting'], ['Response round', 'response'], ['Rework', 'rework'], ['Acceptance round', 'acceptance'],
    ]);
    fireEvent.change(stage, { target: { value: 'rework' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?stage=rework&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    const band = screen.getByRole('combobox', { name: 'Time in stage' });
    expect([...band.querySelectorAll('option')].map((option) => [option.textContent, option.value])).toEqual([
      ['Any time', ''], ['0 to 2 days', '0-2'], ['3 to 5 days', '3-5'], ['6 to 10 days', '6-10'], ['Over 10 working days', 'over-10'], ['Not recorded', 'not-recorded'],
    ]);
    fireEvent.change(band, { target: { value: 'over-10' } });
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?ageBand=over-10&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    rerender(<AssessmentRequestList query={{ ...defaults, queue: 'open', stage: 'rework', ageBand: 'over-10' }} requests={[staged]} viewer={viewer} />);
    expect(screen.getByRole('combobox', { name: 'Stage' })).toHaveValue('rework');
    expect(screen.getByRole('combobox', { name: 'Time in stage' })).toHaveValue('over-10');
    expect(screen.getByText('Stage: Rework')).toBeInTheDocument();
    expect(screen.getByText('Time in stage: Over 10 working days')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Stage filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&ageBand=over-10&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Time in stage filter' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&stage=rework&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigationMocks.replace).toHaveBeenLastCalledWith('/app/review/assessments?queue=open&sort=submittedDate%3Adesc&pageSize=25', { scroll: false });

    // Narrowed only by a stage or a band, an empty list reads as filtered.
    rerender(<AssessmentRequestList query={{ ...defaults, ageBand: 'not-recorded' }} requests={[]} viewer={viewer} />);
    expect(screen.getByText('No assessment requests match these filters')).toBeInTheDocument();
  });

  it('adds Rework · 12 working days in stage to the phone card, and nothing without a stage history', () => {
    const { container } = render(<AssessmentRequestList requests={[staged, { ...staged, documentId: 'bare-id', requestNumber: 'RAR-2026-BARE', inStage: null }]} />);
    const cards = [...container.querySelectorAll<HTMLElement>('[data-slot="data-table-mobile"] article')];
    expect(cards[0]).toHaveTextContent('Rework · 12 working days in stage');
    expect(cards[1]).not.toHaveTextContent('in stage');
  });

  it('reads a refused filter value as the filtered error with Clear filters, and any other failure as the locked error', () => {
    render(<AssessmentRequestList query={{ ...defaults, queue: 'open', stage: 'rework' }} refusal={{ status: 400, reason: 'LIST_FILTER_INVALID' }} requests={[]} state="error" />);
    expect(screen.getByText('One of these filters isn’t recognised.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/review/assessments?sort=submittedDate%3Adesc&pageSize=25');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('keeps We couldn’t load with Try again for a failure that is not a refused filter', () => {
    render(<AssessmentRequestList query={defaults} refusal={{ status: 503 }} requests={[]} state="error" />);
    expect(screen.getByText('We couldn’t load assessment requests')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('One of these filters isn’t recognised.')).not.toBeInTheDocument();
  });
});
