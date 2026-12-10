import type { Core } from "@strapi/strapi";

import { DEVELOPMENT_FIXTURE_SUBJECTS, developmentFixtureSubject } from "../keycloak/development-fixture-subjects";
import { csrmUatFixturesEnabled } from "./seed-plan";
import { seedRequestDetails } from "./seed-request-details";

const OWNER_EMAIL = "jane.doe@idambox.com";
const ANALYST_EMAIL = "bob.doe@idambox.com";
const NON_OWNER_EMAIL = "maya.requestor@idambox.com";
/**
 * D-31: a second human Security Analyst for development and E2E only, so a request can be handed to a colleague and
 * a colleague can follow the work. It has no Keycloak fixture subject (ADR 0004): the development identity header
 * names it by email, and the gate below keeps it out of every deployment but development and the UAT stacks (IDAMBOX_SEED_CSRM_UAT).
 */
export const SECOND_ANALYST_EMAIL = "sam.analyst@idambox.com";
/**
 * Phase 17 (D-67): a first-line risk owner who is not the Requestor, for development and E2E only. It holds no
 * explicit role (the Requestor birthright only) and, unlike Maya and Sam, has a fixed Keycloak subject with the
 * matching user in the local realm import (ADR 0004), so it is seeded with Jane's claimed-fixture logic.
 */
export const RISK_OWNER_PERSONA_EMAIL = "riley.chen@idambox.com";
const RISK_OWNER_PERSONA = {
  email: RISK_OWNER_PERSONA_EMAIL,
  username: "riley.chen",
  firstName: "Riley",
  lastName: "Chen",
  displayName: "Riley Chen",
  accountStatus: "active",
} as const;
/**
 * Phase 17.1 (D-61): an executive approver to sign in as, for development and E2E only, so the High and Critical
 * paths can be walked by a real person. Like Riley, it holds no explicit role (the Requestor birthright only): being
 * an executive approver is a per-risk naming Strapi checks, never a role. It has a fixed Keycloak subject with the
 * matching user in the local realm import (ADR 0004), so it is seeded with the same claimed-fixture logic.
 */
export const EXECUTIVE_APPROVER_PERSONA_EMAIL = "morgan.lee@idambox.com";
const EXECUTIVE_APPROVER_PERSONA = {
  email: EXECUTIVE_APPROVER_PERSONA_EMAIL,
  username: "morgan.lee",
  firstName: "Morgan",
  lastName: "Lee",
  displayName: "Morgan Lee",
  accountStatus: "active",
} as const;
/**
 * Phase 22 (D-26): the Admin to sign in as, for development and E2E only, so the reference data and configuration can
 * be maintained by a real person. It holds the Admin role and the Requestor birthright, and no Security Analyst grant.
 * It has a fixed Keycloak subject with the matching user in the local realm import (ADR 0004), so it is seeded with
 * the same claimed-fixture logic, its one explicit role written with it.
 */
export const ADMIN_PERSONA_EMAIL = "avery.quinn@idambox.com";
const ADMIN_PERSONA = {
  email: ADMIN_PERSONA_EMAIL,
  username: "avery.quinn",
  firstName: "Avery",
  lastName: "Quinn",
  displayName: "Avery Quinn",
  accountStatus: "active",
} as const;
type ClaimedFixturePersona = {
  readonly email: keyof typeof DEVELOPMENT_FIXTURE_SUBJECTS;
  readonly username: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName: string;
  readonly accountStatus: "active";
};
const SECURITY_ANALYST_ROLE_NAME = "Security Analyst";
const ADMIN_ROLE_NAME = "Admin";

