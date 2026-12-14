import '@testing-library/jest-dom/vitest';

import { act, render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Phase 22 (22-20; D-10, D-13 to D-17, D-24, D-25; X-74, X-75; 22-UI-SPEC §2, §5, §6 and pilot amendment 10): the
 * configuration index and the five setting pages. A setting changes only through the confirmation, which shows what
 * changes and asks why; a departed Admin's change and an unreadable one are never hidden (P22-E1 item 2).
 */

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  current: vi.fn(),
  granted: vi.fn(),
  listConfigurationSettings: vi.fn(),
  getConfigurationSetting: vi.fn(),
  updateSettingAction: vi.fn(),
  updateConfigurationSetting: vi.fn(),
  readChangeHistoryAction: vi.fn(),
  successToast: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/admin/configuration/review-policy',
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(''),
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));
/* next/link as the installed link.js orders it: onClick, then onNavigate, which the leave guard may prevent (10 §6.3). */
vi.mock('next/link', () => ({
  default: ({ children, href, onClick, onNavigate, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; onNavigate?: (event: { preventDefault: () => void }) => void; prefetch?: boolean }) => {
    const { prefetch: _prefetch, ...rest } = props;
    return (
      <a
        {...rest}
        href={href}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          event.preventDefault();
          onNavigate?.({ preventDefault: () => {} });
        }}
      >
        {children}
      </a>
    );
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/configuration/configuration-service', () => ({
  listConfigurationSettings: mocks.listConfigurationSettings,
  getConfigurationSetting: mocks.getConfigurationSetting,
  updateConfigurationSetting: mocks.updateConfigurationSetting,
}));
vi.mock('@/features/configuration/configuration-actions', () => ({ updateSettingAction: mocks.updateSettingAction }));
vi.mock('@/features/access-review/access-review-actions', () => ({ readChangeHistoryAction: mocks.readChangeHistoryAction }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));

import { NavigationGuardProvider } from '@/components/csrm/navigation-guard';
import { configurationRefusal } from '@/lib/api/refusal-copy';
import { normalizeTransportError } from '@/lib/api/transport/server-client';

import { configurationSettingDetailResponseSchema } from './configuration-schema';
import ConfigurationPage from '../../../app/(app)/app/admin/configuration/page';
import SettingRoute from '../../../app/(app)/app/admin/configuration/[settingKey]/page';

const adminGrants = new Set(['assessment-request:create', 'assessment-request:read', 'reference-data:read', 'reference-data:manage', 'configuration:manage', 'access-review:read']);
const analystGrants = new Set(['assessment-request:create', 'assessment-request:read', 'assessment:review', 'reference-data:read']);

const scaleValue = {
  schemaVersion: 1,
  bands: { lowMax: 4, moderateMax: 9, highMax: 16 },
  likelihoodDescriptions: { Rare: 'May occur only in exceptional circumstances.', Unlikely: 'Could occur at some time.', Possible: 'Might occur at some time.', Likely: 'Will probably occur.', 'Almost certain': 'Is expected to occur.' },
  consequenceDescriptions: Object.fromEntries(['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((level) => [level, {
    financial: `${level} financial loss.`, operational: `${level} disruption.`, regulatoryLegal: `${level} regulatory breach.`,
    reputational: `${level} reputational harm.`, privacy: `${level} privacy harm.`, safety: `${level} safety harm.`,
  }])),
} as const;
const appetiteValue = {
  schemaVersion: 1,
  bands: {
    Low: { authority: 'risk-owner', treatmentExpected: false, reviewIntervalMonths: 12 },
    Moderate: { authority: 'risk-owner', treatmentExpected: false, reviewIntervalMonths: 12 },
    High: { authority: 'risk-owner-with-executive-approval', treatmentExpected: true, reviewIntervalMonths: 6 },
    Critical: { authority: 'executive-exception', treatmentExpected: true, reviewIntervalMonths: 3 },
  },
} as const;
const reviewValue = { schemaVersion: 1, peerApproval: 'critical' } as const;
const aiValue = { schemaVersion: 1, ceiling: null, unclassifiedDefault: 'Internal' } as const;
const retentionValue = { schemaVersion: 1, years: 7 } as const;

const fresh = { version: 0, changedAt: null, changedBy: null } as const;
const settings = [
  { key: 'risk-scale', value: scaleValue, ...fresh },
  { key: 'risk-appetite', value: appetiteValue, ...fresh },
  { key: 'review-policy', value: reviewValue, ...fresh },
  { key: 'ai-data-policy', value: aiValue, ...fresh, source: 'none', ceilingInForce: null, developmentRuntime: false },
  { key: 'record-retention', value: retentionValue, ...fresh },
];

const reviewDetail = { key: 'review-policy', value: reviewValue, ...fresh, recentChanges: [] } as const;

const reviewChange = {
  id: 'change-review',
  createdAt: '2026-12-01T03:15:00.000Z',
  area: 'configuration',
  subjectType: 'setting',
  subjectRef: 'review-policy',
  subjectLabel: 'Peer review',
  subjectExists: true,
  action: 'updated',
  fields: [{ field: 'peerApproval', before: 'critical', after: 'high' }],
  reason: 'The risk committee asked for a second analyst on High risks.',
  changedBy: { kind: 'person', documentId: 'user-avery', displayName: 'Avery Quinn' },
  batchId: null,
} as const;
const departedChange = { ...reviewChange, id: 'change-departed', changedBy: { kind: 'person', documentId: null, displayName: 'Dana Ortiz' } } as const;
const unreadableChange = { id: 'change-broken', createdAt: '2026-11-30T01:00:00.000Z', unreadable: true, problems: ['area'] } as const;

