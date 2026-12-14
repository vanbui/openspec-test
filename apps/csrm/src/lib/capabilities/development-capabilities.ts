import 'server-only';
import type { Capability, CapabilityAdapter } from './capability-adapter';
import type { DevelopmentRole } from '@/lib/auth/session-adapter';

/*
 * Phase 19 (19-11): each export is held exactly as Strapi grants it. The Requestor birthright's exports (My requests,
 * My questionnaires, My risk assessments and the released assessment, granted to role.requestor) are every person's,
 * because the birthright is; the analyst exports are role.security_analyst's alone. The four reference-list exports
 * (19-15) are held as Strapi grants the Administration Functions: by the Security Analyst fixtures and, from 22-18, the Admin.
 *
 * Phase 19.1 (D-37): notification:read is every development role's, because Strapi grants the Notifications Function
 * to role.requestor and role.security_analyst. The map has no agent role (G-1). Phase 20 (20-18; D-20): my-risks:read
 * is every development role's too, through the Requestor birthright Strapi grants My risks and treatments by.
 */
const requestorGrants: readonly Capability[] = ['assessment-request:create','assessment-request:read','my-requests:export','my-questionnaires:export','my-risk-assessments:export','released-assessment:export','notification:read','my-risks:read'];
const securityAnalystGrants: readonly Capability[] = [...requestorGrants,'assessment:review','risk:manage','reference-data:read','risk-register:export','reports:export','assessment-requests:export','questionnaires:export','risk-assessments:export','alerts:export','risk-types:export','controls:export','information-systems:export','information-assets:export'];
const adminGrants: readonly Capability[] = [...requestorGrants,'reference-data:read','reference-data:manage','configuration:manage','access-review:read','risk-types:export','controls:export','information-systems:export','information-assets:export'];
const grants: Record<DevelopmentRole, readonly Capability[]> = {
  Requestor: requestorGrants,
  'Secondary Requestor': requestorGrants,
  'Security Analyst': securityAnalystGrants,
  // D-31: the second human Security Analyst holds exactly the Security Analyst grants.
  'Second Security Analyst': securityAnalystGrants,
  // D-67: the first-line risk owner holds no explicit role, so exactly the Requestor birthright's grants.
  'Payroll Manager': requestorGrants,
  // D-61: the executive approver holds no explicit role either; acting as one is a per-risk naming Strapi checks.
  'Chief Operating Officer': requestorGrants,
  // D-26, D-05, D-24 (22-18): the Admin holds the Requestor birthright's grants, the four Phase 22 capabilities and the
  // reference-list exports Strapi grants role.admin, and no analyst grant.
  Admin: adminGrants,
};
export class DevelopmentCapabilityAdapter implements CapabilityAdapter { constructor(private readonly role: DevelopmentRole) {} async granted() { return new Set<Capability>(grants[this.role]); } }
