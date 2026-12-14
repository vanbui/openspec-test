import { describe, expect, it } from 'vitest';

import { vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { DevelopmentCapabilityAdapter } from './development-capabilities';

/*
 * Phase 19 (19-11): the Requestor birthright's exports (My requests, My questionnaires, My risk assessments and the
 * released assessment) are every person's, as Strapi grants them to role.requestor; the analyst exports are the two
 * Security Analyst fixtures' only.
 */
const requestorCapabilities = [
  'assessment-request:create',
  'assessment-request:read',
  'my-requests:export',
  'my-questionnaires:export',
  'my-risk-assessments:export',
  'released-assessment:export',
  // Phase 19.1 (D-37): the header's notification control, as Strapi grants the Notifications Function to role.requestor.
  'notification:read',
  // Phase 20 (20-18; D-20): My risks and treatments, the Requestor birthright's.
  'my-risks:read',
];

describe('development capability projection', () => {
  it('keeps Requestor navigation limited to request capabilities and the birthright exports', async () => {
    const granted = await new DevelopmentCapabilityAdapter('Requestor').granted();

    expect(granted).toEqual(new Set(requestorCapabilities));
    for (const analystExport of ['assessment-requests:export', 'questionnaires:export', 'risk-assessments:export', 'alerts:export', 'risk-types:export', 'controls:export', 'information-systems:export', 'information-assets:export']) {
      expect(granted.has(analystExport as never), analystExport).toBe(false);
    }
    expect(granted.has('assessment:review')).toBe(false);
    expect(granted.has('risk:manage')).toBe(false);
    expect(granted.has('risk-register:export')).toBe(false);
    expect(granted.has('reports:export')).toBe(false);
  });

  it('withholds the register export from the Secondary Requestor (19-06), who holds the Requestor birthright exports (19-11)', async () => {
    const granted = await new DevelopmentCapabilityAdapter('Secondary Requestor').granted();

    expect(granted.has('risk-register:export')).toBe(false);
    expect(granted).toEqual(new Set(requestorCapabilities));
  });

  it('projects all shell capabilities for a Security Analyst fixture', async () => {
    const granted = await new DevelopmentCapabilityAdapter('Security Analyst').granted();

    expect(granted).toEqual(new Set([
      'assessment-request:create',
      'assessment-request:read',
      'assessment:review',
      'risk:manage',
      'reference-data:read',
      'risk-register:export',
      'reports:export',
      'assessment-requests:export',
      'my-requests:export',
      'questionnaires:export',
      'my-questionnaires:export',
      'risk-assessments:export',
      'my-risk-assessments:export',
      'alerts:export',
      'released-assessment:export',
      // 19-15 (D-33): the reference-list exports, as Strapi grants the Administration Functions.
      'risk-types:export',
      'controls:export',
      'information-systems:export',
      'information-assets:export',
      // Phase 19.1 (D-37): the header's notification control, as Strapi grants role.security_analyst.
      'notification:read',
      // Phase 20 (20-18; D-20): My risks and treatments.
      'my-risks:read',
    ]));
  });

  /*
   * Phase 19.1 (D-37; G-1): every development role is a person, and Strapi grants the Notifications Function to both
   * role.requestor and role.security_analyst, so all four hold notification:read. The map has no agent role: the
   * Security Analyst Agent's effective access withholds the notification operations, so it never holds the capability.
   */
  it.each(['Requestor', 'Secondary Requestor', 'Security Analyst', 'Second Security Analyst'] as const)('grants notification:read to the %s', async (role) => {
    const granted = await new DevelopmentCapabilityAdapter(role).granted();

    expect(granted.has('notification:read')).toBe(true);
  });

  /* Phase 20 (20-18; D-20): every development role is a person who may hold a part on a risk. */
  it.each(['Requestor', 'Secondary Requestor', 'Security Analyst', 'Second Security Analyst', 'Payroll Manager', 'Chief Operating Officer', 'Admin'] as const)('grants my-risks:read to the %s', async (role) => {
    expect((await new DevelopmentCapabilityAdapter(role).granted()).has('my-risks:read')).toBe(true);
  });

  /*
   * Phase 22 (22-18; D-24, D-05, D-06): the Admin holds the Requestor birthright's grants, the four Phase 22 capabilities and
   * the reference-list exports Strapi grants role.admin, and no analyst grant.
   */
  it('projects the Requestor capabilities, the four Phase 22 capabilities and the reference exports for the Admin fixture', async () => {
    const granted = await new DevelopmentCapabilityAdapter('Admin').granted();

    expect(granted).toEqual(new Set([
      ...await new DevelopmentCapabilityAdapter('Requestor').granted(),
      'reference-data:read',
      'reference-data:manage',
      'configuration:manage',
      'access-review:read',
      'risk-types:export',
      'controls:export',
      'information-systems:export',
      'information-assets:export',
    ]));
    for (const capability of ['assessment:review', 'risk:manage', 'reports:export', 'risk-register:export', 'alerts:export'] as const) expect(granted.has(capability), capability).toBe(false);
  });

  it('gives the Security Analyst fixtures reference-data:read and none of the Admin capabilities (D-06)', async () => {
    for (const role of ['Security Analyst', 'Second Security Analyst'] as const) {
      const granted = await new DevelopmentCapabilityAdapter(role).granted();
      expect(granted.has('reference-data:read'), role).toBe(true);
      for (const capability of ['reference-data:manage', 'configuration:manage', 'access-review:read'] as const) expect(granted.has(capability), `${role} ${capability}`).toBe(false);
    }
  });

  it('projects the same shell capabilities for the Second Security Analyst fixture (D-31)', async () => {
    const granted = await new DevelopmentCapabilityAdapter('Second Security Analyst').granted();

    expect(granted).toEqual(await new DevelopmentCapabilityAdapter('Security Analyst').granted());
  });
});
