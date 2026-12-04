/*
 * The risk's people, read from the store (Phase 20 D-13, D-21, D-25; record 1, "The Risk's People and Who Acts").
 *
 * Every Phase 20 route asks this one repository, for a viewer and a risk, whether they can read it, the parts they hold
 * (risk-people.ts decides them from the facts loaded here), the request's assigned analyst and the facts the act table
 * needs; lists use its SQL twin, `applyRiskPersonPredicate`, which tests/risk-people.integration.test.ts holds equal to
 * riskPartsOf over every part, a former owner, an unreleased risk and a withdrawn risk.
 *
 * Who reads a risk (D-21): a person holding a part on the released, active risk; a participant who may read its
 * assessment now (Phase 17's readable-now rule, through participationOf); or a human Security Analyst. Nobody else, and
 * never the service identity. The viewer comes from the resolved IdamBox User and the authorisation policy's facts in
 * `ctx.state`, never from the auth mode.
 *
 * The assigned analyst (D-25, settling 13 D-11): the request's current assignee; for a request with none, the analyst
 * who released it (`approvedBy`) while still an eligible human Security Analyst; otherwise nobody.
 *
 * Link-table names come from Strapi's metadata, never hand-written.
 */
import type { Knex } from "knex";

import { listAnalystReviewRequests } from "../../api/csrm-assessment-request/operations";
import { participationFactsFrom, participationOf, type ParticipationFacts } from "../../api/csrm-assessment/services/assessment-participation";
import { isReleasedAssessment } from "../../api/csrm-assessment/services/released-assessment-read";
import { applyActiveRisk, applyReleasedParent } from "../../api/csrm-risk/services/risk-register";
import { isRegisteredSourceServiceUser } from "../../iam/identity/source-principal";
import { hasHumanAnalystOperation, type RoleGrant } from "../../policies/csrm-authorization";
import { isActiveRisk } from "../active-risk";
import { isEligiblePerson } from "../people/eligible-person";
import { riskPartsOf, type RiskPeopleFacts } from "./risk-people";

const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";
const USER_UID = "api::idambox-user.idambox-user";

/**
 * The most control implementations one risk's people read takes: a bound against a malformed record. Phase 20 security
 * audit S1-U-2: they are the risk's first 500 by implementation id, in the read (CONTROL_IMPLEMENTATIONS_POPULATE), in
 * My risks' batched read and in the SQL twin (applyRiskPersonPredicate), so all three agree on the control owners.
 */
export const MAX_CONTROL_IMPLEMENTATIONS = 500;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

/** Who is asking, from the resolved IdamBox User and the authorisation policy's facts. */
export type RiskViewer = Readonly<{
  documentId: string | null;
  /** An eligible human Security Analyst (the human role, never the Agent role). */
  isHumanAnalyst: boolean;
  /** Admitted on an analyst operation without being a human analyst: the automation identity. */
  isServiceIdentity: boolean;
}>;

/** The viewer `ctx.state` names (the policy has run), failing closed on anything missing. */
export function viewerFromState(state: unknown): RiskViewer {
  const record = isRecord(state) ? state : {};
  const documentId = idOf(record.idamboxUser);
  const authorization = isRecord(record.csrmAuthorization) ? record.csrmAuthorization : {};
  const asAnalyst = authorization.assessmentRequestActor === "analyst";
  const isHumanAnalyst = asAnalyst && authorization.eligibleHumanAnalyst === true;
  return { documentId, isHumanAnalyst, isServiceIdentity: asAnalyst && authorization.humanAnalyst !== true };
}

/** Everything a Phase 20 route needs about one risk's people, in one bounded read. */
export type LoadedRiskPeople = Readonly<{
  riskDocumentId: string;
  assessmentDocumentId: string;
  requestDocumentId: string;
  /** The assessment is released (Phase 17.1's released half). */
  released: boolean;
  /** The risk is closed (a `closureDate` is set). */
  closed: boolean;
  /** The risk was withdrawn before release (Phase 16 D-08). */
  withdrawn: boolean;
  treatmentAction: string | null;
  requestorDocumentId: string | null;
  /** D-25's assigned analyst, or null. */
  assignedAnalystDocumentId: string | null;
  people: RiskPeopleFacts;
  /** The assessment's participation facts (Phase 17), or null when they could not be read whole. */
  participation: ParticipationFacts | null;
}>;

/** D-25: the assignee; else `approvedBy` while an eligible human Security Analyst; else nobody. */
export function assignedAnalystOf(input: Readonly<{ assignedAnalyst: string | null; approvedBy: string | null; eligible: boolean }>): string | null {
  if (input.assignedAnalyst) return input.assignedAnalyst;
  return input.approvedBy && input.eligible ? input.approvedBy : null;
}

const PERSON = { fields: ["documentId"] } as const;

/** A risk's control implementations with their owners, by implementation id, so the first MAX_CONTROL_IMPLEMENTATIONS are defined. */
export const CONTROL_IMPLEMENTATIONS_POPULATE = { fields: ["documentId"], sort: ["id:asc"], populate: { controlOwner: PERSON } } as const;