async function renderSetting(settingKey: string) {
  render(await SettingRoute({ params: Promise.resolve({ settingKey }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.current.mockResolvedValue({ subject: 'admin' });
  mocks.granted.mockResolvedValue(adminGrants);
  mocks.listConfigurationSettings.mockResolvedValue({ data: { data: settings }, error: null });
  mocks.getConfigurationSetting.mockResolvedValue({ data: { data: reviewDetail }, error: null });
});

describe('the setting read (D-10, D-12; P22-E1 item 2)', () => {
  it('parses recent changes with 22-19’s item parser: a change, a departed Admin’s change and an unreadable one', () => {
    const payload = { data: { ...reviewDetail, version: 2, changedAt: '2026-12-01T03:15:00.000Z', recentChanges: [reviewChange, departedChange, unreadableChange] } };
    expect(configurationSettingDetailResponseSchema.parse(payload)).toEqual(payload);
  });

  it('refuses a recent change that is neither a change nor an unreadable row', () => {
    const payload = { data: { ...reviewDetail, recentChanges: [{ id: 'x', createdAt: '2026-12-01T03:15:00.000Z', unreadable: false }] } };
    expect(() => configurationSettingDetailResponseSchema.parse(payload)).toThrow();
  });

  it('refuses a value that is not the envelope of its key', () => {
    expect(() => configurationSettingDetailResponseSchema.parse({ data: { ...reviewDetail, value: retentionValue } })).toThrow();
  });
});

describe('the configuration index (D-24; 22-UI-SPEC §5)', () => {
  it('lists the five settings in order, each never changed, then Active Risk Types and Divisions and business units', async () => {
    render(await ConfigurationPage());
    expect(screen.getByRole('heading', { level: 1, name: 'Configuration' })).toBeInTheDocument();
    const cards = screen.getAllByRole('link').map((link) => within(link).queryByRole('heading', { level: 2 })?.textContent);
    expect(cards).toEqual(['Scale and rating bands', 'Risk appetite', 'Peer review', 'AI data policy', 'Records retention', 'Active Risk Types', 'Divisions and business units']);
    expect(screen.getAllByText('Default values, never changed')).toHaveLength(5);
    expect(screen.getByRole('link', { name: /Peer review/ })).toHaveAttribute('href', '/app/admin/configuration/review-policy');
    expect(screen.getByRole('link', { name: /Active Risk Types/ })).toHaveAttribute('href', '/app/admin/risk-types?show=retired');
    expect(screen.getByRole('link', { name: /Divisions and business units/ })).toHaveAttribute('href', '/app/admin/divisions');
    expect(screen.getByText('Peer approval is needed for any Critical residual risk')).toBeInTheDocument();
    expect(screen.getByText('Keep records for 7 years after the request closes.')).toBeInTheDocument();
  });

  /* 22 review UI 4 (22-UI-SPEC Motion: rows, cards, figures have none): a card's hover changes its border colour only. */
  it('changes only the border colour of an index card on hover, never its position', async () => {
    render(await ConfigurationPage());
    const card = (await screen.findByRole('link', { name: /Peer review/ })).closest('[class*="rounded-lg"]') as HTMLElement;
    expect(card.className).not.toMatch(/translate/);
    expect(card).toHaveClass('transition-[border-color]');
  });

  it('shows the configuration permission state to anyone without configuration:manage, before any read', async () => {
    mocks.granted.mockResolvedValue(analystGrants);
    render(await ConfigurationPage());
    expect(screen.getByRole('heading', { name: 'You don’t have permission to change configuration' })).toBeInTheDocument();
    expect(screen.getByText('CSRM’s configuration is maintained by the Admin.')).toBeInTheDocument();
    expect(mocks.listConfigurationSettings).not.toHaveBeenCalled();
  });
});

describe('the peer review page (D-10, D-15, D-25; X-74; 22-UI-SPEC §6.1, §6.4)', () => {
  it('shows the permission state at a setting page too, before any read', async () => {
    mocks.granted.mockResolvedValue(analystGrants);
    await renderSetting('review-policy');
    expect(screen.getByRole('heading', { name: 'You don’t have permission to change configuration' })).toBeInTheDocument();
    expect(mocks.getConfigurationSetting).not.toHaveBeenCalled();
  });

  it('renders not found for a key that names no setting', async () => {
    await expect(SettingRoute({ params: Promise.resolve({ settingKey: 'risk-budget' }) })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('reads the current rule, never changed, with no recent changes', async () => {
    await renderSetting('review-policy');
    expect(screen.getByRole('heading', { level: 1, name: 'Peer review' })).toBeInTheDocument();
    expect(screen.getByText('Default values, never changed')).toBeInTheDocument();
    expect(await screen.findByText('Any Critical residual risk')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Recent changes' })).toBeInTheDocument();
    expect(screen.getByText('No changes yet')).toBeInTheDocument();
    expect(screen.getByText('These are CSRM’s default values.')).toBeInTheDocument();
  });

  it('applies a reviewed, reasoned change: edit, count, compare, reason, apply, read mode and the toast', async () => {
    const user = userEvent.setup();
    const changed = { ...reviewDetail, value: { schemaVersion: 1, peerApproval: 'high' }, version: 1, changedAt: '2026-12-12T02:00:00.000Z', changedBy: { documentId: 'user-avery', displayName: 'Avery Quinn' }, recentChanges: [reviewChange] };
    mocks.updateSettingAction.mockResolvedValue({ ok: true, data: changed });
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    const group = await screen.findByRole('radiogroup', { name: 'Peer approval is needed for' });
    expect(group).toContainElement(document.activeElement as HTMLElement);

    await user.click(within(group).getByRole('radio', { name: 'Any High or Critical residual risk' }));
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    expect(within(dialog).getByRole('columnheader', { name: 'Now' })).toBeInTheDocument();
    expect(within(dialog).getByRole('columnheader', { name: 'After this change' })).toBeInTheDocument();
    const row = within(dialog).getByRole('row', { name: /Peer approval is needed for/ });
    expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Any Critical residual risk', 'Any High or Critical residual risk']);
    expect(within(dialog).getByText('This applies to assessments not yet submitted and to each assessment at its next submission. An open acceptance round keeps the rule it opened with.')).toBeInTheDocument();
    const apply = within(dialog).getByRole('button', { name: 'Apply change' });
    // 22 review UI 3: never silently disabled; pressing it with no reason says why at the field and moves focus there.
    expect(apply).toBeEnabled();
    const reasonField = within(dialog).getByRole('textbox', { name: 'Reason for this change' });
    await user.click(apply);
    expect(mocks.updateSettingAction).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Write why you’re making this change.')).toBeInTheDocument();
    expect(reasonField).toHaveAttribute('aria-invalid', 'true');
    expect(reasonField).toHaveFocus();
    await user.type(reasonField, 'Risk committee minute 14.');
    expect(apply).toBeEnabled();
    await user.click(apply);

    expect(mocks.updateSettingAction).toHaveBeenCalledWith({ key: 'review-policy', value: { schemaVersion: 1, peerApproval: 'high' }, expectedVersion: 0, reason: 'Risk committee minute 14.' });
    expect(await screen.findByRole('button', { name: 'Edit peer review' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Peer review' })).toHaveFocus();
    expect(mocks.successToast).toHaveBeenCalledWith('Peer review updated.');
    expect(screen.getByText('Any High or Critical residual risk')).toBeInTheDocument();
    expect(screen.queryByText('1 unsaved change')).not.toBeInTheDocument();
  });

  it('warns under the group and above the reason when no second analyst is needed', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Never' }));
    expect(screen.getByText('Submissions will need no second Security Analyst.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    const warning = within(dialog).getByText('Submissions will need no second Security Analyst.');
    const reason = within(dialog).getByRole('textbox', { name: 'Reason for this change' });
    expect(warning.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps editing on Keep editing, with the edit still counted', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep editing' }));
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    expect(mocks.updateSettingAction).not.toHaveBeenCalled();
  });

  /*
   * 22 verification gap 5 (P22-E8 deviation 9): with the reason empty, nothing the reason shows on leaving it may move the
   * footer while Keep editing is pressed, or at 375 the press and the release land on different elements.
   */
  it('shows the empty reason no error while Keep editing is pressed or focused, so the footer holds still', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    const reason = within(dialog).getByRole('textbox', { name: 'Reason for this change' });
    const keep = within(dialog).getByRole('button', { name: 'Keep editing' });
    await user.click(reason);

    // Focus leaving the reason for the footer action, from the keyboard, shows no error.
    await user.tab();
    expect(keep).toHaveFocus();
    expect(within(dialog).queryByText('Write why you’re making this change.')).not.toBeInTheDocument();
    expect(reason).not.toHaveAttribute('aria-invalid');

    // Pressed with the mouse from the reason: still no error while the button is held, and the release keeps editing.
    await user.click(reason);
    await user.pointer({ keys: '[MouseLeft>]', target: keep });
    expect(within(dialog).queryByText('Write why you’re making this change.')).not.toBeInTheDocument();
    expect(reason).not.toHaveAttribute('aria-invalid');
    await user.pointer({ keys: '[/MouseLeft]', target: keep });
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
  });

  it('still shows the empty reason’s error when focus leaves it for anything but a footer action', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    const reason = within(dialog).getByRole('textbox', { name: 'Reason for this change' });
    await user.click(reason);
    act(() => reason.blur());
    expect(within(dialog).getByText('Write why you’re making this change.')).toBeInTheDocument();
    expect(reason).toHaveAttribute('aria-invalid', 'true');
  });
});

/* A paragraph (or similar) whose whole text, its instants included, matches; getByText alone reads only its own text nodes. */
const paragraph = (pattern: RegExp) => (_content: string, element: Element | null) => element !== null && ['P', 'DIV', 'SPAN'].includes(element.tagName) && pattern.test(element.textContent ?? '') && ![...element.children].some((child) => pattern.test(child.textContent ?? ''));
const alertOf = (element: HTMLElement) => element.closest('[role="alert"]') as HTMLElement;

/* Phase 22 (22-20 Task 2; D-10, D-16, D-17, D-25; X-56, X-74; 22-UI-SPEC §6.1, §6.5, §6.6, §12 AA1). */
describe('a refused change keeps the Admin’s edits (X-56, X-74; AA1)', () => {
  const theirs = {
    ...reviewDetail,
    value: { schemaVersion: 1, peerApproval: 'all' },
    version: 1,
    changedAt: '2026-12-12T01:00:00.000Z',
    changedBy: { documentId: 'user-avery', displayName: 'Avery Quinn' },
    recentChanges: [reviewChange],
  } as const;

  async function reviewHigh(user: ReturnType<typeof userEvent.setup>, reason = 'Risk committee minute 14.') {
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Any High or Critical residual risk' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), reason);
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
  }

  it('closes the dialog on a stale version, keeps the edit and the reason, and compares against the newer values', async () => {
    const user = userEvent.setup();
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, kind: 'conflict', current: theirs });
    await renderSetting('review-policy');
    await reviewHigh(user);

    const alert = alertOf(await screen.findByText('Peer review changed while you were editing'));
    expect(within(alert).getByText(paragraph(/^Avery Quinn changed it at .+\. Your edits are kept\.$/))).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Keep all mine' })).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Take all theirs' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(paragraph(/^Yours: Any High or Critical residual risk · Theirs: Every assessment, saved by Avery Quinn .+$/))).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Any High or Critical residual risk' })).toBeChecked();
    expect(screen.getByText(paragraph(/^Changed .+ by Avery Quinn$/))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByText(/^Yours:/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    const row = within(dialog).getByRole('row', { name: /Peer approval is needed for/ });
    expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Every assessment', 'Any High or Critical residual risk']);
    expect(within(dialog).getByRole('textbox', { name: 'Reason for this change' })).toHaveValue('Risk committee minute 14.');
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: true, data: { ...theirs, value: { schemaVersion: 1, peerApproval: 'high' }, version: 2 } });
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    expect(mocks.updateSettingAction).toHaveBeenLastCalledWith({ key: 'review-policy', value: { schemaVersion: 1, peerApproval: 'high' }, expectedVersion: 1, reason: 'Risk committee minute 14.' });
  });

  it('takes all of theirs, leaving nothing unsaved', async () => {
    const user = userEvent.setup();
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, kind: 'conflict', current: theirs });
    await renderSetting('review-policy');
    await reviewHigh(user);
    await user.click(await screen.findByRole('button', { name: 'Take all theirs' }));
    expect(screen.getByRole('radio', { name: 'Every assessment' })).toBeChecked();
    expect(screen.getByText('0 unsaved changes')).toBeInTheDocument();
    expect(screen.queryByText('Peer review changed while you were editing')).not.toBeInTheDocument();
  });

  it('lists refused values as links to their fields, shows each field’s error and keeps the reason', async () => {
    const user = userEvent.setup();
    const aiDetail = { key: 'ai-data-policy', value: { schemaVersion: 1, ceiling: null, unclassifiedDefault: 'Internal' }, ...fresh, source: 'deployment', ceilingInForce: 'Internal', developmentRuntime: false, recentChanges: [] } as const;
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: aiDetail }, error: null });
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, kind: 'invalid', problems: [{ path: 'ceiling', code: 'not-allowed' }, { path: 'unclassifiedDefault', code: 'not-allowed' }] });
    await renderSetting('ai-data-policy');
    await user.click(screen.getByRole('button', { name: 'Edit AI policy' }));
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Approved ceiling' })).getByRole('radio', { name: 'Restricted' }));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Unclassified requests are treated as' })).getByRole('radio', { name: 'Restricted' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to AI data policy?' });
    expect(within(dialog).getByText('This applies to the next generation, and to any queued generation when it runs, so a lower ceiling refuses queued generations above it. Records already generated don’t change.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Provider contract renewed.');
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));

    const alert = alertOf(await screen.findByText('2 values need fixing'));
    expect(within(alert).getByRole('link', { name: 'Approved ceiling' })).toHaveAttribute('href', '#setting-ceiling');
    expect(within(alert).getByRole('link', { name: 'Unclassified requests are treated as' })).toHaveAttribute('href', '#setting-unclassifiedDefault');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Approved ceiling' })).toHaveAccessibleDescription(/Choose one of the values offered\./);
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    expect(within(await screen.findByRole('dialog')).getByRole('textbox', { name: 'Reason for this change' })).toHaveValue('Provider contract renewed.');
  });

  it('keeps the edit and says why when the change can’t be applied', async () => {
    const user = userEvent.setup();
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, formError: 'We couldn’t apply that. Your changes are kept. Try again.' });
    await renderSetting('review-policy');
    await reviewHigh(user);
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
    expect(within(dialog).getByText('We couldn’t apply that. Your changes are kept. Try again.')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Reason for this change' })).toHaveValue('Risk committee minute 14.');
  });

  it('asks before leaving with unsaved changes (10 §6.3)', async () => {
    const user = userEvent.setup();
    render(<NavigationGuardProvider>{await SettingRoute({ params: Promise.resolve({ settingKey: 'review-policy' }) })}</NavigationGuardProvider>);
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('link', { name: 'Open in the change log' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Leave Peer review without saving?' });
    expect(dialog).toHaveAccessibleDescription('You have 1 unsaved change. If you leave now, they’ll be lost.');
    expect(within(dialog).getByRole('button', { name: 'Keep editing' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Leave page' })).toBeInTheDocument();
  });
});

describe('history and recent changes (D-12; X-29, X-78; P22-E1 item 2)', () => {
  it('opens the key’s history from the header', async () => {
    const user = userEvent.setup();
    mocks.readChangeHistoryAction.mockResolvedValue({ ok: true, data: { data: [reviewChange], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, unreadable: 0 } } });
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(mocks.readChangeHistoryAction).toHaveBeenCalledWith({ subjectType: 'setting', subjectRef: 'review-policy' });
  });

  it('lists a departed Admin’s change by name and an unreadable one by its instant, and links the change log', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: { ...reviewDetail, version: 3, changedAt: '2026-12-01T03:15:00.000Z', changedBy: null, recentChanges: [departedChange, unreadableChange, reviewChange] } }, error: null });
    await renderSetting('review-policy');
    const recent = screen.getByRole('region', { name: 'Recent changes' });
    const entries = within(recent).getAllByRole('listitem');
    expect(entries).toHaveLength(3);
    expect(within(entries[0]!).getByText(/Dana Ortiz \(deleted user\)/)).toBeInTheDocument();
    expect(within(entries[1]!).getByText('Couldn’t be read')).toBeInTheDocument();
    expect(within(entries[1]!).getByRole('time')).toHaveAttribute('dateTime', unreadableChange.createdAt);
    expect(within(entries[2]!).getByText(/Avery Quinn/)).toBeInTheDocument();
    expect(within(recent).getByRole('link', { name: 'Open in the change log' })).toHaveAttribute('href', '/app/admin/change-log?area=configuration&subjectType=setting&subjectRef=review-policy&page=1&pageSize=25');
    expect(screen.getByText(paragraph(/^Changed .+ by Dana Ortiz \(deleted user\)$/))).toBeInTheDocument();
  });

  it('names nobody when the newest change can’t be read and its editor is gone', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: { ...reviewDetail, version: 3, changedAt: '2026-12-01T03:15:00.000Z', changedBy: null, recentChanges: [unreadableChange, reviewChange] } }, error: null });
    await renderSetting('review-policy');
    expect(screen.getByText(paragraph(/^Changed .+ by Name not available$/))).toBeInTheDocument();
  });

  it('shows the setting’s error state when it can’t be read', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: null, error: { message: 'x', status: 500 } });
    await renderSetting('review-policy');
    expect(screen.getByRole('heading', { name: 'We couldn’t load Peer review' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/app/admin/configuration/review-policy');
  });
});

