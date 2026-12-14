import '@testing-library/jest-dom/vitest';

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Phase 22 (22-19; D-07, D-12, D-24; X-78, X-79; 22-UI-SPEC §2, §9, §10 and pilot amendment 10): the access review
 * screens. The change log never hides a row (P22-E1 item 2): a departed person's change reads `{name} (deleted user)`
 * and an unreadable change is shown in its place.
 */

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  current: vi.fn(),
  granted: vi.fn(),
  listConfigurationChanges: vi.fn(),
  listRoleHolders: vi.fn(),
  readChangeHistoryAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/admin/change-log',
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(''),
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/access-review/access-review-service', () => ({
  listConfigurationChanges: mocks.listConfigurationChanges,
  listRoleHolders: mocks.listRoleHolders,
}));
vi.mock('@/features/exports/export-actions', () => ({
  exportChangeLogAction: vi.fn(),
  exportRoleHoldersAction: vi.fn(),
}));
vi.mock('@/features/assessments/assessment-actions', () => ({ searchActiveUsersAction: vi.fn() }));
vi.mock('@/features/access-review/access-review-actions', () => ({ readChangeHistoryAction: mocks.readChangeHistoryAction }));
/* The export button as its chips reach it (22 review R LW-02): the dialog itself is the exports feature's, tested there. */
vi.mock('@/features/exports/list-export-button', () => ({
  ListExportButton: ({ heading, chips }: { heading: string; chips: readonly { id: string; label: string; value: string }[] }) => (
    <div>
      <button type="button">{`Export ${heading}`}</button>
      <ul aria-label={`Export ${heading} chips`}>{chips.map((chip) => <li key={chip.id}>{`${chip.label}: ${chip.value}`}</li>)}</ul>
    </div>
  ),
}));

import { configurationChangeItemSchema, configurationChangeListResponseSchema } from './access-review-schema';
import { changedByLabel, changeCellLines, readRoleHoldersQuery, roleHoldersSearch, subjectHref, unreadablePageNote } from './access-review-domain';
import { ChangeLog } from './change-log';
import ChangeLogPage from '../../../app/(app)/app/admin/change-log/page';
import type { ConfigurationChange, ConfigurationChangeItem } from './access-review-schema';
import { roleHoldersExportQuerySchema, roleHoldersResponseSchema } from './access-review-schema';
import { RoleHolders } from './role-holders';
import RoleHoldersPage from '../../../app/(app)/app/admin/role-holders/page';
import { ChangeHistorySheet } from './change-history-sheet';
import { AdministrationHomeSection } from './administration-home-section';

const appetiteChange = {
  id: 'change-appetite',
  createdAt: '2026-12-01T03:15:00.000Z',
  area: 'configuration',
  subjectType: 'setting',
  subjectRef: 'risk-appetite',
  subjectLabel: 'Risk appetite',
  subjectExists: true,
  action: 'updated',
  fields: [{ field: 'bands.High.reviewIntervalMonths', before: 6, after: 3 }],
  reason: 'The board asked for quarterly reviews of High risks.',
  changedBy: { kind: 'person', documentId: 'user-avery', displayName: 'Avery Quinn' },
  batchId: null,
} as const satisfies ConfigurationChangeItem;

const departedChange = {
  ...appetiteChange,
  id: 'change-departed',
  area: 'shared-views',
  subjectType: 'shared-view',
  subjectRef: 'view-1',
  subjectLabel: 'High risks by owner',
  subjectExists: false,
  action: 'unshared',
  fields: [{ field: 'shared', before: true, after: false }],
  reason: null,
  changedBy: { kind: 'person', documentId: null, displayName: 'Dana Ortiz' },
} as const satisfies ConfigurationChangeItem;

const unreadable = { id: 'change-broken', createdAt: '2026-11-30T01:00:00.000Z', unreadable: true, problems: ['area'] } as const satisfies ConfigurationChangeItem;

const pagination = (total: number) => ({ page: 1, pageSize: 25 as const, pageCount: total === 0 ? 0 : 1, total });
const query = { page: 1, pageSize: 25 } as const;

