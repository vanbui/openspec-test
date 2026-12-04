import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const createStrapiClient = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
/*
 * The real normalizeTransportError, so a refusal's status is proven to reach the caller through this seam. Only the
 * client and the parser error (whose wording depends on NODE_ENV) are stood in for.
 */
vi.mock('../../lib/api/transport/server-client', async (importOriginal) => ({
  createStrapiClient,
  normalizeTransportError: (await importOriginal<typeof import('../../lib/api/transport/server-client')>()).normalizeTransportError,
  normalizeResponseParserError: (operation: string) => ({
    data: null,
    error: { message: 'The response did not match the expected CSRM contract.', kind: 'response-contract-mismatch', operation },
  }),
}));

import {
  CornerDownLeft,
  CornerUpLeft,
  Gavel,
  Inbox,
  ListChecks,
  MessageSquareQuote,
  MessageSquareReply,
  MessageSquareWarning,
  MessagesSquare,
  RotateCcw,
  ShieldCheck,
  Stamp,
  UserRoundSearch,
  UsersRound,
} from 'lucide-react';

import { NOTIFICATION_KIND_ICONS } from './notification-item';
import { isInAppNotificationDestination, NOTIFICATION_KINDS, NOTIFICATION_PAGE_SIZES, NOTIFICATION_VIEWS } from './notifications-domain';
import * as service from './notifications-service';

afterEach(() => {
  get.mockReset();
  post.mockReset();
  createStrapiClient.mockReset();
});

function useMockClient(): void {
  createStrapiClient.mockResolvedValue({ GET: get, POST: post });
}

const asOf = '2026-10-24T06:00:00.000Z';

describe('notifications service', () => {
  it('reads the caller’s own unread count through the generated summary path and returns it parsed (D-03)', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ data: { data: { unread: 3, asOf } }, response: { status: 200 } });
    await expect(service.getNotificationSummary()).resolves.toEqual({ data: { unread: 3, asOf }, error: null });
    expect(get).toHaveBeenCalledWith('/v1/notifications/summary');
  });

  it('refuses a summary the contract does not declare, closed against any other key', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ data: { data: { unread: 3, asOf, recipient: 'u-jane' } }, response: { status: 200 } });
    await expect(service.getNotificationSummary()).resolves.toMatchObject({
      data: null,
      error: { kind: 'response-contract-mismatch', operation: 'notifications.getNotificationSummary' },
    });
    get.mockResolvedValueOnce({ data: { data: { unread: -1, asOf } }, response: { status: 200 } });
    await expect(service.getNotificationSummary()).resolves.toMatchObject({ data: null, error: { kind: 'response-contract-mismatch' } });
  });

  it('keeps the refusal’s status when Strapi refuses the summary', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ data: undefined, error: { error: { status: 403 } }, response: { status: 403 } });
    await expect(service.getNotificationSummary()).resolves.toMatchObject({ data: null, error: { status: 403 } });
  });

  it('registers the summary parser for the contract parity guard', () => {
    expect(service.responseParserModule.modulePath).toBe('features/notifications/notifications-service.ts');
    expect(service.responseParserModule.parsers.map((entry) => [entry.label, entry.component])).toContainEqual([
      'notifications.getNotificationSummary',
      'NotificationSummaryResponse',
    ]);
  });
});

const item = {
  documentId: 'k2v7q9x4m1n8p3r6s5t0w2y4',
  kind: 'note-added',
  notifiedAt: '2026-10-24T05:00:00.000Z',
  readAt: null,
  sentence: 'Bob Doe added a note to a request: RAR-2026-X7K4Q2 · Offshore vendor access',
  recordNumber: 'RAR-2026-X7K4Q2',
  recordTitle: 'Offshore vendor access',
  destination: '/app/requests/r2v7q9x4m1n8p3r6s5t0w2y4#note-n2v7q9x4m1n8p3r6s5t0w2y4',
};
const pagination = { page: 1, pageSize: 10, pageCount: 1, total: 1 };