describe('the AI data policy page (D-16; 22-UI-SPEC §6.5)', () => {
  /*
   * As Strapi serves it (22 review F HI-01, F MD-01): the stored value (its code default, ceiling null, until the Admin
   * records one), the ceiling in force and where it comes from, and whether Strapi's runtime is development.
   */
  const aiDetail = (source: 'setting' | 'deployment' | 'none', inForce: string | null, options: { changed?: boolean; development?: boolean } = {}) => ({
    key: 'ai-data-policy',
    value: { schemaVersion: 1, ceiling: source === 'setting' ? inForce : null, unclassifiedDefault: 'Internal' },
    ...(options.changed ? { version: 1, changedAt: '2026-12-01T03:15:00.000Z', changedBy: { documentId: 'user-avery', displayName: 'Avery Quinn' } } : fresh),
    source,
    ceilingInForce: inForce,
    developmentRuntime: options.development ?? false,
    recentChanges: [],
  });
  const ceilingRead = () => screen.getByText('Approved ceiling', { selector: 'dt' }).nextElementSibling?.textContent;
  afterEach(() => vi.unstubAllEnvs());

  it('says the setting was recorded here', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: aiDetail('setting', 'Restricted', { changed: true }) }, error: null });
    await renderSetting('ai-data-policy');
    expect(await screen.findByText('Set here')).toBeInTheDocument();
    expect(screen.getByText(paragraph(/^Changed .+ by Avery Quinn\. The deployment setting is ignored\.$/))).toBeInTheDocument();
    expect(screen.getByText('Approved ceiling')).toBeInTheDocument();
    expect(screen.getByText('Restricted')).toBeInTheDocument();
    expect(screen.getByText('Unclassified requests are treated as')).toBeInTheDocument();
  });

  it('says the ceiling comes from the deployment', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: aiDetail('deployment', 'Restricted') }, error: null });
    await renderSetting('ai-data-policy');
    expect(await screen.findByText('Using the deployment setting')).toBeInTheDocument();
    expect(screen.getByText('The ceiling comes from the deployment until you record one here. Recording one replaces it.')).toBeInTheDocument();
    // 22 review F HI-01: the ceiling read is the one in force, the deployment's, never the stored default's "Not set".
    expect(ceilingRead()).toBe('Restricted');
  });

  it('saves only the unclassified field and keeps the deployment ceiling, which the confirmation always shows (22 review F HI-01)', async () => {
    const user = userEvent.setup();
    const served = aiDetail('deployment', 'Restricted');
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: served }, error: null });
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: true, data: { ...aiDetail('setting', 'Restricted', { changed: true }), value: { schemaVersion: 1, ceiling: 'Restricted', unclassifiedDefault: 'Restricted' } } });
    await renderSetting('ai-data-policy');
    await user.click(screen.getByRole('button', { name: 'Edit AI policy' }));
    expect(within(await screen.findByRole('radiogroup', { name: 'Approved ceiling' })).getByRole('radio', { name: 'Restricted' })).toBeChecked();
    expect(screen.getByText('0 unsaved changes')).toBeInTheDocument();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Unclassified requests are treated as' })).getByRole('radio', { name: 'Restricted' }));
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to AI data policy?' });
    const ceilingRow = within(dialog).getByRole('rowheader', { name: 'Approved ceiling' }).closest('tr')!;
    expect([...ceilingRow.querySelectorAll('td')].map((cell) => cell.textContent)).toEqual(['Restricted', 'Restricted']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Provider contract renewed.');
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    expect(mocks.updateSettingAction).toHaveBeenLastCalledWith({
      key: 'ai-data-policy', value: { schemaVersion: 1, ceiling: 'Restricted', unclassifiedDefault: 'Restricted' }, expectedVersion: 0, reason: 'Provider contract renewed.',
    });
  });

  it('says nothing is refused in development until a ceiling is set, by the runtime Strapi serves, not the web’s own environment (22 review F MD-01)', async () => {
    vi.stubEnv('CSRM_ENVIRONMENT', 'production');
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: aiDetail('none', null, { development: true }) }, error: null });
    await renderSetting('ai-data-policy');
    expect(await screen.findByText('No ceiling in development')).toBeInTheDocument();
    expect(screen.getByText('Nothing is refused in development until a ceiling is set.')).toBeInTheDocument();
  });

  it('warns that every generation is refused when no ceiling is set elsewhere, and never offers Public for unclassified requests', async () => {
    vi.stubEnv('CSRM_ENVIRONMENT', 'development');
    const user = userEvent.setup();
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: aiDetail('none', null) }, error: null });
    await renderSetting('ai-data-policy');
    const warning = alertOf(await screen.findByText('No ceiling set'));
    expect(warning.querySelector('svg.lucide-shield-ban')).not.toBeNull();
    expect(within(warning).getByText('AI generation is refused for every request until you set one.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit AI policy' }));
    expect(within(await screen.findByRole('radiogroup', { name: 'Approved ceiling' })).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']);
    expect(within(screen.getByRole('radiogroup', { name: 'Unclassified requests are treated as' })).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['Internal', 'Restricted', 'Critical Infrastructure Sensitive']);
    expect(screen.getByText('For requests with no classified information asset. Never Public.')).toBeInTheDocument();
    expect(screen.getByText('The highest classification the AI provider is approved to receive.')).toBeInTheDocument();
  });

  it('adds the source line to the index card, by the runtime Strapi serves (22 review F MD-01)', async () => {
    vi.stubEnv('CSRM_ENVIRONMENT', 'development');
    render(await ConfigurationPage());
    expect(within(screen.getByRole('link', { name: /AI data policy/ })).getByText('No ceiling set')).toBeInTheDocument();
  });

  it('sums up the ceiling in force on the index card (22 review F HI-01)', async () => {
    const { recentChanges: _recentChanges, ...deployment } = aiDetail('deployment', 'Restricted');
    mocks.listConfigurationSettings.mockResolvedValue({ data: { data: settings.map((setting) => (setting.key === 'ai-data-policy' ? deployment : setting)) }, error: null });
    render(await ConfigurationPage());
    const card = screen.getByRole('link', { name: /AI data policy/ });
    expect(within(card).getByText('Approved ceiling: Restricted · Unclassified requests are treated as Internal')).toBeInTheDocument();
    expect(within(card).getByText('Using the deployment setting')).toBeInTheDocument();
  });
});