describe('the change log response (D-12; P22-E1 item 2)', () => {
  it('accepts a served change, a departed person’s change and an unreadable change, and refuses an unknown origin', () => {
    expect(configurationChangeItemSchema.parse(appetiteChange)).toEqual(appetiteChange);
    expect(configurationChangeItemSchema.parse(departedChange)).toEqual(departedChange);
    expect(configurationChangeItemSchema.parse(unreadable)).toEqual(unreadable);
    expect(() => configurationChangeItemSchema.parse({ ...appetiteChange, changedBy: { kind: 'robot', name: 'R2' } })).toThrow();
  });

  it('refuses an unreadable change with any other key or without a problem', () => {
    expect(() => configurationChangeItemSchema.parse({ ...unreadable, area: 'configuration' })).toThrow();
    expect(() => configurationChangeItemSchema.parse({ ...unreadable, problems: [] })).toThrow();
  });

  it('requires the page’s unreadable count', () => {
    const page = { data: [appetiteChange, unreadable], meta: { pagination: pagination(2), unreadable: 1 } };
    expect(configurationChangeListResponseSchema.parse(page)).toEqual(page);
    expect(() => configurationChangeListResponseSchema.parse({ data: [], meta: { pagination: pagination(0) } })).toThrow();
  });
});

describe('the change log’s words (X-78; pilot amendment 10)', () => {
  it('names a person, a departed person and the two origins', () => {
    expect(changedByLabel(appetiteChange.changedBy)).toBe('Avery Quinn');
    expect(changedByLabel({ kind: 'person', documentId: null, displayName: 'Dana Ortiz' })).toBe('Dana Ortiz (deleted user)');
    expect(changedByLabel({ kind: 'identity-platform', operator: { id: 1, name: 'Sam Lee', email: null } })).toBe('Identity platform · Sam Lee');
    expect(changedByLabel({ kind: 'system', source: 'seed' })).toBe('CSRM · Seed data');
    expect(changedByLabel({ kind: 'system', source: 'unattributed' })).toBe('CSRM · Unattributed');
  });

  it('writes one line per field up to three, then and {k} more, and Not set for no value', () => {
    expect(changeCellLines([{ field: 'name', before: 'Old', after: 'New' }], 'after')).toEqual(['name: New']);
    const five = ['a', 'b', 'c', 'd', 'e'].map((field) => ({ field, before: null, after: `${field}1` }));
    expect(changeCellLines(five.slice(0, 3), 'after')).toEqual(['a: a1', 'b: b1', 'c: c1']);
    expect(changeCellLines(five, 'after')).toEqual(['a: a1', 'b: b1', 'c: c1', 'and 2 more']);
    expect(changeCellLines(five, 'before')).toEqual(['a: Not set', 'b: Not set', 'c: Not set', 'and 2 more']);
  });

  it('counts the page’s unreadable changes, and says nothing at none', () => {
    expect(unreadablePageNote(1)).toBe('1 change on this page couldn’t be read and is shown without details.');
    expect(unreadablePageNote(2)).toBe('2 changes on this page couldn’t be read and are shown without details.');
    expect(unreadablePageNote(0)).toBeNull();
  });
});

/*
 * 22 verification gap 6 (P22-E8 deviation 10; SC3; 22-UI-SPEC §6, §14): a setting's change reads in the confirmation's own
 * words, field by field, for every setting; any other subject's field reads as recorded.
 */