/* The approver as eligibility reads them: roles populated to their FunctionApis (request-assignment.ts's read). */
const APPROVER_POPULATE = {
  fields: ["documentId", "accountStatus"],
  populate: { roles: { fields: ["name"], populate: { functions: { fields: ["name"], populate: { functionApis: { fields: ["url"] } } } } } },
} as const;

/*
 * The risk with its people, its control implementations' owners and its assessment: the request with its requestor and
 * assignee, the releasing analyst with their grants, and every risk's owner and approver (the participation facts). The
 * assessment is read whole, because its gate is a private attribute a `fields` list refuses.
 */
const RISK_PEOPLE_POPULATE = {
  riskOwner: PERSON,
  executiveApprover: PERSON,
  treatmentOwner: PERSON,
  controlImplementations: CONTROL_IMPLEMENTATIONS_POPULATE,
  assessment: {
    populate: {
      approvedBy: APPROVER_POPULATE,
      assessmentRequest: { fields: ["documentId", "requestStatus"], populate: { requestor: PERSON, assignedAnalyst: PERSON } },
      risks: { sort: ["riskNumber:asc"], fields: ["documentId", "withdrawnAt"], populate: { riskOwner: PERSON, executiveApprover: PERSON } },
    },
  },
} as const;

type PeopleReader = {
  documents: (uid: string) => { findOne: (query: RecordValue) => Promise<RecordValue | null> };
};

/**
 * What an assessment read needs for D-25's assigned analyst (20-review BT-08): its releasing analyst with their grants,
 * and its request's assignee. The reminder run reads a released assessment with it.
 */
export const ASSESSMENT_ASSIGNED_ANALYST_POPULATE = Object.freeze({
  approvedBy: APPROVER_POPULATE,
  assessmentRequest: { fields: ["documentId"], populate: { assignedAnalyst: PERSON } },
});

/**
 * D-25's assigned analyst of an assessment read with at least ASSESSMENT_ASSIGNED_ANALYST_POPULATE: the request's
 * assignee, else the releasing analyst while an eligible human Security Analyst, else nobody. loadRiskPeople's rule.
 */
export async function assessmentAssignedAnalyst(strapi: unknown, assessment: RecordValue): Promise<string | null> {
  const request = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  const approvedBy = idOf(assessment.approvedBy);
  const assignedAnalyst = idOf(request?.assignedAnalyst);
  return assignedAnalystOf({
    assignedAnalyst,
    approvedBy,
    // Only read when it decides: an assigned request never asks about its releasing analyst.
    eligible: assignedAnalyst === null && approvedBy !== null && await eligibleHumanAnalyst(strapi, assessment.approvedBy),
  });
}

async function eligibleHumanAnalyst(strapi: unknown, approver: unknown): Promise<boolean> {
  if (!isRecord(approver)) return false;
  const documentId = idOf(approver);
  if (!documentId) return false;
  const roles = (Array.isArray(approver.roles) ? approver.roles : []) as RoleGrant[];
  const registeredSourceService = await isRegisteredSourceServiceUser(strapi as never, documentId);
  return isEligiblePerson({ accountStatus: approver.accountStatus, roles, registeredSourceService })
    && hasHumanAnalystOperation(roles, listAnalystReviewRequests);
}

/**
 * The risk's people and facts, or null for a missing risk. A risk with no assessment or request is null as well: a
 * broken record is refused as a missing one, never read. `trx` is accepted for callers inside a transaction; the
 * Document Service joins it through Strapi's context.
 */
export async function loadRiskPeople(strapi: unknown, riskDocumentId: string, _options: Readonly<{ trx?: unknown }> = {}): Promise<LoadedRiskPeople | null> {
  if (typeof riskDocumentId !== "string" || riskDocumentId.length === 0 || riskDocumentId.length > 255) return null;
  const risk = await (strapi as PeopleReader).documents(RISK_UID).findOne({ documentId: riskDocumentId, populate: RISK_PEOPLE_POPULATE });
  if (!risk) return null;
  const assessment = isRecord(risk.assessment) ? risk.assessment : null;
  const request = assessment && isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  const assessmentDocumentId = idOf(assessment);
  const requestDocumentId = idOf(request);
  if (!assessment || !assessmentDocumentId || !request || !requestDocumentId) return null;
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations.slice(0, MAX_CONTROL_IMPLEMENTATIONS) : [];
  const controlOwners = [...new Set(implementations.map((implementation) => idOf(isRecord(implementation) ? implementation.controlOwner : null)).filter((id): id is string => id !== null))];
  return {
    riskDocumentId,
    assessmentDocumentId,
    requestDocumentId,
    released: isReleasedAssessment(assessment),
    closed: risk.closureDate !== null && risk.closureDate !== undefined,
    withdrawn: !isActiveRisk(risk),
    treatmentAction: typeof risk.treatmentAction === "string" ? risk.treatmentAction : null,
    requestorDocumentId: idOf(request.requestor),
    assignedAnalystDocumentId: await assessmentAssignedAnalyst(strapi, assessment),
    people: {
      riskOwner: idOf(risk.riskOwner),
      executiveApprover: idOf(risk.executiveApprover),
      treatmentOwner: idOf(risk.treatmentOwner),
      controlOwners,
    },
    participation: participationFactsFrom(assessment, isReleasedAssessment),
  };
}