describe('the records retention page (D-17; 22-UI-SPEC §6.6)', () => {
  const retentionDetail = { key: 'record-retention', value: retentionValue, ...fresh, recentChanges: [] } as const;
  const caption = 'CSRM records this rule and shows it with request files. It doesn’t delete anything itself: your operator sets the file storage to keep files this long.';

  it('reads the period with the caption that CSRM deletes nothing itself', async () => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: retentionDetail }, error: null });
    await renderSetting('record-retention');
    expect(await screen.findByText('Keep records for 7 years after the request closes.')).toBeInTheDocument();
    expect(screen.getByText(caption)).toBeInTheDocument();
  });

  it.each(['0', '100'])('refuses %s years on blur', async (years) => {
    const user = userEvent.setup();
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: retentionDetail }, error: null });
    await renderSetting('record-retention');
    await user.click(screen.getByRole('button', { name: 'Edit retention' }));
    const field = await screen.findByRole('spinbutton', { name: 'Years to keep records' });
    expect(field).toHaveFocus();
    expect(screen.getByText(caption)).toBeInTheDocument();
    expect(screen.getByText('Assessment records and their files.')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, years);
    await user.tab();
    expect(field).toHaveAccessibleDescription(/Enter whole years from 1 to 99\./);
    expect(field).toHaveAttribute('aria-invalid', 'true');
  });

  it('confirms a new period with its forward effect', async () => {
    const user = userEvent.setup();
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: retentionDetail }, error: null });
    await renderSetting('record-retention');
    await user.click(screen.getByRole('button', { name: 'Edit retention' }));
    const field = await screen.findByRole('spinbutton', { name: 'Years to keep records' });
    await user.clear(field);
    await user.type(field, '10');
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Records retention?' });
    const row = within(dialog).getByRole('row', { name: /Years to keep records/ });
    expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['7 years', '10 years']);
    expect(within(dialog).getByText('The files section shows the new period from now on. Tell your operator so the file storage matches it.')).toBeInTheDocument();
  });
});