describe('a setting change in the confirmation’s words (X-74, X-78)', () => {
  const settingChange = (subjectRef: string, fields: ConfigurationChange['fields']) => ({ ...appetiteChange, subjectRef, fields });
  const cells = (change: ConfigurationChange) => {
    render(<ChangeLog changes={[change]} pagination={pagination(1)} query={query} unreadable={0} />);
    const row = within(screen.getByRole('table', { name: 'Change log' })).getAllByRole('row')[1]!;
    const values = within(row).getAllByRole('cell').map((cell) => cell.textContent);
    return { before: values[5], after: values[6] };
  };

  it('reads High’s review interval as High: review within: 6 months, then 3 months', () => {
    expect(cells(appetiteChange)).toEqual({ before: 'High: review within: 6 months', after: 'High: review within: 3 months' });
  });

  it('reads the appetite’s authority and treatment, the scale, peer review, the AI policy and retention as the confirmation does', () => {
    const cases: [ConfigurationChange, { before: string; after: string }][] = [
      [settingChange('risk-appetite', [{ field: 'bands.Moderate.authority', before: 'risk-owner', after: 'risk-owner-with-executive-approval' }, { field: 'bands.Moderate.treatmentExpected', before: false, after: true }]),
        { before: 'Moderate: who decides: Risk ownerModerate: treatment expected: No', after: 'Moderate: who decides: Risk owner, approved by the executive approverModerate: treatment expected: Yes' }],
      [settingChange('risk-scale', [{ field: 'bands.moderateMax', before: 9, after: 8 }, { field: 'likelihoodDescriptions.Likely', before: 'Will probably occur.', after: 'Will probably occur in most years.' }, { field: 'consequenceDescriptions.Minor.financial', before: 'Minor loss.', after: null }]),
        { before: 'Moderate: highest score: 9Likelihood: Likely (4): Will probably occur.Financial: Minor (2): Minor loss.', after: 'Moderate: highest score: 8Likelihood: Likely (4): Will probably occur in most years.Financial: Minor (2): Not set' }],
      [settingChange('review-policy', [{ field: 'peerApproval', before: 'critical', after: 'high' }]),
        { before: 'Peer approval is needed for: Any Critical residual risk', after: 'Peer approval is needed for: Any High or Critical residual risk' }],
      [settingChange('ai-data-policy', [{ field: 'ceiling', before: null, after: 'Internal' }, { field: 'unclassifiedDefault', before: 'Internal', after: 'Restricted' }]),
        { before: 'Approved ceiling: Not setUnclassified requests are treated as: Internal', after: 'Approved ceiling: InternalUnclassified requests are treated as: Restricted' }],
      [settingChange('record-retention', [{ field: 'years', before: 7, after: 1 }]),
        { before: 'Years to keep records: 7 years', after: 'Years to keep records: 1 year' }],
    ];
    for (const [change, expected] of cases) {
      expect(cells(change), change.subjectRef).toEqual(expected);
      cleanup();
    }
  });

  it('keeps a field it doesn’t know, and any other subject’s fields, as recorded', () => {
    expect(cells(settingChange('risk-appetite', [{ field: 'bands.High.escalation', before: 'a', after: 'b' }]))).toEqual({ before: 'bands.High.escalation: a', after: 'bands.High.escalation: b' });
    cleanup();
    expect(cells({ ...departedChange, subjectExists: true })).toEqual({ before: 'shared: Yes', after: 'shared: No' });
  });
});