/**
 * Whether `viewer` may read the risk (D-21): a human analyst; a person holding a part on the released, active risk; or
 * a participant who may read its assessment now. The service identity and an unknown viewer never.
 */
export function canReadRisk(viewer: RiskViewer, loaded: LoadedRiskPeople): boolean {
  if (viewer.isServiceIdentity || !viewer.documentId) return false;
  if (viewer.isHumanAnalyst) return true;
  if (loaded.released && !loaded.withdrawn && riskPartsOf(viewer.documentId, loaded.people).length > 0) return true;
  return loaded.participation !== null && participationOf(viewer.documentId, loaded.participation).mayReadNow;
}

type JoinColumn = { name: string };
type JoinTable = { name: string; joinColumn: JoinColumn; inverseJoinColumn: JoinColumn };
type Metadata = { get: (uid: string) => { tableName: string; attributes: Record<string, { joinTable?: JoinTable }> } };

const SQL_NAME = /^[a-z][a-z0-9_]*$/u;

function joinTableOf(metadata: Metadata, uid: string, attribute: string): JoinTable {
  const joinTable = metadata.get(uid).attributes[attribute]?.joinTable;
  if (!joinTable || ![joinTable.name, joinTable.joinColumn?.name, joinTable.inverseJoinColumn?.name].every((name) => typeof name === "string" && SQL_NAME.test(name))) {
    throw new Error(`CSRM risk people link for ${attribute} is unavailable.`);
  }
  return joinTable;
}

/**
 * The SQL twin of "the viewer holds a part on this released, active risk" (riskPartsOf non-empty): `query` keeps only
 * the `csrm_risks as r` rows whose risk owner, executive approver or treatment owner is the viewer, or one of whose
 * control implementations the viewer owns, under a released parent (applyReleasedParent) and not withdrawn
 * (applyActiveRisk). The viewer's documentId is bound, never interpolated. A control implementation counts only while it
 * is one of the risk's first MAX_CONTROL_IMPLEMENTATIONS by id, as loadRiskPeople reads them (security audit S1-U-2):
 * fewer than that many of the risk's implementations have a lower id.
 */
export function applyRiskPersonPredicate<T extends Knex.QueryBuilder>(strapi: unknown, query: T, viewerDocumentId: string): T {
  if (typeof viewerDocumentId !== "string" || viewerDocumentId.length === 0 || viewerDocumentId.length > 255) {
    throw new Error("CSRM risk people viewer is invalid.");
  }
  const metadata = (strapi as { db: { metadata: Metadata } }).db.metadata;
  const users = metadata.get(USER_UID).tableName;
  if (!SQL_NAME.test(users)) throw new Error("CSRM risk people user table is unavailable.");
  const direct = (["riskOwner", "executiveApprover", "treatmentOwner"] as const).map((attribute) => joinTableOf(metadata, RISK_UID, attribute));
  const controlRisk = joinTableOf(metadata, CONTROL_IMPLEMENTATION_UID, "risk");
  const controlOwner = joinTableOf(metadata, CONTROL_IMPLEMENTATION_UID, "controlOwner");
  query.where((holds) => {
    direct.forEach((link, index) => {
      const alias = `rp_l${index}`;
      const person = `rp_u${index}`;
      const exists = (linked: Knex.QueryBuilder) => {
        linked.from(`${link.name} as ${alias}`)
          .join(`${users} as ${person}`, `${person}.id`, `${alias}.${link.inverseJoinColumn.name}`)
          .whereRaw(`${alias}.${link.joinColumn.name} = r.id`)
          .where(`${person}.document_id`, viewerDocumentId)
          .select(`${alias}.id`);
      };
      if (index === 0) holds.whereExists(exists);
      else holds.orWhereExists(exists);
    });
    holds.orWhereExists((linked) => {
      linked.from(`${controlRisk.name} as rp_cr`)
        .join(`${controlOwner.name} as rp_co`, `rp_co.${controlOwner.joinColumn.name}`, `rp_cr.${controlRisk.joinColumn.name}`)
        .join(`${users} as rp_cu`, "rp_cu.id", `rp_co.${controlOwner.inverseJoinColumn.name}`)
        .whereRaw(`rp_cr.${controlRisk.inverseJoinColumn.name} = r.id`)
        .where("rp_cu.document_id", viewerDocumentId)
        .whereRaw(
          `(SELECT COUNT(*) FROM ${controlRisk.name} rp_cr_before WHERE rp_cr_before.${controlRisk.inverseJoinColumn.name} = r.id`
          + ` AND rp_cr_before.${controlRisk.joinColumn.name} < rp_cr.${controlRisk.joinColumn.name}) < ?`,
          [MAX_CONTROL_IMPLEMENTATIONS],
        )
        .select("rp_cr.id");
    });
  });
  applyReleasedParent(query as never);
  applyActiveRisk(query as never);
  return query;
}
