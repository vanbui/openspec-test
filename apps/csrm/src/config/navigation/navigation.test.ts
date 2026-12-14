import {
  AlarmClockIcon,
  BellIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  DatabaseIcon,
  FileChartColumnIcon,
  FilePlus2Icon,
  FileTextIcon,
  HouseIcon,
  InboxIcon,
  LayersIcon,
  ListTreeIcon,
  ScrollTextIcon,
  ServerIcon,
  Settings2Icon,
  Share2Icon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  Table2Icon,
  UserCogIcon,
  UserRoundCheckIcon,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { administrationConfig, administrationKinds } from '@/features/administration/administration-config';
import type { Capability } from '@/lib/capabilities/capability-adapter';

import {
  activeNavigationHref,
  adminNavigationProfile,
  analystNavigationProfile,
  navigationCountMeaning,
  navigationProfileFor,
  profileItems,
  requestorNavigationProfile,
  sectionNavigationCount,
  type NavigationProfile,
} from './navigation';
import { pageHeadings, routeTitle } from './page-headings';

const requestorGranted = new Set<Capability>(['assessment-request:create', 'assessment-request:read']);
const analystGranted = new Set<Capability>([
  'assessment-request:create',
  'assessment-request:read',
  'assessment:review',
  'risk:manage',
  'reference-data:read',
]);
/* The Admin's development grants (22-17, 22-18): the Requestor's, the four Phase 22 capabilities and the list exports. */
const adminGranted = new Set<Capability>([
  'assessment-request:create',
  'assessment-request:read',
  'my-risks:read',
  'reference-data:read',
  'reference-data:manage',
  'configuration:manage',
  'access-review:read',
  'risk-types:export',
]);

/*
 * D-09, UI-SPEC §2.1 (UAT-002): a sidebar label is the level-one heading of the page it opens, so a
 * person who clicks "Requests" lands on "Requests". The expected headings are the contract's own
 * table, written out here, not read back from the module under test.
 */
const contractHeadings = new Map<string, string>([
  ['/app', 'Home'],
  ['/app/requests', 'My requests'],
  ['/app/questionnaires', 'My questionnaires'],
  ['/app/assessments', 'My risk assessments'],
  ['/app/requests/new', 'New request'],
  ['/app/review/assigned', 'Assigned to me'],
  ['/app/review/requests', 'Requests'],
  ['/app/review/questionnaires', 'Questionnaires'],
  ['/app/review/assessments', 'Risk assessments'],
  ['/app/risks', 'Risk register'],
  ['/app/alerts', 'Alerts'],
  ['/app/reports', 'Reports'],
  ['/app/admin/risk-types', 'Risk Types'],
  ['/app/admin/controls', 'Controls'],
  ['/app/admin/information-systems', 'Information Systems'],
  ['/app/admin/information-assets', 'Information Assets'],
  // Phase 20 (20-UI-SPEC §2.1, §9.1).
  ['/app/my-risks', 'My risks and treatments'],
]);

/** A profile as [section label, [item label, href, capability, icon][]] rows, for comparing with the contract. */
function outline(profile: NavigationProfile) {
  return profile.sections.map((section) => ({
    id: section.id,
    label: section.label,
    collapsible: section.collapsible ?? null,
    items: section.items.map((item) => [item.label, item.href, item.capability, item.icon]),
  }));
}

describe('page headings (D-09, UI-SPEC §2.1)', () => {
  it('holds one heading per navigation destination, in the contract’s casing', () => {
    expect(pageHeadings).toEqual({
      home: 'Home',
      myRequests: 'My requests',
      newRequest: 'New request',
      myQuestionnaires: 'My questionnaires',
      myRiskAssessments: 'My risk assessments',
      assignedToMe: 'Assigned to me',
      reviewRequests: 'Requests',
      reviewQuestionnaires: 'Questionnaires',
      reviewAssessments: 'Risk assessments',
      riskRegister: 'Risk register',
      alerts: 'Alerts',
      reports: 'Reports',
      // Phase 19.1 (D-27): the Notifications page's heading; the page is not a sidebar item.
      notifications: 'Notifications',
      // Phase 20 (20-18; D-20): My risks and treatments; 20-19 adds its sidebar item.
      myRisks: 'My risks and treatments',
    });
  });

  it('titles a route "{heading} | IdamBox CSRM"', () => {
    expect(routeTitle('My requests')).toBe('My requests | IdamBox CSRM');
    expect(routeTitle(pageHeadings.riskRegister)).toBe('Risk register | IdamBox CSRM');
  });
});

describe('navigation profiles (D-06 to D-08, UI-SPEC §1.1)', () => {
  it('chooses the Security Analyst profile for assessment:review, otherwise the Requestor profile', () => {
    expect(navigationProfileFor(analystGranted)).toBe(analystNavigationProfile);
    expect(navigationProfileFor(new Set<Capability>(['assessment:review']))).toBe(analystNavigationProfile);
    expect(navigationProfileFor(requestorGranted)).toBe(requestorNavigationProfile);
    expect(navigationProfileFor(new Set<Capability>(['assessment-request:read', 'risk:manage', 'reference-data:read']))).toBe(requestorNavigationProfile);
    expect(navigationProfileFor(new Set<Capability>())).toBe(requestorNavigationProfile);
  });

  it('gives the Requestor the New request primary action, then Home, then My work', () => {
    const profile = navigationProfileFor(requestorGranted);

    expect(profile.primaryAction).toEqual({
      href: '/app/requests/new',
      label: 'New request',
      capability: 'assessment-request:create',
      icon: FilePlus2Icon,
    });
    expect(outline(profile)).toEqual([
      { id: 'top', label: null, collapsible: null, items: [['Home', '/app', 'assessment-request:read', HouseIcon]] },
      {
        id: 'my-work',
        label: 'My work',
        collapsible: null,
        items: [
          ['My requests', '/app/requests', 'assessment-request:read', FileTextIcon],
          ['My questionnaires', '/app/questionnaires', 'assessment-request:read', ClipboardListIcon],
          ['My risk assessments', '/app/assessments', 'assessment-request:read', ShieldCheckIcon],
          // Phase 20 (20-18, 20-19; D-20; pilot amendment 13): the viewer's risks and treatments, an icon the shell already loads.
          ['My risks and treatments', '/app/my-risks', 'my-risks:read', ClipboardCheckIcon],
        ],
      },
    ]);
  });

  it('gives the Security Analyst Home, Assessment work, Oversight, Reference data, then a collapsed My own work', () => {
    const profile = navigationProfileFor(analystGranted);

    expect(profile.primaryAction).toBeUndefined();
    expect(outline(profile)).toEqual([
      { id: 'top', label: null, collapsible: null, items: [['Home', '/app', 'assessment-request:read', HouseIcon]] },
      {
        id: 'assessment-work',
        label: 'Assessment work',
        collapsible: null,
        items: [
          // D-14 (13-UI-SPEC §1): the work the viewer holds comes first, then the team's pick-up pool.
          ['Assigned to me', '/app/review/assigned', 'assessment:review', UserRoundCheckIcon],
          ['Requests', '/app/review/requests', 'assessment:review', InboxIcon],
          ['Questionnaires', '/app/review/questionnaires', 'assessment:review', ClipboardCheckIcon],
          ['Risk assessments', '/app/review/assessments', 'assessment:review', ShieldAlertIcon],
        ],
      },
      {
        id: 'oversight',
        label: 'Oversight',
        collapsible: null,
        items: [
          ['Risk register', '/app/risks', 'risk:manage', Table2Icon],
          ['Alerts', '/app/alerts', 'assessment:review', AlarmClockIcon],
          ['Reports', '/app/reports', 'assessment:review', FileChartColumnIcon],
        ],
      },
      {
        id: 'reference-data',
        label: 'Reference data',
        collapsible: null,
        items: [
          ['Risk Types', '/app/admin/risk-types', 'reference-data:read', LayersIcon],
          ['Controls', '/app/admin/controls', 'reference-data:read', SlidersHorizontalIcon],
          ['Information Systems', '/app/admin/information-systems', 'reference-data:read', ServerIcon],
          ['Information Assets', '/app/admin/information-assets', 'reference-data:read', DatabaseIcon],
        ],
      },
      {
        id: 'own-requests',
        // Phase 20 (20-19; UI-D10): `My own requests` became `My own work`, holding the analyst's risks and treatments too.
        label: 'My own work',
        collapsible: { defaultCollapsed: true },
        items: [
          ['My requests', '/app/requests', 'assessment-request:read', FileTextIcon],
          ['New request', '/app/requests/new', 'assessment-request:create', FilePlus2Icon],
          // 17 D-28: My risk assessments is every actor's, analysts included.
          ['My risk assessments', '/app/assessments', 'assessment-request:read', ShieldCheckIcon],
          ['My risks and treatments', '/app/my-risks', 'my-risks:read', ClipboardCheckIcon],
        ],
      },
    ]);
  });

  it('puts no personal item above the analyst’s review work (ROADMAP success criterion 1)', () => {
    const labels = analystNavigationProfile.sections.map((section) => section.label);
    const ownIndex = labels.indexOf('My own work');
    expect(ownIndex).toBe(labels.length - 1);
    expect(labels.indexOf('Assessment work')).toBeLessThan(ownIndex);
    const beforeReview = analystNavigationProfile.sections.slice(0, labels.indexOf('Assessment work')).flatMap((section) => section.items);
    expect(beforeReview.map((item) => item.label)).toEqual(['Home']);
  });

  /*
   * Phase 19.1 (UI-D1; pilot ruling 2026-10-18): the bell belongs to the header's notification control, so the Alerts
   * item, a derived due or overdue signal, takes the alarm clock, and no navigation item shows a bell.
   */
  it('gives Alerts the alarm clock and no navigation item the bell (UI-D1)', () => {
    const alerts = profileItems(navigationProfileFor(analystGranted)).find((item) => item.href === '/app/alerts');
    expect(alerts?.icon).toBe(AlarmClockIcon);
    for (const profile of [requestorNavigationProfile, analystNavigationProfile]) {
      for (const item of profileItems(profile)) expect(item.icon, item.label).not.toBe(BellIcon);
      if (profile.primaryAction) expect(profile.primaryAction.icon).not.toBe(BellIcon);
    }
  });

  it('holds no analyst item in the Requestor profile (T-11-18)', () => {
    const capabilities = new Set(profileItems(requestorNavigationProfile).map((item) => item.capability));
    // Phase 20 (20-19; D-20): my-risks:read is the Requestor birthright's, not an analyst capability.
    expect([...capabilities].sort()).toEqual(['assessment-request:read', 'my-risks:read']);
    expect(requestorNavigationProfile.primaryAction?.capability).toBe('assessment-request:create');
  });

  it('gives every actor Home, so no navigation is empty', () => {
    for (const profile of [requestorNavigationProfile, analystNavigationProfile]) {
      expect(profile.sections[0]).toMatchObject({ id: 'top', label: null });
      expect(profile.sections[0].items.map((item) => item.href)).toEqual(['/app']);
    }
  });

  it('lists every item of every section, collapsed ones included, for the current-item rule', () => {
    expect(profileItems(analystNavigationProfile).map((item) => item.href)).toEqual([
      '/app',
      '/app/review/assigned',
      '/app/review/requests',
      '/app/review/questionnaires',
      '/app/review/assessments',
      '/app/risks',
      '/app/alerts',
      '/app/reports',
      '/app/admin/risk-types',
      '/app/admin/controls',
      '/app/admin/information-systems',
      '/app/admin/information-assets',
      '/app/requests',
      '/app/requests/new',
      '/app/assessments',
      '/app/my-risks',
    ]);
    // The primary action is not a navigation item, so it never competes for the current item (UI-D43).
    expect(profileItems(requestorNavigationProfile).map((item) => item.href)).toEqual([
      '/app',
      '/app/requests',
      '/app/questionnaires',
      '/app/assessments',
      '/app/my-risks',
    ]);
  });
});

/*
 * Phase 22 (22-18; D-24; 22-UI-SPEC §1.1; UI-D1, UI-D2; D-W3): the Admin's profile is the Requestor's plus Reference data
 * and Administration; a person holding both roles gets the analyst profile plus Administration, with Reference data once.
 */
describe('the Admin profile (D-24, 22-UI-SPEC §1.1)', () => {
  const referenceData = {
    id: 'reference-data',
    label: 'Reference data',
    collapsible: null,
    items: [
      ['Risk Types', '/app/admin/risk-types', 'reference-data:read', LayersIcon],
      ['Controls', '/app/admin/controls', 'reference-data:read', SlidersHorizontalIcon],
      ['Information Systems', '/app/admin/information-systems', 'reference-data:read', ServerIcon],
      ['Information Assets', '/app/admin/information-assets', 'reference-data:read', DatabaseIcon],
    ],
  };
  const administration = {
    id: 'administration',
    label: 'Administration',
    collapsible: null,
    items: [
      ['Configuration', '/app/admin/configuration', 'configuration:manage', Settings2Icon],
      ['Divisions and units', '/app/admin/divisions', 'configuration:manage', ListTreeIcon],
      ['Shared views', '/app/admin/shared-views', 'configuration:manage', Share2Icon],
      ['Role holders', '/app/admin/role-holders', 'access-review:read', UserCogIcon],
      ['Change log', '/app/admin/change-log', 'access-review:read', ScrollTextIcon],
    ],
  };

  it('gives the Admin the Requestor profile, then Reference data and Administration', () => {
    const profile = navigationProfileFor(adminGranted);

    expect(profile).toBe(adminNavigationProfile);
    expect(profile.primaryAction).toBe(requestorNavigationProfile.primaryAction);
    expect(outline(profile)).toEqual([...outline(requestorNavigationProfile), referenceData, administration]);
  });

  it('names no analyst route in the Admin profile (D-W3)', () => {
    for (const item of profileItems(adminNavigationProfile)) {
      expect(item.href, item.label).not.toMatch(/^\/app\/(reports|alerts|risks|review)(\/|$)/);
      expect(['assessment:review', 'risk:manage'], item.label).not.toContain(item.capability);
    }
  });

  it('gives a person holding both roles the analyst profile plus Administration, with Reference data once', () => {
    const profile = navigationProfileFor(new Set<Capability>([...analystGranted, ...adminGranted]));
    const analyst = outline(analystNavigationProfile);
    const referenceIndex = analyst.findIndex((section) => section.id === 'reference-data');

    // Administration follows Reference data; the analyst's own work stays last and collapsed (D-08).
    expect(outline(profile)).toEqual([...analyst.slice(0, referenceIndex + 1), administration, ...analyst.slice(referenceIndex + 1)]);
    expect(profile.sections.filter((section) => section.label === 'Reference data')).toHaveLength(1);
    expect(navigationProfileFor(new Set<Capability>([...analystGranted, ...adminGranted]))).toBe(profile);
  });

  it('keeps the analyst profile, its Reference data on reference-data:read, for the analyst’s capabilities alone', () => {
    const profile = navigationProfileFor(analystGranted);
    expect(profile).toBe(analystNavigationProfile);
    expect(profile.sections.some((section) => section.id === 'administration')).toBe(false);
    expect(outline(profile).find((section) => section.id === 'reference-data')).toEqual(referenceData);
  });

  it('carries no count on a Reference data or Administration item', () => {
    for (const section of adminNavigationProfile.sections.filter((entry) => entry.id === 'reference-data' || entry.id === 'administration')) {
      for (const item of section.items) expect(item.count, item.label).toBeUndefined();
    }
  });
});

describe('the current item over a profile (D-06)', () => {
  it.each([
    ['/app/review/assigned', '/app/review/assigned'],
    ['/app/review/requests/abc', '/app/review/requests'],
    ['/app/review/assessments/assessment-9', '/app/review/assessments'],
    ['/app/requests/new', '/app/requests/new'],
    ['/app/requests/request-7/edit', '/app/requests'],
    ['/app/admin/controls/control-3', '/app/admin/controls'],
    ['/app', '/app'],
  ])('marks the analyst’s longest match on %s', (pathname, expected) => {
    expect(activeNavigationHref(pathname, profileItems(analystNavigationProfile))).toBe(expected);
  });

  it.each([
    ['/app/requests/new', '/app/requests'],
    ['/app/requests', '/app/requests'],
    ['/app/questionnaires/q-1', '/app/questionnaires'],
    ['/app/review/requests', null],
  ])('marks the Requestor’s longest match on %s', (pathname, expected) => {
    expect(activeNavigationHref(pathname, profileItems(requestorNavigationProfile))).toBe(expected);
  });
});

describe('navigation labels equal their page headings (D-09)', () => {
  const profiles = [requestorNavigationProfile, analystNavigationProfile];
  const everyEntry = profiles.flatMap((profile) => [
    ...(profile.primaryAction ? [profile.primaryAction] : []),
    ...profileItems(profile),
  ]);

  it('labels every item and primary action with the heading of the page it opens', () => {
    for (const entry of everyEntry) {
      expect(contractHeadings.get(entry.href), `${entry.href} is a navigation destination`).toBeDefined();
      expect(entry.label, entry.href).toBe(contractHeadings.get(entry.href));
    }
    expect(new Set(everyEntry.map((entry) => entry.href))).toEqual(new Set(contractHeadings.keys()));
  });

  it('reads each label from the one heading its page renders', () => {
    const headings = new Set<string>(Object.values(pageHeadings));
    const adminHeadings = new Map<string, string>(administrationKinds.map((kind) => [administrationConfig[kind].listPath, administrationConfig[kind].pluralLabel]));

    for (const entry of everyEntry) {
      if (entry.href.startsWith('/app/admin/')) expect(entry.label, entry.href).toBe(adminHeadings.get(entry.href));
      else expect(headings.has(entry.label), `${entry.href} reads pageHeadings`).toBe(true);
    }
  });

  it('keeps every label a short fixed string on one line', () => {
    for (const entry of everyEntry) {
      expect(entry.label).not.toMatch(/\n/);
      expect(entry.label.length, entry.label).toBeLessThanOrEqual(24);
    }
    for (const section of profiles.flatMap((profile) => profile.sections)) {
      if (section.label) expect(section.label.length, section.label).toBeLessThanOrEqual(24);
    }
  });
});

/** Each item that carries a count, as [section id, href, count key], in profile order. */
function countedItems(profile: NavigationProfile) {
  return profile.sections.flatMap((section) => section.items
    .filter((item) => item.count !== undefined)
    .map((item) => [section.id, item.href, item.count]));
}

describe('navigation counts (D-10, UI-SPEC §1.3)', () => {
  it('counts the Requestor’s My requests (needs your action), My questionnaires (to answer) and My risk assessments (needs you) only', () => {
    expect(countedItems(requestorNavigationProfile)).toEqual([
      ['my-work', '/app/requests', 'myRequestsNeedingAction'],
      ['my-work', '/app/questionnaires', 'questionnairesToAnswer'],
      // Plan 17.1-16 (UI-D13; 17.1-UI-SPEC §11.2): the assessments waiting for the viewer, a response or a decision.
      ['my-work', '/app/assessments', 'myRiskAssessmentsAwaitingYou'],
      // Phase 20 (20-19; D-20): the treatments and reviews that need the viewer.
      ['my-work', '/app/my-risks', 'myRisksNeedingYou'],
    ]);
    expect(requestorNavigationProfile.primaryAction?.count).toBeUndefined();
  });

  /* Code review WD-03 (17.1-UI-SPEC §11.2; X-10): while its count shows, My risk assessments opens the list it counts. */
  it('opens My risk assessments at awaiting=me while its count shows, the only count with its own destination', () => {
    const counted = profileItems(requestorNavigationProfile).filter((item) => item.countHref !== undefined);
    expect(counted.map((item) => [item.href, item.count, item.countHref])).toEqual([
      ['/app/assessments', 'myRiskAssessmentsAwaitingYou', '/app/assessments?awaiting=me'],
      // Phase 20 (20-19; X-10): the count opens the needs-you list it equals.
      ['/app/my-risks', 'myRisksNeedingYou', '/app/my-risks?show=needs-you'],
    ]);
    expect(profileItems(analystNavigationProfile).filter((item) => item.countHref !== undefined).map((item) => [item.href, item.countHref])).toEqual([
      ['/app/assessments', '/app/assessments?awaiting=me'],
      ['/app/my-risks', '/app/my-risks?show=needs-you'],
    ]);
  });

  it('counts the analyst’s Assigned to me (need your action), Requests (waiting for pick-up), Alerts (overdue) and what needs them in My own work only', () => {
    // D-14 (13-UI-SPEC §1): what needs the viewer, and what waits for anyone to pick it up.
    expect(countedItems(analystNavigationProfile)).toEqual([
      ['assessment-work', '/app/review/assigned', 'assignedToMeNeedingAction'],
      ['assessment-work', '/app/review/requests', 'requestsWaitingForPickUp'],
      ['oversight', '/app/alerts', 'overdueAlerts'],
      ['own-requests', '/app/requests', 'myRequestsNeedingAction'],
      ['own-requests', '/app/assessments', 'myRiskAssessmentsAwaitingYou'],
      ['own-requests', '/app/my-risks', 'myRisksNeedingYou'],
    ]);
  });

  /*
   * A collapsed section's button shows the sum of its items' figures, named by its first counted item's meaning. Phase 20
   * (20-19; UI-D10): `My own work` sums the analyst's requests needing action, the assessments waiting for them and the
   * treatments and reviews needing them, and `need your action` is true of each; every other collapsible section counts one meaning.
   */
  it('gives each collapsible section’s counted items one meaning, so its collapsed button can show their sum', () => {
    const allowed: Readonly<Record<string, readonly string[]>> = { 'own-requests': ['myRequestsNeedingAction', 'myRiskAssessmentsAwaitingYou', 'myRisksNeedingYou'] };
    for (const profile of [requestorNavigationProfile, analystNavigationProfile]) {
      for (const section of profile.sections.filter((entry) => entry.collapsible)) {
        const keys = [...new Set(section.items.flatMap((item) => (item.count ? [item.count] : [])))];
        if (allowed[section.id]) expect(keys, section.id).toEqual(allowed[section.id]);
        else expect(keys.length, section.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('sums a section’s known figures once per key, and knows nothing when no figure is known', () => {
    const ownItems = analystNavigationProfile.sections.find((section) => section.id === 'own-requests')!.items;
    expect(sectionNavigationCount({ myRequestsNeedingAction: 2, overdueAlerts: 6 }, ownItems)).toBe(2);
    expect(sectionNavigationCount({ myRequestsNeedingAction: 0 }, ownItems)).toBe(0);
    expect(sectionNavigationCount({ overdueAlerts: 6 }, ownItems)).toBeUndefined();
    const twice = [{ count: 'overdueAlerts' as const }, { count: 'overdueAlerts' as const }, { count: 'requestsWaitingForPickUp' as const }, {}];
    expect(sectionNavigationCount({ overdueAlerts: 6, requestsWaitingForPickUp: 1 }, twice)).toBe(7);
  });

  it.each([
    ['myRequestsNeedingAction', 1, 'needs your action'],
    ['myRequestsNeedingAction', 3, 'need your action'],
    ['questionnairesToAnswer', 1, 'to answer'],
    ['questionnairesToAnswer', 2, 'to answer'],
    ['assignedToMeNeedingAction', 1, 'needs your action'],
    ['assignedToMeNeedingAction', 3, 'need your action'],
    ['requestsWaitingForPickUp', 1, 'waiting for pick-up'],
    ['requestsWaitingForPickUp', 4, 'waiting for pick-up'],
    ['overdueAlerts', 1, 'overdue'],
    ['overdueAlerts', 6, 'overdue'],
    ['myRiskAssessmentsAwaitingYou', 1, 'needs you'],
    ['myRiskAssessmentsAwaitingYou', 2, 'need you'],
    ['myRisksNeedingYou', 1, 'needs you'],
    ['myRisksNeedingYou', 2, 'need you'],
  ] as const)('says what %s counts at %i: "%s"', (key, count, meaning) => {
    expect(navigationCountMeaning(key, count)).toBe(meaning);
  });
});