describe('ChangeLog (22-UI-SPEC §10; X-78)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows who changed the appetite, when, the subject link, before, after and the reason', async () => {
    render(<ChangeLog changes={[appetiteChange]} pagination={pagination(1)} query={query} unreadable={0} />);
    const table = screen.getByRole('table', { name: 'Change log' });

    expect(within(table).getByText('Avery Quinn')).toBeInTheDocument();
    expect(within(table).getByText('Configuration')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Risk appetite' })).toHaveAttribute('href', '/app/admin/configuration/risk-appetite');
    // 22 verification gap 6 (SC3; 22-UI-SPEC §14): the confirmation's words, never the stored field path.
    expect(within(table).getByText('High: review within: 6 months')).toBeInTheDocument();
    expect(within(table).getByText('High: review within: 3 months')).toBeInTheDocument();
    expect(within(table).queryByText(/reviewIntervalMonths/)).not.toBeInTheDocument();
    expect(within(table).getByText('The board asked for quarterly reviews of High risks.')).toBeInTheDocument();
    expect(within(table).getByText('Updated')).toBeInTheDocument();
    expect(within(table).getByRole('time')).toHaveAttribute('dateTime', appetiteChange.createdAt);

    await userEvent.click(within(table).getByRole('button', { name: /^Details/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('heading', { name: /^Change on / })).toBeInTheDocument();
    const fields = within(sheet).getByRole('table');
    expect(within(fields).getByRole('columnheader', { name: 'Field' })).toBeInTheDocument();
    const field = within(fields).getByRole('row', { name: /^High: review within/ });
    expect(within(field).getByRole('rowheader')).toHaveTextContent('High: review within');
    expect(within(field).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['6 months', '3 months']);
  });

  it('reads a departed person’s change by the name recorded with it, as text, and a gone subject as its label', () => {
    render(<ChangeLog changes={[departedChange]} pagination={pagination(1)} query={query} unreadable={0} />);
    const table = screen.getByRole('table', { name: 'Change log' });

    expect(within(table).getByText('Dana Ortiz (deleted user)')).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: /Dana Ortiz/ })).not.toBeInTheDocument();
    expect(within(table).getByText('High risks by owner')).toBeInTheDocument();
    expect(within(table).queryByRole('link', { name: 'High risks by owner' })).not.toBeInTheDocument();
  });

  it('shows an unreadable change in its place, with the page note and the sheet’s one line', async () => {
    render(<ChangeLog changes={[appetiteChange, unreadable]} pagination={pagination(2)} query={query} unreadable={1} />);
    const table = screen.getByRole('table', { name: 'Change log' });

    expect(screen.getByText('1 change on this page couldn’t be read and is shown without details.')).toBeInTheDocument();
    expect(within(table).getByText('Couldn’t be read')).toBeInTheDocument();
    expect(within(table).getAllByText('Not recorded')).toHaveLength(6);
    expect(within(table).getAllByRole('link')).toHaveLength(1);

    const details = within(table).getAllByRole('button', { name: /^Details/ });
    await userEvent.click(details[1]!);
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('This change couldn’t be read, so its details aren’t shown.')).toBeInTheDocument();
    expect(within(sheet).queryByRole('table')).not.toBeInTheDocument();
  });

  it('counts two unreadable changes in the page note', () => {
    render(<ChangeLog changes={[unreadable, { ...unreadable, id: 'change-broken-2' }]} pagination={pagination(2)} query={query} unreadable={2} />);
    expect(screen.getByText('2 changes on this page couldn’t be read and are shown without details.')).toBeInTheDocument();
  });

  it('shows no page note when every change was read', () => {
    render(<ChangeLog changes={[appetiteChange]} pagination={pagination(1)} query={query} unreadable={0} />);
    expect(screen.queryByText(/couldn’t be read and/)).not.toBeInTheDocument();
  });

  it('says when nothing is recorded yet, when the filters match nothing, and when the read failed', async () => {
    const { unmount } = render(<ChangeLog changes={[]} pagination={pagination(0)} query={query} unreadable={0} />);
    expect(screen.getByRole('heading', { name: 'No changes recorded yet' })).toBeInTheDocument();
    expect(screen.getByText('Changes appear here from the first change after this release. Earlier changes weren’t recorded.')).toBeInTheDocument();
    unmount();

    const filtered = render(<ChangeLog changes={[]} pagination={pagination(0)} query={{ ...query, area: 'controls' }} unreadable={0} />);
    expect(screen.getByRole('heading', { name: 'No changes match these filters' })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/change-log?page=1&pageSize=25', { scroll: false });
    filtered.unmount();

    render(<ChangeLog changes={[]} pagination={pagination(0)} query={query} state="error" unreadable={0} />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load the change log' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('the change log route (SC4; 22-UI-SPEC §2)', () => {
  const props = (search: Record<string, string> = {}) => ({ searchParams: Promise.resolve(search) });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.current.mockResolvedValue({ displayName: 'Avery Quinn' });
    mocks.granted.mockResolvedValue(new Set(['access-review:read']));
    mocks.listConfigurationChanges.mockResolvedValue({ data: { data: [appetiteChange], meta: { pagination: pagination(1), unreadable: 0 } }, error: null });
  });

  it('refuses anyone without access-review:read before any read', async () => {
    mocks.granted.mockResolvedValue(new Set(['reference-data:read', 'assessment:review']));
    render(await ChangeLogPage(props()));

    expect(screen.getByRole('heading', { name: 'You don’t have permission to view the access review' })).toBeInTheDocument();
    expect(screen.getByText('Role holders and the change log are for the Admin.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    expect(mocks.listConfigurationChanges).not.toHaveBeenCalled();
  });

  it('renders the same state when the read is refused', async () => {
    mocks.listConfigurationChanges.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });
    render(await ChangeLogPage(props()));
    expect(screen.getByRole('heading', { name: 'You don’t have permission to view the access review' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('reads the address’s filters and shows the Admin the log under its header', async () => {
    render(await ChangeLogPage(props({ area: 'configuration', subject: 'appetite', page: '1', pageSize: '25' })));

    expect(mocks.listConfigurationChanges).toHaveBeenCalledWith(expect.objectContaining({ area: 'configuration', subject: 'appetite', page: 1, pageSize: 25 }));
    expect(screen.getByRole('heading', { level: 1, name: 'Change log' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Change log' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export Change log' })).toBeInTheDocument();
  });

  /* 22 review R LW-02: the export dialog's chips name the person and the subject as the page's chips do, never by id. */
  it('names the person and the subject in the export dialog’s chips, as the page does', async () => {
    render(await ChangeLogPage(props({ changedBy: 'user-avery', subjectType: 'setting', subjectRef: 'risk-appetite', page: '1', pageSize: '25' })));
    const chips = within(screen.getByRole('list', { name: 'Export Change log chips' })).getAllByRole('listitem').map((chip) => chip.textContent);
    expect(chips).toEqual(['Subject: Risk appetite', 'Changed by: Avery Quinn']);
  });
});

/* Phase 22 (22-19 Task 2; D-07, D-09; X-79; 22-UI-SPEC §9): who holds each CSRM role, read-only. */

const roles = [
  { key: 'admin', name: 'Admin', description: 'Maintains configuration and reference data.', holders: 1 },
  { key: 'security-analyst', name: 'Security Analyst', description: 'Assesses requests and risks.', holders: 2 },
  { key: 'security-analyst-agent', name: 'Security Analyst Agent', description: 'An automation role.', holders: 1 },
  { key: 'requestor-only', name: 'Requestor only', description: 'Active users with no explicit CSRM role.', holders: 3 },
] as const;

const avery = {
  documentId: 'user-avery', displayName: 'Avery Quinn', username: 'avery.quinn', email: 'avery.quinn@idambox.com', accountStatus: 'active',
  roles: [
    { key: 'admin', name: 'Admin', since: null, sinceBefore: '2026-12-01T00:00:00.000Z' },
    { key: 'security-analyst', name: 'Security Analyst', since: '2026-12-05T02:00:00.000Z', sinceBefore: null },
  ],
  identityLinked: true,
  reviewNotes: [{ code: 'admin-and-security-analyst' }],
} as const;
const agent = {
  documentId: 'user-agent', displayName: 'Analyst Agent', username: 'agent', email: 'agent@idambox.com', accountStatus: 'active',
  roles: [{ key: 'security-analyst-agent', name: 'Security Analyst Agent', since: '2026-12-02T00:00:00.000Z', sinceBefore: null }],
  identityLinked: false,
  reviewNotes: [{ code: 'holds-agent-role' }],
} as const;
const leaver = {
  documentId: 'user-leaver', displayName: 'Lee Leaver', username: 'lee', email: 'lee@idambox.com', accountStatus: 'inactive',
  roles: [{ key: 'security-analyst', name: 'Security Analyst', since: '2026-12-03T00:00:00.000Z', sinceBefore: null }],
  identityLinked: true,
  reviewNotes: [{ code: 'inactive-with-role', roles: ['Security Analyst'] }],
} as const;
const roleHolders = { data: { roles: [...roles], people: [avery, agent, leaver], recordingStartedAt: '2026-12-01T00:00:00.000Z' }, meta: { pagination: pagination(3) } };
const roleQuery = { role: 'any-explicit', status: 'any', page: 1, pageSize: 25 } as const;

describe('the role holders response (D-07)', () => {
  it('parses the served review and refuses an unknown note', () => {
    expect(roleHoldersResponseSchema.parse(roleHolders)).toEqual(roleHolders);
    expect(() => roleHoldersResponseSchema.parse({ ...roleHolders, data: { ...roleHolders.data, people: [{ ...agent, reviewNotes: [{ code: 'suspicious' }] }] } })).toThrow();
  });
});

describe('RoleHolders (22-UI-SPEC §9; X-79)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('says where roles are assigned, and counts each role’s holders with a link to them', () => {
    render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);

    const notice = screen.getByRole('alert');
    expect(within(notice).getByText('Roles are assigned in the identity platform')).toBeInTheDocument();
    expect(within(notice).getByText('CSRM shows who holds each role and records every change, but can’t assign or remove one. Every active user also holds the Requestor role.')).toBeInTheDocument();
    const summary = screen.getByRole('table', { name: 'Roles' });
    expect(within(summary).getByRole('link', { name: '2 Security Analyst holders' })).toHaveAttribute('href', '/app/admin/role-holders?role=security-analyst&page=1&pageSize=25');
    expect(within(summary).getByRole('link', { name: '3 Requestor only holders' })).toHaveAttribute('href', '/app/admin/role-holders?role=requestor-only&page=1&pageSize=25');
    expect(within(summary).getByText('Assesses requests and risks.')).toBeInTheDocument();
  });

  it('lists each person with role tags, held-since lines, the identity link and review notes', () => {
    render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);
    const people = screen.getByRole('table', { name: 'People' });

    expect(within(people).getByText('avery.quinn')).toBeInTheDocument();
    expect(within(people).getByText('Admin: since before 1 Dec 2026')).toBeInTheDocument();
    expect(within(people).getByText('Security Analyst: since 5 Dec 2026')).toBeInTheDocument();
    expect(within(people).getAllByText('Linked')).toHaveLength(2);
    expect(within(people).getByText('Not linked')).toBeInTheDocument();
    expect(within(people).getByText('Holds Admin and Security Analyst')).toBeInTheDocument();
    expect(within(people).getByText('Holds the Security Analyst Agent role, which CSRM doesn’t use')).toBeInTheDocument();
    expect(within(people).getByText('Inactive, still holds Security Analyst')).toBeInTheDocument();
    expect(within(people).getByText('Inactive')).toBeInTheDocument();
  });

  it('defaults the role filter to Any explicit role, and Clear filters resets it', async () => {
    const { unmount } = render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveDisplayValue('Any explicit role');
    unmount();

    render(<RoleHolders data={{ ...roleHolders.data, people: [] }} pagination={pagination(0)} query={{ ...roleQuery, role: 'admin', status: 'inactive' }} />);
    expect(screen.getByRole('heading', { name: 'No people match these filters' })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/role-holders?page=1&pageSize=25', { scroll: false });
  });

  /* 22 review F LW-08 (X-79): each review note is a 12px CircleAlert with caption-500 text, one per line. */
  it('draws each review note with its icon in the caption face', () => {
    render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);
    const note = within(screen.getByRole('table', { name: 'People' })).getByText('Holds Admin and Security Analyst');
    expect(note).toHaveClass('inline-flex', 'items-center', 'gap-1', 'text-xs', 'font-medium');
    const icon = note.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveClass('size-3');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  /* 22 review F LW-08: a page past the last, after notes are resolved, goes back to the last page, as the change log does. */
  it('goes back to the last page when the page asked for is past it', () => {
    render(<RoleHolders data={{ ...roleHolders.data, people: [] }} pagination={{ page: 3, pageSize: 25, pageCount: 2, total: 30 }} query={{ ...roleQuery, page: 3 }} />);
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/role-holders?page=2&pageSize=25', { scroll: false });
  });

  it('offers a card per person for phones', () => {
    render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);
    const cards = screen.getByRole('list', { name: 'People' });
    expect(within(cards).getByText('avery.quinn · avery.quinn@idambox.com')).toBeInTheDocument();
  });

  it('offers no control that assigns, grants, revokes or removes a role', () => {
    render(<RoleHolders data={roleHolders.data} pagination={roleHolders.meta.pagination} query={roleQuery} />);
    for (const control of [...screen.queryAllByRole('button'), ...screen.queryAllByRole('link')]) {
      expect(control.textContent ?? '').not.toMatch(/Assign|Grant|Revoke|Remove/);
    }
  });

  it('says when the read failed', () => {
    render(<RoleHolders data={null} pagination={pagination(0)} query={roleQuery} state="error" />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load role holders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

/*
 * 22 verification gap 7 (P22-E8; 22-19 truth 2; 22-UI-SPEC §10): a person's role change leads to that person. The change
 * log's user subject opens role holders filtered to them, among everyone in the review, and the page shows the person
 * filter as a chip that clears it.
 */
describe('role holders filtered to one person (22-UI-SPEC §9, §10)', () => {
  const roleChange = {
    ...appetiteChange,
    id: 'change-role',
    area: 'role-assignment',
    subjectType: 'user',
    subjectRef: 'user-avery',
    subjectLabel: 'Avery Quinn',
    action: 'roles-changed',
    fields: [{ field: 'roles', before: ['Admin'], after: ['Admin', 'Security Analyst'] }],
    changedBy: { kind: 'identity-platform', operator: { id: 1, name: 'Sam Lee', email: null } },
  } as const satisfies ConfigurationChangeItem;

  beforeEach(() => vi.clearAllMocks());

  it('links a person’s role change to role holders filtered to that person, among everyone in the review', () => {
    expect(subjectHref(roleChange)).toBe('/app/admin/role-holders?role=all&person=user-avery&page=1&pageSize=25');
    render(<ChangeLog changes={[roleChange]} pagination={pagination(1)} query={query} unreadable={0} />);
    const table = screen.getByRole('table', { name: 'Change log' });
    expect(within(table).getByRole('link', { name: 'Avery Quinn' })).toHaveAttribute('href', '/app/admin/role-holders?role=all&person=user-avery&page=1&pageSize=25');
  });

  it('keeps the person and Everyone in the review in the address, and drops a person the read wouldn’t take', () => {
    expect(readRoleHoldersQuery({ role: 'all', person: 'user-avery' })).toEqual({ role: 'all', status: 'any', person: 'user-avery', page: 1, pageSize: 25 });
    expect(readRoleHoldersQuery({ person: 'not a reference' })).toEqual({ role: 'any-explicit', status: 'any', page: 1, pageSize: 25 });
    expect(readRoleHoldersQuery({ person: 'x'.repeat(65) })).toEqual({ role: 'any-explicit', status: 'any', page: 1, pageSize: 25 });
    expect(roleHoldersSearch({ role: 'all', status: 'any', person: 'user-avery', page: 1, pageSize: 25 })).toBe('role=all&person=user-avery&page=1&pageSize=25');
  });

  it('shows the person filter as a chip named for the person, and removing it keeps everyone in the review', async () => {
    const personQuery = { role: 'all', status: 'any', person: 'user-avery', page: 1, pageSize: 25 } as const;
    render(<RoleHolders data={{ ...roleHolders.data, people: [avery] }} pagination={pagination(1)} query={personQuery} />);
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveDisplayValue('Everyone in the review');
    expect(screen.getByText('Person: Avery Quinn')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Person filter' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/role-holders?role=all&page=1&pageSize=25', { scroll: false });
  });

  it('says no one matches when the person isn’t in the review, and Clear filters clears the person too', async () => {
    const personQuery = { role: 'all', status: 'any', person: 'user-gone', page: 1, pageSize: 25 } as const;
    render(<RoleHolders data={{ ...roleHolders.data, people: [] }} pagination={pagination(0)} query={personQuery} />);
    expect(screen.getByRole('heading', { name: 'No people match these filters' })).toBeInTheDocument();
    expect(screen.getByText('Person: user-gone')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/role-holders?page=1&pageSize=25', { scroll: false });
  });

  it('reads the person through Strapi, and the export takes the same person', async () => {
    mocks.current.mockResolvedValue({ displayName: 'Avery Quinn' });
    mocks.granted.mockResolvedValue(new Set(['access-review:read']));
    mocks.listRoleHolders.mockResolvedValue({ data: { ...roleHolders, data: { ...roleHolders.data, people: [avery] }, meta: { pagination: pagination(1) } }, error: null });
    render(await RoleHoldersPage({ searchParams: Promise.resolve({ role: 'all', person: 'user-avery' }) }));
    expect(mocks.listRoleHolders).toHaveBeenCalledWith(expect.objectContaining({ role: 'all', person: 'user-avery', page: 1, pageSize: 25 }));
    expect(roleHoldersExportQuerySchema.parse({ role: 'all', person: 'user-avery' })).toEqual({ role: 'all', person: 'user-avery' });
    expect(() => roleHoldersExportQuerySchema.parse({ person: 'not a reference' })).toThrow();
  });
});

describe('the role holders route (SC4; 22-UI-SPEC §2, §9)', () => {
  const props = (search: Record<string, string> = {}) => ({ searchParams: Promise.resolve(search) });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.current.mockResolvedValue({ displayName: 'Avery Quinn' });
    mocks.granted.mockResolvedValue(new Set(['access-review:read']));
    mocks.listRoleHolders.mockResolvedValue({ data: roleHolders, error: null });
  });

  it('refuses anyone without access-review:read before any read', async () => {
    mocks.granted.mockResolvedValue(new Set(['assessment:review']));
    render(await RoleHoldersPage(props()));
    expect(screen.getByRole('heading', { name: 'You don’t have permission to view the access review' })).toBeInTheDocument();
    expect(mocks.listRoleHolders).not.toHaveBeenCalled();
  });

  it('reads the address’s filters and offers Export Role holders', async () => {
    render(await RoleHoldersPage(props({ role: 'admin', notes: 'any' })));
    expect(mocks.listRoleHolders).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin', status: 'any', notes: 'any', page: 1, pageSize: 25 }));
    expect(screen.getByRole('heading', { level: 1, name: 'Role holders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export Role holders' })).toBeInTheDocument();
  });
});

/* Phase 22 (22-19 Task 3; D-12; X-29, X-78): a record's own history, read when the sheet opens. */
describe('ChangeHistorySheet (X-29)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists the key’s changes newest first in X-78’s form, and opens the change log on that subject', async () => {
    mocks.readChangeHistoryAction.mockResolvedValue({ ok: true, data: { data: [appetiteChange, departedChange, unreadable], meta: { pagination: pagination(3), unreadable: 1 } } });
    render(<ChangeHistorySheet subjectRef="risk-appetite" subjectType="setting" title="Risk appetite" />);

    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    const sheet = await screen.findByRole('dialog');
    expect(mocks.readChangeHistoryAction).toHaveBeenCalledWith({ subjectType: 'setting', subjectRef: 'risk-appetite' });
    const entries = within(sheet).getAllByRole('listitem');
    expect(entries).toHaveLength(3);
    expect(within(entries[0]!).getByText('Updated')).toBeInTheDocument();
    expect(within(entries[0]!).getByText(/Avery Quinn/)).toBeInTheDocument();
    expect(within(entries[0]!).getByRole('rowheader', { name: 'High: review within' })).toBeInTheDocument();
    expect(within(entries[0]!).getByText('6 months')).toBeInTheDocument();
    expect(within(entries[1]!).getByText(/Dana Ortiz \(deleted user\)/)).toBeInTheDocument();
    expect(within(entries[2]!).getByText('Couldn’t be read')).toBeInTheDocument();
    expect(within(entries[2]!).getByRole('time')).toHaveAttribute('dateTime', unreadable.createdAt);
    expect(within(sheet).getByRole('link', { name: 'Open in the change log' })).toHaveAttribute('href', '/app/admin/change-log?subjectType=setting&subjectRef=risk-appetite&page=1&pageSize=25');
  });

  it('reads No changes yet when the key has none', async () => {
    mocks.readChangeHistoryAction.mockResolvedValue({ ok: true, data: { data: [], meta: { pagination: pagination(0), unreadable: 0 } } });
    render(<ChangeHistorySheet subjectRef="retention" subjectType="setting" title="Retention" />);

    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByText('No changes yet')).toBeInTheDocument();
  });
});

/* Phase 22 (22-19 Task 3; D-24; 22-UI-SPEC §3 and pilot amendment 10): the Admin's Home section. */
describe('AdministrationHomeSection (22-UI-SPEC §3)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('links the review notes, the last change and Configuration', () => {
    render(<AdministrationHomeSection section={{ status: 'ready', data: { reviewNotes: 2, lastChange: appetiteChange } }} />);
    const region = screen.getByRole('region', { name: 'Administration' });

    expect(within(region).getByText('Configuration, access review and recent changes.')).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: /^2 review notes/ })).toHaveAttribute('href', '/app/admin/role-holders?notes=any');
    expect(within(region).getByText('Role holders to check in the access review.')).toBeInTheDocument();
    const last = within(region).getByRole('link', { name: /^Last change .+ by Avery Quinn/ });
    expect(last).toHaveAttribute('href', '/app/admin/change-log');
    expect(within(region).getByText('Configuration: Risk appetite')).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: /^Configuration/ })).toHaveAttribute('href', '/app/admin/configuration');
    expect(within(region).getByText('Scale, appetite, peer review, AI data policy and retention.')).toBeInTheDocument();
  });

  it('reads No review notes, one review note, and No changes recorded yet', () => {
    const { unmount } = render(<AdministrationHomeSection section={{ status: 'ready', data: { reviewNotes: 0, lastChange: null } }} />);
    expect(screen.getByText('No review notes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Role holders' })).toHaveAttribute('href', '/app/admin/role-holders');
    expect(screen.getByText('No changes recorded yet')).toBeInTheDocument();
    unmount();

    render(<AdministrationHomeSection section={{ status: 'ready', data: { reviewNotes: 1, lastChange: null } }} />);
    expect(screen.getByRole('link', { name: /^1 review note(?!s)/ })).toBeInTheDocument();
  });

  it('reads Last change {instant} with Couldn’t be read when the newest change is unreadable', () => {
    render(<AdministrationHomeSection section={{ status: 'ready', data: { reviewNotes: 0, lastChange: unreadable } }} />);
    const last = screen.getByRole('link', { name: /^Last change/ });
    expect(last.textContent).not.toMatch(/ by /);
    expect(screen.getByText('Couldn’t be read')).toBeInTheDocument();
  });

  it('fails alone with Try again', () => {
    render(<AdministrationHomeSection section={{ status: 'unavailable' }} />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load the administration summary' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