/**
 * The destinations a closed parser must never accept, whatever the server sends (D-17; T-19.1-15): Phase 17 widens the
 * assessment page to the analyst page and two anchors only, so every other anchor on an assessment page stays refused.
 */
const REFUSED_DESTINATIONS = [
  'https://evil.example/app/requests/x',
  '//evil.example/app/requests/x',
  'javascript:alert(1)',
  '/app/unknown/x',
  '/app/assessments/x#note-y',
  '/app/requests/a/b',
  '/app/assessments/a3#note-n1',
  '/app/review/assessments/a3#note-n1',
  '/app/review/assessments/a3#',
  '/app/review/assessments/a3#overview',
  '/app/assessments/a3#your-response#participants',
  '/app/assessments/a3#YOUR-RESPONSE',
  '/app/review/assessments/',
  '/app/requests/r1#your-response',
  '/app/review/questionnaires/q5#participants',
  // Phase 17.1 (B2): the four new anchors stay assessment-page anchors, one at a time, in their own case.
  '/app/requests/r1#your-decisions',
  '/app/review/requests/r4#acceptance-round',
  '/app/questionnaires/Q2#peer-approval',
  '/app/assessments/a3#your-decisions#acceptance-round',
  '/app/review/assessments/a3#peer-approval#review-and-submit',
  '/app/assessments/a3#YOUR-DECISIONS',
  '/app/review/assessments/a3#review-and-submit-',
  '/app/review/assessments/a3#your-decision',
  '/app/assessments/a3#acceptance-rounds',
  // Phase 17.2 (D-18): the point anchor is a positive whole number, on an assessment page only, one anchor at a time.
  '/app/assessments/a3#point-x',
  '/app/assessments/a3#point-0',
  '/app/assessments/a3#point-01',
  '/app/assessments/a3#point-',
  '/app/assessments/a3#point--1',
  '/app/review/assessments/a3#point-1.5',
  '/app/review/assessments/a3#point-1#acceptance-round',
  '/app/review/assessments/a3#POINT-1',
  '/app/review/assessments/a3#point-1234567890',
  '/app/requests/r1#point-1',
  '/app/review/questionnaires/q5#point-1',
] as const;

const ACCEPTED_DESTINATIONS = [
  '/app/requests/r1',
  '/app/questionnaires/Q2',
  '/app/assessments/a3',
  '/app/review/requests/r4',
  '/app/review/questionnaires/q5',
  '/app/requests/r1#note-n1',
  '/app/review/requests/r4#note-N9',
  '/app/assessments/a3#your-response',
  '/app/review/assessments/a3#your-response',
  '/app/review/assessments/a3#participants',
  // Phase 17.1 (D-54; B2): the decider's and the analyst's acceptance anchors, on both page prefixes.
  '/app/assessments/a3#your-decisions',
  '/app/review/assessments/a3#your-decisions',
  '/app/assessments/a3#acceptance-round',
  '/app/review/assessments/a3#acceptance-round',
  '/app/assessments/a3#peer-approval',
  '/app/review/assessments/a3#peer-approval',
  '/app/assessments/a3#review-and-submit',
  '/app/review/assessments/a3#review-and-submit',
  // Phase 17.2 (D-18): a contest point on either page prefix.
  '/app/assessments/a3#point-1',
  '/app/review/assessments/a3#point-1',
  '/app/assessments/a3#point-123456789',
] as const;

/** Phase 17.1 (17.1-UI-SPEC §10): each acceptance kind with a destination Strapi serves for it. */
const ACCEPTANCE_KIND_DESTINATIONS = [
  ['acceptance-requested', '/app/assessments/a3#your-decisions'],
  ['acceptance-requested', '/app/review/assessments/a3#your-decisions'],
  ['decision-voided', '/app/assessments/a3#your-decisions'],
  ['executive-approval-requested', '/app/assessments/a3#your-decisions'],
  ['decision-recorded', '/app/review/assessments/a3#acceptance-round'],
  ['acceptance-round-recalled', '/app/assessments/a3'],
  ['peer-approval-requested', '/app/review/assessments/a3#peer-approval'],
  ['peer-approval-given', '/app/review/assessments/a3#review-and-submit'],
] as const;