describe('the configuration refusals (22-UI-SPEC §12 AA1)', () => {
  it('words each refusal by its status', () => {
    expect(configurationRefusal(403)).toEqual({ message: 'CSRM’s configuration is maintained by the Admin.', kind: 'blocked' });
    expect(configurationRefusal(500)).toEqual({ message: 'We couldn’t apply that. Your changes are kept. Try again.', kind: 'retryable' });
    expect(configurationRefusal(undefined)).toEqual({ message: 'We couldn’t apply that. Your changes are kept. Try again.', kind: 'retryable' });
    expect(configurationRefusal(409, 'CONFIGURATION_CHANGED').kind).toBe('conflict');
    expect(configurationRefusal(400, 'CONFIGURATION_INVALID').kind).toBe('field');
  });

  it('keeps problems beside a 400 CONFIGURATION_INVALID and the setting beside a 409 CONFIGURATION_CHANGED only', () => {
    const body = (status: number, details: unknown) => ({ error: { status, name: 'Error', message: 'x', details } });
    const problems = [{ path: 'bands.High.reviewIntervalMonths', code: 'interval-lengthens' }];
    const current = { key: 'review-policy', value: reviewValue, version: 1 };
    expect(normalizeTransportError(body(400, { reason: 'CONFIGURATION_INVALID', problems }), 400).error).toEqual({ message: expect.any(String), status: 400, reason: 'CONFIGURATION_INVALID', problems });
    expect(normalizeTransportError(body(409, { reason: 'CONFIGURATION_CHANGED', current }), 409).error).toEqual({ message: expect.any(String), status: 409, reason: 'CONFIGURATION_CHANGED', current });
    expect(normalizeTransportError(body(409, { reason: 'CONFIGURATION_CHANGED', problems, current: 'x' }), 409).error).toEqual({ message: expect.any(String), status: 409, reason: 'CONFIGURATION_CHANGED' });
    expect(normalizeTransportError(body(400, { reason: 'CONFIGURATION_INVALID', problems: [{ path: 'years', code: 'not-a-code' }], current }), 400).error).toEqual({ message: expect.any(String), status: 400, reason: 'CONFIGURATION_INVALID' });
    expect(normalizeTransportError(body(409, { reason: 'ASSESSMENT_NOT_MUTABLE', problems, current }), 409).error).toEqual({ message: expect.any(String), status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' });
  });
});

describe('the change action (D-10; AA1)', () => {
  const input = { key: 'review-policy', value: { schemaVersion: 1, peerApproval: 'high' }, expectedVersion: 0, reason: '  Risk committee minute 14.  ' };

  it('sends the whole value, the version read and the trimmed reason', async () => {
    const { updateSettingAction } = await vi.importActual<typeof import('./configuration-actions')>('./configuration-actions');
    mocks.updateConfigurationSetting.mockResolvedValue({ data: { data: { ...reviewDetail, value: input.value, version: 1 } }, error: null });
    await expect(updateSettingAction(input)).resolves.toMatchObject({ ok: true, data: { version: 1 } });
    expect(mocks.updateConfigurationSetting).toHaveBeenCalledWith('review-policy', { value: input.value, expectedVersion: 0, reason: 'Risk committee minute 14.' });
  });

  it('answers the newer setting on a stale version, the problems on refused values and a sentence otherwise', async () => {
    const { updateSettingAction } = await vi.importActual<typeof import('./configuration-actions')>('./configuration-actions');
    const current = { ...reviewDetail, version: 1 };
    mocks.updateConfigurationSetting.mockResolvedValueOnce({ data: null, error: { message: 'x', status: 409, reason: 'CONFIGURATION_CHANGED', current } });
    await expect(updateSettingAction(input)).resolves.toEqual({ ok: false, kind: 'conflict', current });
    mocks.updateConfigurationSetting.mockResolvedValueOnce({ data: null, error: { message: 'x', status: 400, reason: 'CONFIGURATION_INVALID', problems: [{ path: 'peerApproval', code: 'not-allowed' }] } });
    await expect(updateSettingAction(input)).resolves.toEqual({ ok: false, kind: 'invalid', problems: [{ path: 'peerApproval', code: 'not-allowed' }] });
    mocks.updateConfigurationSetting.mockResolvedValueOnce({ data: null, error: { message: 'x', status: 403 } });
    await expect(updateSettingAction(input)).resolves.toEqual({ ok: false, formError: 'CSRM’s configuration is maintained by the Admin.' });
    mocks.updateConfigurationSetting.mockResolvedValueOnce({ data: null, error: { message: 'x', status: 409, reason: 'CONFIGURATION_CHANGED', current: { key: 'record-retention' } } });
    await expect(updateSettingAction(input)).resolves.toEqual({ ok: false, formError: 'We couldn’t apply that. Your changes are kept. Try again.' });
  });

  it('answers a missing reason at its field without calling Strapi', async () => {
    const { updateSettingAction } = await vi.importActual<typeof import('./configuration-actions')>('./configuration-actions');
    await expect(updateSettingAction({ ...input, reason: '   ' })).resolves.toEqual({ ok: false, kind: 'invalid', problems: [{ path: 'reason', code: 'required' }] });
    expect(mocks.updateConfigurationSetting).not.toHaveBeenCalled();
  });
});

/* Phase 22 (22-20 Task 3; D-13; UI-D6, UI-D7; X-75; 22-UI-SPEC §6.2): the scale and its rating bands, with the band preview. */
describe('the scale and rating bands page (D-13; X-75; 22-UI-SPEC §6.2)', () => {
  const scaleDetail = { key: 'risk-scale', value: scaleValue, ...fresh, recentChanges: [] } as const;
  const fixedCaption = 'Level and band names, scores and impact areas are fixed. Stored ratings and imports depend on them.';
  const cellsOf = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

  beforeEach(() => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: scaleDetail }, error: null });
  });

  /* 22 review UI 5: the impact-area headings take the heading role's token, not body text in bold. */
  it('draws each impact area’s heading at the section heading size', async () => {
    await renderSetting('risk-scale');
    await screen.findByRole('table', { name: 'Rating bands' });
    const areas = ['Financial', 'Operational', 'Regulatory and legal', 'Reputational', 'Privacy', 'Safety'].map((name) => screen.getByRole('heading', { level: 3, name }));
    for (const heading of areas) {
      expect(heading).toHaveClass('text-heading-sm');
      expect(heading).not.toHaveClass('font-semibold');
    }
  });

  it('reads the bands with their scores and the matrix, then the likelihood and six consequence tables', async () => {
    await renderSetting('risk-scale');
    const bands = await screen.findByRole('table', { name: 'Rating bands' });
    expect(within(bands).getAllByRole('row').slice(1).map((row) => cellsOf(row))).toEqual([['Low', '1 to 4'], ['Moderate', '5 to 9'], ['High', '10 to 16'], ['Critical', '20 to 25']]);
    const matrix = screen.getByRole('table', { name: 'Rating bands on the 5 × 5 matrix' });
    expect(within(matrix).getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['Almost certain (5)', 'Likely (4)', 'Possible (3)', 'Unlikely (2)', 'Rare (1)']);
    expect(within(matrix).getByRole('cell', { name: '25, Critical' })).toBeInTheDocument();
    expect(within(matrix).getByRole('cell', { name: '9, Moderate' })).toBeInTheDocument();
    expect(within(matrix).getByRole('cell', { name: '1, Low' })).toBeInTheDocument();
    const likelihood = screen.getByRole('table', { name: 'Likelihood' });
    expect(within(likelihood).getAllByRole('row')[1]).toHaveTextContent('Almost certain (5)Is expected to occur.');
    expect(screen.getByRole('heading', { level: 2, name: 'Consequence' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(expect.arrayContaining(['Financial', 'Operational', 'Regulatory and legal', 'Reputational', 'Privacy', 'Safety']));
    expect(screen.queryByText(fixedCaption)).not.toBeInTheDocument();
    expect(screen.queryByText('Preview')).not.toBeInTheDocument();
  });

  it('offers only the 5 × 5 products, checks the bands on blur and redraws the preview at once', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-scale');
    await user.click(screen.getByRole('button', { name: 'Edit scale' }));
    const moderate = await screen.findByRole('combobox', { name: 'Moderate: highest score' });
    expect(screen.getByText(fixedCaption)).toBeInTheDocument();
    expect(within(moderate).getAllByRole('option').map((option) => option.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '8', '9', '10', '12', '15', '16', '20', '25']);
    expect(screen.getByText('Critical: scores above 16')).toBeInTheDocument();
    expect(screen.getByText('Preview')).toBeInTheDocument();

    await user.selectOptions(moderate, '4');
    await user.tab();
    expect(moderate).toHaveAccessibleDescription(/Choose a score above the Low band’s highest\./);
    await user.selectOptions(moderate, '8');
    expect(within(screen.getByRole('table', { name: 'Rating bands on the 5 × 5 matrix' })).getByRole('cell', { name: '9, High' })).toBeInTheDocument();

    const high = screen.getByRole('combobox', { name: 'High: highest score' });
    await user.selectOptions(high, '25');
    await user.tab();
    expect(high).toHaveAccessibleDescription(/Leave at least one score for Critical\./);

    const rare = screen.getByRole('textbox', { name: 'Likelihood Rare (1)' });
    await user.clear(rare);
    await user.tab();
    expect(rare).toHaveAccessibleDescription(/Describe this level\./);
    expect(screen.getByRole('textbox', { name: 'Financial Minor (2)' })).toHaveValue('Minor financial loss.');
  });

  it('confirms the boundary, the scores that change band and each changed description, in that order', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-scale');
    await user.click(screen.getByRole('button', { name: 'Edit scale' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Moderate: highest score' }), '8');
    const rare = screen.getByRole('textbox', { name: 'Likelihood Rare (1)' });
    await user.clear(rare);
    await user.type(rare, 'Not expected in the next ten years.');
    expect(screen.getByText('2 unsaved changes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Scale and rating bands?' });
    const rows = within(dialog).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      'Moderate: highest score98',
      'Scores that change band',
      'Score 9ModerateHigh',
      'Likelihood: Rare (1)May occur only in exceptional circumstances.Not expected in the next ten years.',
    ]);
    expect(within(rows[2]!).getByRole('rowheader', { name: 'Score 9' })).toBeInTheDocument();
    expect(within(rows[2]!).getByLabelText('Severity: moderate (2 of 4)')).toBeInTheDocument();
    expect(within(rows[2]!).getByLabelText('Severity: high (3 of 4)')).toBeInTheDocument();
    expect(within(dialog).getByText('This applies from now on. Ratings already recorded keep their values, released risks keep theirs, and an open acceptance round keeps the bands it opened with. Unreleased assessments list any rating outside the new bands to fix before submission.')).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Risk committee minute 15.');
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, formError: 'We couldn’t apply that. Your changes are kept. Try again.' });
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    expect(mocks.updateSettingAction).toHaveBeenCalledWith(expect.objectContaining({
      key: 'risk-scale',
      value: expect.objectContaining({ bands: { lowMax: 4, moderateMax: 8, highMax: 16 }, likelihoodDescriptions: expect.objectContaining({ Rare: 'Not expected in the next ten years.' }) }),
      expectedVersion: 0,
    }));
  });
});