export const ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE = {
  analystAssessmentNumber: "ASM-E2E-NAV-ANALYST-001",
  analystRequestNumber: "RAR-E2E-NAV-ANALYST-001",
  analystRequestTitle: "Zero trust network access for contractors",
  ownerAssessmentNumber: "ASM-E2E-NAV-OWNER-001",
  ownerRequestNumber: "RAR-E2E-NAV-OWNER-001",
  ownerRequestTitle: "Enterprise password manager rollout",
  /*
   * TE-06 (18-PLAN-CHECK, the re-check's ruling 3): Jane's draft for the Home's performance check alone, so
   * performance.spec.ts's `/app as the Requestor` always measures work in Needs your action, whichever specs ran
   * before it. No spec may name it (apps/csrm/src/lib/performance/requestor-performance-seed.test.ts).
   */
  requestorWorkRequestNumber: "RAR-E2E-NAV-PERF-001",
  requestorWorkRequestTitle: "Requestor Home performance check draft",
} as const;

type SeedDocument = { documentId: string };
type SeedDocumentService = {
  create: (input: { data: Record<string, unknown> }) => Promise<SeedDocument>;
  findMany: (input: Record<string, unknown>) => Promise<SeedDocument[]>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<SeedDocument>;
};

function service(strapi: Core.Strapi, uid: string): SeedDocumentService {
  return strapi.documents(uid as never) as unknown as SeedDocumentService;
}

async function requiredUser(userService: SeedDocumentService, email: string): Promise<SeedDocument> {
  const [user] = await userService.findMany({ filters: { email: { $eq: email } }, limit: 1 });
  if (!user) throw new Error(`Assessment navigation lifecycle fixture user ${email} was not found.`);
  return user;
}

async function requiredRole(roleService: SeedDocumentService, name: string): Promise<SeedDocument> {
  const [role] = await roleService.findMany({ filters: { name: { $eq: name } }, limit: 1 });
  if (!role) throw new Error(`Assessment navigation lifecycle fixture role ${name} was not found.`);
  return role;
}

async function reconcile(
  documentService: SeedDocumentService,
  filters: Record<string, unknown>,
  data: Record<string, unknown>,
): Promise<SeedDocument> {
  const [existing] = await documentService.findMany({ filters, limit: 1 });
  return existing
    ? documentService.update({ documentId: existing.documentId, data })
    : documentService.create({ data });
}

/*
 * Jane's claimed-fixture logic (seed-csrm-data.ts): an identity source may move the email and the username, and the
 * fixed subject still names the same person; two matches are a conflict the seed never resolves by picking one; and a
 * user an identity source claims keeps its HR-owned values on every reseed. `roles` (role document ids, none by default)
 * are written with the persona's values on its create and its unclaimed update (Phase 22: the Admin persona's role).
 */
async function seedClaimedFixturePersona(
  userService: SeedDocumentService,
  persona: ClaimedFixturePersona,
  roles: readonly string[] = [],
): Promise<void> {
  const existing = await userService.findMany({
    populate: { identitySource: { fields: ["documentId"] } },
    filters: { $or: [
      { email: { $eq: persona.email } }, { username: { $eq: persona.username } },
      { externalSubject: { $eq: DEVELOPMENT_FIXTURE_SUBJECTS[persona.email] } },
    ] },
    limit: 2,
  }) as Array<SeedDocument & { identitySource?: unknown }>;
  if (existing.length > 1) throw new Error("CSRM_FIXTURE_IDENTITY_CONFLICT");

  if (existing.length === 0) {
    await userService.create({
      data: {
        ...persona,
        ...developmentFixtureSubject(persona.email),
        protected: false,
        grantsGeneration: 0,
        roles: [...roles],
      },
    });
  } else if (!existing[0].identitySource) {
    await userService.update({
      documentId: existing[0].documentId,
      data: {
        ...persona,
        ...developmentFixtureSubject(persona.email),
        roles: [...roles],
      },
    });
  }
}