/** Phase 17.2 (17.2-UI-SPEC §10): each contest kind with a destination Strapi serves for it. */
const CONTEST_KIND_DESTINATIONS = [
  ['contest-point-raised', '/app/review/assessments/a3#point-1'],
  ['contest-point-answered', '/app/assessments/a3#point-1'],
  ['contest-point-replied', '/app/assessments/a3#point-12'],
  ['contest-point-replied', '/app/review/assessments/a3#point-12'],
  ['assessment-returned', '/app/review/assessments/a3#review-and-submit'],
  ['assessment-returned', '/app/assessments/a3#acceptance-round'],
] as const;

/** Phase 17 (17-UI-SPEC §12; decision 10): the response kinds' destination shapes. */
const RESPONSE_DESTINATIONS = ['/app/assessments/a3#your-response', '/app/review/assessments/a3#your-response', '/app/review/assessments/a3#participants'] as const;

describe('notifications service: the list and the mark (D-03, D-17, D-19)', () => {
  it('lists the caller’s own notifications through the generated path with the closed query and returns the parsed page', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ data: { data: [item], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'unread', page: 1, pageSize: 10 })).resolves.toEqual({
      data: { items: [item], pagination, unread: 1, asOf },
      error: null,
    });
    expect(get).toHaveBeenCalledWith('/v1/notifications', { params: { query: { view: 'unread', page: 1, pageSize: 10 } } });
  });

  it('exposes the closed views and page sizes the contract publishes', () => {
    expect(NOTIFICATION_VIEWS).toEqual(['all', 'unread']);
    expect(NOTIFICATION_PAGE_SIZES).toEqual([10, 25, 50]);
  });

  it.each(REFUSED_DESTINATIONS)('refuses a list whose destination is %s, never an outside or unknown link', async (destination) => {
    expect(isInAppNotificationDestination(destination)).toBe(false);
    useMockClient();
    get.mockResolvedValueOnce({ data: { data: [{ ...item, destination }], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({
      data: null,
      error: { kind: 'response-contract-mismatch', operation: 'notifications.listNotifications' },
    });
  });

  it.each(ACCEPTED_DESTINATIONS)('accepts the in-app destination %s', (destination) => {
    expect(isInAppNotificationDestination(destination)).toBe(true);
  });

  it('refuses an id that is too long, empty or not alphanumeric, and a note anchor anywhere but a request page', () => {
    expect(isInAppNotificationDestination(`/app/requests/${'a'.repeat(255)}`)).toBe(true);
    expect(isInAppNotificationDestination(`/app/requests/${'a'.repeat(256)}`)).toBe(false);
    expect(isInAppNotificationDestination('/app/requests/')).toBe(false);
    expect(isInAppNotificationDestination('/app/requests/a%2Fb')).toBe(false);
    expect(isInAppNotificationDestination('/app/questionnaires/q1#note-n1')).toBe(false);
    expect(isInAppNotificationDestination('/app/review/questionnaires/q1#note-n1')).toBe(false);
    expect(isInAppNotificationDestination('/app/requests/r1#note-')).toBe(false);
    expect(isInAppNotificationDestination(42)).toBe(false);
  });

  it.each(RESPONSE_DESTINATIONS)('lists a response notification whose destination is %s', async (destination) => {
    useMockClient();
    const response = { ...item, kind: 'response-requested', destination };
    get.mockResolvedValueOnce({ data: { data: [response], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toEqual({
      data: { items: [response], pagination, unread: 1, asOf },
      error: null,
    });
  });

  it('accepts the two response kinds the contract publishes and still refuses an unknown kind (D-57)', async () => {
    expect(NOTIFICATION_KINDS).toEqual([
      'request-assigned', 'questionnaire-released', 'questionnaire-submitted', 'assessment-released', 'note-added', 'response-requested', 'response-submitted',
      'acceptance-requested', 'decision-voided', 'executive-approval-requested', 'decision-recorded', 'acceptance-round-recalled',
      'peer-approval-requested', 'peer-approval-given',
      'contest-point-raised', 'contest-point-answered', 'contest-point-replied', 'assessment-returned',
      // Phase 20 (D-25; 20-UI-SPEC §13).
      'treatment-due-soon', 'treatment-overdue', 'treatment-overdue-escalated', 'decision-waiting', 'decision-review-due',
      'assessment-review-due', 'treatment-assigned', 'decision-review-not-confirmed',
    ]);
    useMockClient();
    const submitted = { ...item, kind: 'response-submitted', destination: '/app/review/assessments/a3#participants' };
    get.mockResolvedValueOnce({ data: { data: [submitted], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({ data: { items: [submitted] }, error: null });
    get.mockResolvedValueOnce({ data: { data: [{ ...item, kind: 'response-received' }], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({
      data: null,
      error: { kind: 'response-contract-mismatch', operation: 'notifications.listNotifications' },
    });
  });

  it('gives every kind an icon, the response kinds 17-UI-SPEC §12’s', () => {
    for (const kind of NOTIFICATION_KINDS) expect(NOTIFICATION_KIND_ICONS[kind], kind).toBeDefined();
    expect(NOTIFICATION_KIND_ICONS['response-requested']).toBe(MessageSquareReply);
    expect(NOTIFICATION_KIND_ICONS['response-submitted']).toBe(Inbox);
  });

  it('gives each acceptance kind the icon 17.1-UI-SPEC §10 names', () => {
    expect(NOTIFICATION_KIND_ICONS['acceptance-requested']).toBe(Gavel);
    expect(NOTIFICATION_KIND_ICONS['decision-voided']).toBe(RotateCcw);
    expect(NOTIFICATION_KIND_ICONS['executive-approval-requested']).toBe(Stamp);
    expect(NOTIFICATION_KIND_ICONS['decision-recorded']).toBe(ListChecks);
    expect(NOTIFICATION_KIND_ICONS['acceptance-round-recalled']).toBe(CornerUpLeft);
    expect(NOTIFICATION_KIND_ICONS['assessment-released']).toBe(ShieldCheck);
    expect(NOTIFICATION_KIND_ICONS['peer-approval-requested']).toBe(UserRoundSearch);
    expect(NOTIFICATION_KIND_ICONS['peer-approval-given']).toBe(UsersRound);
  });

  it.each(ACCEPTANCE_KIND_DESTINATIONS)('lists a %s notification whose destination is %s (Phase 17.1 D-54)', async (kind, destination) => {
    useMockClient();
    const notification = { ...item, kind, destination };
    get.mockResolvedValueOnce({ data: { data: [notification], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toEqual({
      data: { items: [notification], pagination, unread: 1, asOf },
      error: null,
    });
  });

  it('refuses an acceptance kind spelled otherwise, and an acceptance anchor off the assessment page', async () => {
    for (const kind of ['acceptance-request', 'decision-void', 'EXECUTIVE-APPROVAL-REQUESTED', 'peer-approval']) {
      useMockClient();
      get.mockResolvedValueOnce({ data: { data: [{ ...item, kind }], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
      await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({
        data: null,
        error: { kind: 'response-contract-mismatch', operation: 'notifications.listNotifications' },
      });
    }
  });

  it('gives each contest kind the icon 17.2-UI-SPEC §10 names', () => {
    expect(NOTIFICATION_KIND_ICONS['contest-point-raised']).toBe(MessageSquareWarning);
    expect(NOTIFICATION_KIND_ICONS['contest-point-answered']).toBe(MessageSquareQuote);
    expect(NOTIFICATION_KIND_ICONS['contest-point-replied']).toBe(MessagesSquare);
    expect(NOTIFICATION_KIND_ICONS['assessment-returned']).toBe(CornerDownLeft);
  });

  it.each(CONTEST_KIND_DESTINATIONS)('lists a %s notification whose destination is %s (Phase 17.2 D-17, D-18)', async (kind, destination) => {
    useMockClient();
    const notification = { ...item, kind, destination };
    get.mockResolvedValueOnce({ data: { data: [notification], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toEqual({
      data: { items: [notification], pagination, unread: 1, asOf },
      error: null,
    });
  });

  it('refuses a contest kind spelled otherwise, and a contest notification whose point anchor is not a number', async () => {
    for (const notification of [
      { ...item, kind: 'contest-point-raise', destination: '/app/review/assessments/a3#point-1' },
      { ...item, kind: 'assessment-sent-back', destination: '/app/review/assessments/a3#review-and-submit' },
      { ...item, kind: 'contest-point-raised', destination: '/app/review/assessments/a3#point-x' },
    ]) {
      useMockClient();
      get.mockResolvedValueOnce({ data: { data: [notification], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
      await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({
        data: null,
        error: { kind: 'response-contract-mismatch', operation: 'notifications.listNotifications' },
      });
    }
  });

  it('refuses a list item the contract does not declare, closed against any other key', async () => {
    useMockClient();
    get.mockResolvedValueOnce({ data: { data: [{ ...item, recipient: 'u-jane' }], meta: { pagination, unread: 1, asOf } }, response: { status: 200 } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({ data: null, error: { kind: 'response-contract-mismatch' } });
  });

  it.each([
    ['ids', { ids: ['k2v7q9x4m1n8p3r6s5t0w2y4'], read: true }, { changed: 1, markedAt: null, unread: 0, asOf }],
    ['all', { all: true, asOf }, { changed: 3, markedAt: '2026-10-24T06:00:01.000Z', unread: 0, asOf }],
    ['undo', { undo: true, markedAt: '2026-10-24T06:00:01.000Z' }, { changed: 3, markedAt: null, unread: 3, asOf }],
  ] as const)('marks by the %s form with the published body and returns the parsed result', async (_form, input, result) => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: result }, response: { status: 200 } });
    await expect(service.markNotifications(input)).resolves.toEqual({ data: result, error: null });
    expect(post).toHaveBeenCalledWith('/v1/notifications/read', { body: { data: input } });
  });

  it('refuses a mark result the contract does not declare', async () => {
    useMockClient();
    post.mockResolvedValueOnce({ data: { data: { changed: 1, markedAt: null, unread: 0, asOf, ids: ['x'] } }, response: { status: 200 } });
    await expect(service.markNotifications({ ids: ['x'], read: true })).resolves.toMatchObject({
      data: null,
      error: { kind: 'response-contract-mismatch', operation: 'notifications.markNotifications' },
    });
  });

  it.each([403, 404] as const)('maps a %s refusal to the transport error with that status', async (status) => {
    useMockClient();
    post.mockResolvedValueOnce({ data: undefined, error: { error: { status } }, response: { status } });
    await expect(service.markNotifications({ ids: ['x'], read: true })).resolves.toMatchObject({ data: null, error: { status } });
    get.mockResolvedValueOnce({ data: undefined, error: { error: { status } }, response: { status } });
    await expect(service.listNotifications({ view: 'all', page: 1, pageSize: 25 })).resolves.toMatchObject({ data: null, error: { status } });
  });

  it('registers the list and mark parsers for the contract parity guard', () => {
    expect(service.responseParserModule.parsers.map((entry) => [entry.label, entry.component])).toEqual([
      ['notifications.listNotifications', 'NotificationListResponse'],
      ['notifications.getNotificationSummary', 'NotificationSummaryResponse'],
      ['notifications.markNotifications', 'NotificationMarkResponse'],
    ]);
  });
});