/* Phase 22 (22-20 Task 4; D-14; 22-UI-SPEC §6.3): the risk appetite, its rules on blur and its phone cards. */
describe('the risk appetite page (D-14; 22-UI-SPEC §6.3)', () => {
  const appetiteDetail = { key: 'risk-appetite', value: appetiteValue, ...fresh, recentChanges: [] } as const;
  const aiCaption = 'The AI may propose Accept only for Low or Moderate residual risk, and only where the risk owner decides alone with no treatment expected.';
  const cellsOf = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

  /* Radix Select reads pointer capture, which jsdom lacks. */
  const pointerCapture = Element.prototype as unknown as { hasPointerCapture?: unknown; releasePointerCapture?: unknown; setPointerCapture?: unknown };
  pointerCapture.hasPointerCapture ??= () => false;
  pointerCapture.releasePointerCapture ??= () => {};
  pointerCapture.setPointerCapture ??= () => {};

  async function chooseAuthority(user: ReturnType<typeof userEvent.setup>, band: string, label: string) {
    await user.click(screen.getByRole('combobox', { name: `Who decides for ${band}` }));
    await user.click(await screen.findByRole('option', { name: label }));
  }

  beforeEach(() => {
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: appetiteDetail }, error: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads one row per band, Low first, with who decides, treatment and review interval, and the AI’s Accept rule', async () => {
    await renderSetting('risk-appetite');
    const table = await screen.findByRole('table', { name: 'Risk appetite' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Residual rating', 'Who decides', 'Treatment expected', 'Review within']);
    expect(within(table).getAllByRole('row').slice(1).map((row) => cellsOf(row))).toEqual([
      ['Low', 'Risk owner', 'No', '12 months'],
      ['Moderate', 'Risk owner', 'No', '12 months'],
      ['High', 'Risk owner, approved by the executive approver', 'Yes', '6 months'],
      ['Critical', 'Executive approver, as a time-limited exception', 'Yes', '3 months'],
    ]);
    expect(screen.getByText(aiCaption)).toBeInTheDocument();
  });

  it('refuses a High review interval longer than Moderate’s, and months outside 1 to 24, on blur', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-appetite');
    await user.click(screen.getByRole('button', { name: 'Edit appetite' }));
    const high = await screen.findByRole('spinbutton', { name: 'Review within for High' });
    await user.clear(high);
    await user.type(high, '13');
    await user.tab();
    expect(high).toHaveAccessibleDescription(/High can’t be reviewed less often than Moderate\./);

    const low = screen.getByRole('spinbutton', { name: 'Review within for Low' });
    await user.clear(low);
    await user.type(low, '0');
    await user.tab();
    expect(low).toHaveAccessibleDescription(/Enter whole months from 1 to 24\./);
  });

  it('refuses a High authority weaker than Moderate’s', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-appetite');
    await user.click(screen.getByRole('button', { name: 'Edit appetite' }));
    await screen.findByRole('combobox', { name: 'Who decides for Moderate' });
    await chooseAuthority(user, 'Moderate', 'Executive approver, as a time-limited exception');
    await user.tab();
    expect(screen.getByRole('combobox', { name: 'Who decides for High' })).toHaveAccessibleDescription(/High can’t need a weaker authority than Moderate\./);
  });

  it('refuses turning off High’s treatment while Moderate expects it', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-appetite');
    await user.click(screen.getByRole('button', { name: 'Edit appetite' }));
    await user.click(await screen.findByRole('switch', { name: 'Treatment expected for Moderate' }));
    const high = screen.getByRole('switch', { name: 'Treatment expected for High' });
    expect(high).toBeChecked();
    await user.click(high);
    await user.tab();
    expect(high).not.toBeChecked();
    expect(high).toHaveAccessibleDescription(/Treatment is expected for Moderate, so it must be expected for High too\./);
  });

  it('confirms a shorter High review interval with the appetite’s forward effect', async () => {
    const user = userEvent.setup();
    await renderSetting('risk-appetite');
    await user.click(screen.getByRole('button', { name: 'Edit appetite' }));
    const high = await screen.findByRole('spinbutton', { name: 'Review within for High' });
    await user.clear(high);
    await user.type(high, '3');
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to Risk appetite?' });
    const row = within(dialog).getByRole('row', { name: /High: review within/ });
    expect(cellsOf(row)).toEqual(['6 months', '3 months']);
    expect(within(dialog).getAllByRole('row')).toHaveLength(2);
    expect(within(dialog).getByText('This applies from each assessment’s next submission. Open acceptance rounds and recorded decisions keep their authority and review dates. Decision reviews use the appetite current when they happen.')).toBeInTheDocument();
  });

  it('shows one card per band below 768px, the badge as its title and the three fields stacked', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767.98px)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const user = userEvent.setup();
    await renderSetting('risk-appetite');
    await user.click(await screen.findByRole('button', { name: 'Edit appetite' }));
    const cards = await screen.findAllByRole('region', { name: /^Severity: / });
    expect(cards.map((card) => card.getAttribute('aria-label') ?? within(card).getByRole('heading', { level: 3 }).textContent)).toEqual(['Low', 'Moderate', 'High', 'Critical']);
    expect(screen.queryByRole('table', { name: 'Risk appetite' })).not.toBeInTheDocument();
    const high = cards[2]!;
    expect(within(high).getByRole('combobox', { name: 'Who decides for High' })).toBeInTheDocument();
    expect(within(high).getByRole('switch', { name: 'Treatment expected for High' })).toBeChecked();
    expect(within(high).getByRole('spinbutton', { name: 'Review within for High' })).toHaveValue(6);
  });
});