export async function seedAssessmentNavigationLifecycle(strapi: Core.Strapi): Promise<void> {
  if (!csrmUatFixturesEnabled()) return;

  const userService = service(strapi, "api::idambox-user.idambox-user");
  const requestService = service(strapi, "api::csrm-assessment-request.csrm-assessment-request");
  const assessmentService = service(strapi, "api::csrm-assessment.csrm-assessment");

  const nonOwner = await reconcile(userService, { email: { $eq: NON_OWNER_EMAIL } }, {
    email: NON_OWNER_EMAIL,
    username: "maya.requestor",
    firstName: "Maya",
    lastName: "Requestor",
    displayName: "Maya Requestor",
    accountStatus: "active",
    roles: [],
  });
  const securityAnalystRole = await requiredRole(service(strapi, "api::role.role"), SECURITY_ANALYST_ROLE_NAME);
  await reconcile(userService, { email: { $eq: SECOND_ANALYST_EMAIL } }, {
    email: SECOND_ANALYST_EMAIL,
    username: "sam.analyst",
    firstName: "Sam",
    lastName: "Analyst",
    displayName: "Sam Analyst",
    accountStatus: "active",
    roles: [securityAnalystRole.documentId],
  });
  await seedClaimedFixturePersona(userService, RISK_OWNER_PERSONA);
  await seedClaimedFixturePersona(userService, EXECUTIVE_APPROVER_PERSONA);
  await seedClaimedFixturePersona(userService, ADMIN_PERSONA, [(await requiredRole(service(strapi, "api::role.role"), ADMIN_ROLE_NAME)).documentId]);
  const [owner, analyst] = await Promise.all([
    requiredUser(userService, OWNER_EMAIL),
    requiredUser(userService, ANALYST_EMAIL),
  ]);

  const ownerRequest = await reconcile(requestService, {
    requestNumber: { $eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerRequestNumber },
  }, {
    requestNumber: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerRequestNumber,
    title: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerRequestTitle,
    ...seedRequestDetails(ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerRequestNumber),
    businessCriticality: "High",
    submittedDate: "2026-09-01T00:00:00.000Z",
    requestStatus: "approved",
    requestor: owner.documentId,
  });
  await reconcile(assessmentService, {
    assessmentNumber: { $eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerAssessmentNumber },
  }, {
    assessmentNumber: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.ownerAssessmentNumber,
    assessmentStatus: "approved",
    summary: "Dedicated released Requestor assessment navigation fixture.",
    overallRating: "Moderate",
    overallControlEffectiveness: "Partially Effective",
    generatedDate: "2026-09-01T00:00:00.000Z",
    assessmentDate: "2026-09-02T00:00:00.000Z",
    approvalDate: "2026-09-03T00:00:00.000Z",
    generatedBy: analyst.documentId,
    reviewedBy: analyst.documentId,
    approvedBy: analyst.documentId,
    assessmentRequest: ownerRequest.documentId,
  });

  const analystRequest = await reconcile(requestService, {
    requestNumber: { $eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystRequestNumber },
  }, {
    requestNumber: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystRequestNumber,
    title: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystRequestTitle,
    ...seedRequestDetails(ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystRequestNumber),
    businessCriticality: "Moderate",
    submittedDate: "2026-09-04T00:00:00.000Z",
    requestStatus: "under-review",
    requestor: owner.documentId,
  });
  await reconcile(assessmentService, {
    assessmentNumber: { $eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystAssessmentNumber },
  }, {
    assessmentNumber: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.analystAssessmentNumber,
    assessmentStatus: "in-review",
    summary: "Dedicated in-review Security Analyst assessment navigation fixture.",
    overallRating: "Moderate",
    overallControlEffectiveness: "Partially Effective",
    generatedDate: "2026-09-04T00:00:00.000Z",
    generatedBy: analyst.documentId,
    reviewedBy: analyst.documentId,
    assessmentRequest: analystRequest.documentId,
  });

  // TE-06: a draft held by Jane, never submitted, so it stays in her Needs your action and with no analyst.
  await reconcile(requestService, {
    requestNumber: { $eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestNumber },
  }, {
    requestNumber: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestNumber,
    title: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestTitle,
    ...seedRequestDetails(ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestNumber),
    businessCriticality: "Moderate",
    submittedDate: null,
    requestStatus: "draft",
    requestor: owner.documentId,
  });

  if (nonOwner.documentId === owner.documentId) {
    throw new Error("Assessment navigation lifecycle fixture requires an unrelated Requestor.");
  }
  strapi.log.info("CSRM assessment navigation lifecycle fixtures reconciled.");
}