/* Phase 22 review (F LW-01 to LW-03, IN-04; UI 9, UI 11): the setting editor's state edges. */
describe('the setting editor’s state edges (22 review)', () => {
  async function openConfirmation(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    return screen.findByRole('dialog', { name: 'Apply this change to Peer review?' });
  }

  it('opens the confirmation again without the error an earlier opening showed (F LW-01)', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    let dialog = await openConfirmation(user);
    const reason = within(dialog).getByRole('textbox', { name: 'Reason for this change' });
    await user.click(reason);
    act(() => reason.blur());
    expect(within(dialog).getByText('Write why you’re making this change.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    dialog = await openConfirmation(user);
    expect(within(dialog).queryByText('Write why you’re making this change.')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Reason for this change' })).not.toHaveAttribute('aria-invalid');
  });

  it('draws the confirmation at the direction’s complex dialog size (UI 9)', async () => {
    const user = userEvent.setup();
    const { dialogSizeClassName } = await import('@/components/ui/dialog');
    expect(dialogSizeClassName.complex).toBe('sm:max-w-[800px]');
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    expect(await openConfirmation(user)).toHaveClass(dialogSizeClassName.complex);
  });

  it('takes their cleared value for one field when theirs is empty (F LW-02)', async () => {
    const user = userEvent.setup();
    const served = { key: 'ai-data-policy', value: { schemaVersion: 1, ceiling: null, unclassifiedDefault: 'Internal' }, ...fresh, source: 'deployment', ceilingInForce: 'Internal', developmentRuntime: false, recentChanges: [] } as const;
    const theirs = { ...served, source: 'none', ceilingInForce: null, version: 1, changedAt: '2026-12-12T01:00:00.000Z', changedBy: { documentId: 'user-avery', displayName: 'Avery Quinn' } } as const;
    mocks.getConfigurationSetting.mockResolvedValue({ data: { data: served }, error: null });
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, kind: 'conflict', current: theirs });
    await renderSetting('ai-data-policy');
    await user.click(screen.getByRole('button', { name: 'Edit AI policy' }));
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Approved ceiling' })).getByRole('radio', { name: 'Restricted' }));
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apply this change to AI data policy?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Provider contract renewed.');
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));

    await user.click(await screen.findByRole('button', { name: 'Take theirs' }));
    const ceiling = screen.getByRole('radiogroup', { name: 'Approved ceiling' });
    expect(within(ceiling).getAllByRole('radio').filter((radio) => radio.getAttribute('aria-checked') === 'true')).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Take theirs' })).not.toBeInTheDocument();
  });

  it('never lets an old discard’s Undo replace a later edit (F LW-03)', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(mocks.successToast).toHaveBeenCalledWith('Discarded 1 unsaved change.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    const undo = mocks.successToast.mock.calls.at(-1)![1].action.onClick as () => void;

    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Any High or Critical residual risk' }));
    act(() => undo());
    expect(screen.getByRole('radio', { name: 'Any High or Critical residual risk' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Every assessment' })).not.toBeChecked();
  });

  it('still restores the discarded edit from Undo when nothing has happened since (F LW-03)', async () => {
    const user = userEvent.setup();
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Every assessment' }));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    const undo = mocks.successToast.mock.calls.at(-1)![1].action.onClick as () => void;
    act(() => undo());
    expect(await screen.findByRole('radio', { name: 'Every assessment' })).toBeChecked();
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
  });

  it('names nobody’s change as Name not available and drops a missing time from the conflict (F IN-04)', async () => {
    const user = userEvent.setup();
    const theirs = { ...reviewDetail, value: { schemaVersion: 1, peerApproval: 'all' }, version: 1, changedAt: null, changedBy: null, recentChanges: [] } as const;
    mocks.updateSettingAction.mockResolvedValueOnce({ ok: false, kind: 'conflict', current: theirs });
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Any High or Critical residual risk' }));
    const dialog = await openConfirmation(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Risk committee minute 14.');
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    const alert = alertOf(await screen.findByText('Peer review changed while you were editing'));
    expect(within(alert).getByText(paragraph(/^Name not available changed it\. Your edits are kept\.$/))).toBeInTheDocument();
    expect(screen.getByText(paragraph(/^Yours: Any High or Critical residual risk · Theirs: Every assessment, saved by Name not available$/))).toBeInTheDocument();
  });

  it('moves focus to the alert of the refusal that closed the confirmation, each alert by its own reference (UI 11)', async () => {
    const user = userEvent.setup();
    const theirs = { ...reviewDetail, value: { schemaVersion: 1, peerApproval: 'all' }, version: 1, changedAt: '2026-12-12T01:00:00.000Z', changedBy: { documentId: 'user-avery', displayName: 'Avery Quinn' }, recentChanges: [] } as const;
    mocks.updateSettingAction
      .mockResolvedValueOnce({ ok: false, kind: 'conflict', current: theirs })
      .mockResolvedValueOnce({ ok: false, kind: 'invalid', problems: [{ path: 'peerApproval', code: 'not-allowed' }] });
    await renderSetting('review-policy');
    await user.click(screen.getByRole('button', { name: 'Edit peer review' }));
    await user.click(await screen.findByRole('radio', { name: 'Any High or Critical residual risk' }));
    let dialog = await openConfirmation(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Reason for this change' }), 'Risk committee minute 14.');
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    const conflictTitle = await screen.findByText('Peer review changed while you were editing');
    await act(async () => {});
    expect(conflictTitle).toHaveFocus();

    dialog = await openConfirmation(user);
    await user.click(within(dialog).getByRole('button', { name: 'Apply change' }));
    const invalidTitle = await screen.findByText('1 value needs fixing');
    await act(async () => {});
    expect(screen.getByText('Peer review changed while you were editing')).toBeInTheDocument();
    expect(invalidTitle).toHaveFocus();
  });
});
