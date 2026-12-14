import type { Knex } from "knex";

import { activeRiskSql, isActiveRisk } from "../../../csrm/active-risk";
import { RISK_RATINGS, type RiskRating } from "../../../csrm/risk-scale";

/*
 * The one participation rule (Phase 17 D-06, D-22, D-23, D-32; docs/contract-gaps/phase-17-participant-read.md,
 * "Participants and the Gate"). For a viewer and an assessment it answers whether they participate, in which parts,
 * which Risks they own, whether they may read now and on which Risks they may respond, and it derives the assessment's
 * stage. Every route, list, notification and export reads participation and the stage from here (D-30); nothing else
 * restates them.
 *
 * - Participants are the request's Requestor (part `requestor`) and the current owners of its non-withdrawn Risks
 *   (part `risk-owner`); a person in both parts holds both. The owner of withdrawn Risks only is not a participant (G-11).
 *   Participation is current: it is computed from today's owners, never from a stored copy.
 * - The gate (D-23) is the pair `sharedWithParticipantsAt` / `sharedWithParticipantsBy` on the assessment, read directly
 *   and never derived from the rounds or a log. From it on, every participant reads. With no gate fact (legacy), only
 *   the Requestor reads, and only once released, exactly as in v1.
 * - The released fact is the caller's: today Phase 19's released half of released-assessment-read.ts
 *   (`isReleasedAssessment`, and `whereAssessmentReleased` for the SQL twin), which Phase 17.1 widens there. This module
 *   never restates it.
 * - The participants are enumerated here too (`participantsOf`): every module that needs them asks this one, and none
 *   compares a person with the facts' Requestor itself.
 *
 * Plan 17-07 added the SQL twin, `whereViewerMayReadAssessment` and `whereViewerParticipates`, held equal to
 * `participationOf` by the oracle test (tests/assessment-participation.integration.test.ts; the Phase 7 D-21 and D-30
 * pattern). Phase 17.1 (D-18, D-47, D-49; 17.1-08) widens this module, here and nowhere else, in both forms: the person
 * named as `executiveApprover` on a non-withdrawn Risk takes the part `executive-approver` with those Risks, and the
 * stage reads `awaiting-acceptance` while an acceptance round is open. An executive approver responds on nothing: a
 * response round asks the Requestor and the risk owners only (mayRespondOn).
 *
 * The module imports nothing from Strapi, only the one active-risk rule: its SQL forms take a knex query builder, column
 * names that are server constants and a numeric viewer row id, so a knex-only caller (the notification repository) can
 * use them.
 */

/** The closed participant parts, in their display and comparison order. */
export const PARTICIPANT_PARTS = ["requestor", "risk-owner", "executive-approver"] as const;
export type ParticipantPart = (typeof PARTICIPANT_PARTS)[number];

/** The closed derived stages of an assessment (D-05, D-06); no stored status changes. */
export const ASSESSMENT_STAGES = ["not-shared", "released-for-response", "with-security-analyst", "released", "awaiting-acceptance"] as const;
export type AssessmentStage = (typeof ASSESSMENT_STAGES)[number];

/** The stored facts participation is decided from, read from one loaded assessment. */
export type ParticipationFacts = {
  /** The IdamBox User documentId of the request's Requestor; null when the request names none. */
  requestorId: string | null;
  /** The gate's time, as an ISO string; null when the assessment was never shared (legacy). */
  sharedWithParticipantsAt: string | null;
  /** The caller's released fact. */
  released: boolean;
  /** Every Risk of the assessment, withdrawn ones included, with its current owner and named executive approver. */
  risks: ReadonlyArray<{ documentId: string; ownerId: string | null; approverId?: string | null; active: boolean }>;
};

/** One viewer's participation in one assessment. Empty `parts` means not a participant. */
export type Participation = {
  parts: ParticipantPart[];
  /** The non-withdrawn Risks the viewer owns, in the assessment's order. */
  ownRiskIds: string[];
  /** Phase 17.1 (D-18): the non-withdrawn Risks the viewer is named executive approver of, in the assessment's order. */
  approverRiskIds: string[];
  /** A participant, and either the gate is set or (legacy) the Requestor of a released assessment. */
  mayReadNow: boolean;
  /** No gate fact: the assessment was never shared with its participants. */
  legacy: boolean;
};

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** `viewerId`'s participation in the assessment `facts` describe. */
export function participationOf(viewerId: string, facts: ParticipationFacts): Participation {
  const legacy = facts.sharedWithParticipantsAt === null;
  if (!isId(viewerId)) return { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy };

  const requestor = facts.requestorId === viewerId;
  const ownRiskIds: string[] = [];
  const approverRiskIds: string[] = [];
  for (const risk of facts.risks) {
    if (risk.active && risk.ownerId === viewerId && !ownRiskIds.includes(risk.documentId)) ownRiskIds.push(risk.documentId);
    if (risk.active && (risk.approverId ?? null) === viewerId && !approverRiskIds.includes(risk.documentId)) approverRiskIds.push(risk.documentId);
  }
  const held: Record<ParticipantPart, boolean> = { requestor, "risk-owner": ownRiskIds.length > 0, "executive-approver": approverRiskIds.length > 0 };
  const parts = PARTICIPANT_PARTS.filter((part) => held[part]);
  const mayReadNow = parts.length > 0 && (!legacy || (requestor && facts.released));
  return { parts, ownRiskIds, approverRiskIds, mayReadNow, legacy };
}

/**
 * Whether `participation` may respond on `riskId` (D-32; ASSESS-12 criterion 3): the Requestor on any active Risk of
 * the assessment, a risk owner on the active Risks they own, a person in both parts on the union. `activeRiskIds` is
 * the assessment's active Risks as the caller read them, so a Risk withdrawn since is refused. A participant who may
 * not read yet responds on nothing: a response needs an open round, which only follows the gate.
 */
export function mayRespondOn(participation: Participation, riskId: string, activeRiskIds: ReadonlyArray<string>): boolean {
  if (!participation.mayReadNow || !isId(riskId) || !activeRiskIds.includes(riskId)) return false;
  if (participation.parts.includes("requestor")) return true;
  return participation.parts.includes("risk-owner") && participation.ownRiskIds.includes(riskId);
}

/**
 * The assessment's derived stage (D-05, D-06): released whenever released; else released for response while a response
 * round is open; else (Phase 17.1, D-47) awaiting acceptance while an acceptance round is open; else with the Security
 * Analyst once shared; else not shared. A legacy released assessment is released. At most one round of either kind is
 * open at a time (D-22).
 */
export function deriveAssessmentStage(input: {
  released: boolean;
  responseRoundOpen: boolean;
  acceptanceRoundOpen: boolean;
  sharedWithParticipantsAt: string | null;
}): AssessmentStage {
  if (input.released) return "released";
  if (input.responseRoundOpen) return "released-for-response";
  if (input.acceptanceRoundOpen) return "awaiting-acceptance";
  if (input.sharedWithParticipantsAt !== null) return "with-security-analyst";
  return "not-shared";
}

/** A relation's documentId: the id, null when the relation is empty, or undefined when it is malformed. */
function relationId(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (isRecord(value) && isId(value.documentId)) return value.documentId;
  return undefined;
}

/** The gate's time as an ISO string, null when unset, or undefined when it is not a date. */
function gateTime(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  const time = value instanceof Date ? value : typeof value === "string" && value.length > 0 ? new Date(value) : null;
  if (time === null || Number.isNaN(time.getTime())) return undefined;
  return time.toISOString();
}

/**
 * The participation facts of one loaded assessment, or null when it is malformed (never a guess). The document must
 * populate `assessmentRequest.requestor`, `risks.riskOwner` and `risks.executiveApprover` (PARTICIPATION_POPULATE), select each Risk's `withdrawnAt` (`active` is
 * `isActiveRisk`'s answer) and the gate's `sharedWithParticipantsAt`; `released` is the caller's released rule, asked
 * once of the well-formed document.
 */
export function participationFactsFrom(
  document: unknown,
  released: (assessment: Readonly<RecordValue>) => boolean,
): ParticipationFacts | null {
  if (!isRecord(document) || !isRecord(document.assessmentRequest) || !Array.isArray(document.risks)) return null;
  const requestorId = relationId(document.assessmentRequest.requestor);
  if (requestorId === undefined) return null;
  const sharedWithParticipantsAt = gateTime(document.sharedWithParticipantsAt);
  if (sharedWithParticipantsAt === undefined) return null;

  const risks: Array<{ documentId: string; ownerId: string | null; approverId: string | null; active: boolean }> = [];
  for (const risk of document.risks) {
    if (!isRecord(risk) || !isId(risk.documentId)) return null;
    const ownerId = relationId(risk.riskOwner);
    const approverId = relationId(risk.executiveApprover);
    if (ownerId === undefined || approverId === undefined) return null;
    risks.push({ documentId: risk.documentId, ownerId, approverId, active: isActiveRisk(risk) });
  }
  return { requestorId, sharedWithParticipantsAt, released: released(document) === true, risks };
}

/** One current participant of an assessment, with the parts and the non-withdrawn Risks participationOf gives them. */
export type Participant = { personId: string; parts: ParticipantPart[]; ownRiskIds: string[]; approverRiskIds: string[] };

/**
 * The assessment's current participants (round 3 value 3, R2B-W2): one entry per person, the Requestor first, then each
 * other current owner of a non-withdrawn Risk in the order of their first owned Risk (the facts' order, which
 * PARTICIPATION_POPULATE reads by risk number), then (Phase 17.1, D-18) each other named executive approver of a
 * non-withdrawn Risk in the same order. A withdrawn Risk's owner and a former owner are not in it. It does not
 * read the gate: it names who takes part, not who may read now. It is the one enumeration of participants; every later
 * module asks it, or participationOf for one person, and never compares a person with the facts' Requestor itself.
 */
export function participantsOf(facts: ParticipationFacts): Participant[] {
  const people: string[] = [];
  if (isId(facts.requestorId)) people.push(facts.requestorId);
  for (const risk of facts.risks) {
    if (risk.active && isId(risk.ownerId) && !people.includes(risk.ownerId)) people.push(risk.ownerId);
  }
  for (const risk of facts.risks) {
    const approverId = risk.approverId ?? null;
    if (risk.active && isId(approverId) && !people.includes(approverId)) people.push(approverId);
  }
  return people.map((personId) => {
    const { parts, ownRiskIds, approverRiskIds } = participationOf(personId, facts);
    return { personId, parts, ownRiskIds, approverRiskIds };
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The SQL twin (plan 17-07; research Pattern 1): the same rule as knex EXISTS fragments, for lists, counts and
 * notifications. The oracle test holds each equal to participationOf on 17-03's ten cases, and checks every name below
 * against the one Strapi's metadata resolves for its relation (research Pitfall 5).
 * ------------------------------------------------------------------------------------------------------------------- */

/** The tables, link tables and columns the twin reads: server constants, never a caller's value. */
export const PARTICIPATION_SQL_NAMES = Object.freeze({
  assessments: "csrm_assessments",
  requests: "csrm_assessment_requests",
  risks: "csrm_risks",
  gateColumn: "shared_with_participants_at",
  assessmentRequestLink: Object.freeze({ table: "csrm_assessments_assessment_request_lnk", from: "csrm_assessment_id", to: "csrm_assessment_request_id" }),
  requestorLink: Object.freeze({ table: "csrm_assessment_requests_requestor_lnk", from: "csrm_assessment_request_id", to: "idambox_user_id" }),
  riskAssessmentLink: Object.freeze({ table: "csrm_risks_assessment_lnk", from: "csrm_risk_id", to: "csrm_assessment_id" }),
  riskOwnerLink: Object.freeze({ table: "csrm_risks_risk_owner_lnk", from: "csrm_risk_id", to: "idambox_user_id" }),
  // Phase 17.1 (D-18): the risk's named executive approver.
  executiveApproverLink: Object.freeze({ table: "csrm_risks_executive_approver_lnk", from: "csrm_risk_id", to: "idambox_user_id" }),
} as const);

/** The caller's released rule as SQL, applied to an assessment row and the request row it is read through. */
export type ReleasedSql = (query: Knex.QueryBuilder, aliases: { assessment: string; request: string }) => void;

const SQL_COLUMN = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/u;

function checkSqlInput(viewerId: number, assessmentIdColumn: string): void {
  if (!Number.isSafeInteger(viewerId) || viewerId < 1) throw new Error("Participation SQL viewer is invalid.");
  if (typeof assessmentIdColumn !== "string" || !SQL_COLUMN.test(assessmentIdColumn)) throw new Error("Participation SQL column is invalid.");
}

/* The assessment is read through a request (the pure rule's facts need one). */
function hasRequest(query: Knex.QueryBuilder, assessmentIdColumn: string): void {
  const link = PARTICIPATION_SQL_NAMES.assessmentRequestLink;
  query.whereExists((linked) => {
    linked.from(`${link.table} as pp_req`).whereRaw(`pp_req.${link.from} = ??`, [assessmentIdColumn]).select("pp_req.id");
  });
}

/* The part `requestor`: the request's requestor link names the viewer. */
function requestorPart(query: Knex.QueryBuilder, assessmentIdColumn: string, viewerId: number): void {
  const { assessmentRequestLink: request, requestorLink: requestor } = PARTICIPATION_SQL_NAMES;
  query.from(`${request.table} as pp_al`)
    .join(`${requestor.table} as pp_rl`, `pp_rl.${requestor.from}`, `pp_al.${request.to}`)
    .whereRaw(`pp_al.${request.from} = ??`, [assessmentIdColumn])
    .where(`pp_rl.${requestor.to}`, viewerId)
    .select("pp_al.id");
}

/* The part `risk-owner`: the viewer is the current owner of a non-withdrawn Risk of the assessment. */
function riskOwnerPart(query: Knex.QueryBuilder, assessmentIdColumn: string, viewerId: number): void {
  const { risks, riskAssessmentLink: risk, riskOwnerLink: owner } = PARTICIPATION_SQL_NAMES;
  query.from(`${risk.table} as pp_ra`)
    .join(`${risks} as pp_r`, "pp_r.id", `pp_ra.${risk.from}`)
    .join(`${owner.table} as pp_ro`, `pp_ro.${owner.from}`, "pp_r.id")
    .whereRaw(`pp_ra.${risk.to} = ??`, [assessmentIdColumn])
    .whereRaw(activeRiskSql("pp_r"))
    .where(`pp_ro.${owner.to}`, viewerId)
    .select("pp_ra.id");
}

/* Phase 17.1 (D-18): the part `executive-approver`: the viewer is the named executive approver of a non-withdrawn Risk. */
function executiveApproverPart(query: Knex.QueryBuilder, assessmentIdColumn: string, viewerId: number): void {
  const { risks, riskAssessmentLink: risk, executiveApproverLink: approver } = PARTICIPATION_SQL_NAMES;
  query.from(`${risk.table} as pp_xa`)
    .join(`${risks} as pp_xr`, "pp_xr.id", `pp_xa.${risk.from}`)
    .join(`${approver.table} as pp_xe`, `pp_xe.${approver.from}`, "pp_xr.id")
    .whereRaw(`pp_xa.${risk.to} = ??`, [assessmentIdColumn])
    .whereRaw(activeRiskSql("pp_xr"))
    .where(`pp_xe.${approver.to}`, viewerId)
    .select("pp_xa.id");
}

function participates(query: Knex.QueryBuilder, assessmentIdColumn: string, viewerId: number, part?: ParticipantPart): void {
  hasRequest(query, assessmentIdColumn);
  query.where((either) => {
    if (part === undefined || part === "requestor") either.orWhereExists((sub) => requestorPart(sub, assessmentIdColumn, viewerId));
    if (part === undefined || part === "risk-owner") either.orWhereExists((sub) => riskOwnerPart(sub, assessmentIdColumn, viewerId));
    if (part === undefined || part === "executive-approver") either.orWhereExists((sub) => executiveApproverPart(sub, assessmentIdColumn, viewerId));
  });
}

function gate(query: Knex.QueryBuilder, assessmentIdColumn: string, shared: boolean): void {
  const { assessments, gateColumn } = PARTICIPATION_SQL_NAMES;
  query.whereExists((gated) => {
    gated.from(`${assessments} as pp_g`).whereRaw("pp_g.id = ??", [assessmentIdColumn]);
    if (shared) gated.whereNotNull(`pp_g.${gateColumn}`);
    else gated.whereNull(`pp_g.${gateColumn}`);
    gated.select("pp_g.id");
  });
}

/**
 * The SQL form of `participationOf(...).parts`: `query` keeps the assessments (whose row id is `assessmentIdColumn`) in
 * which the IdamBox User with row id `viewerId` takes part, in `part` when given. It does not read the gate.
 */
export function whereViewerParticipates(
  query: Knex.QueryBuilder,
  input: { viewerId: number; assessmentIdColumn: string; part?: ParticipantPart },
): Knex.QueryBuilder {
  checkSqlInput(input.viewerId, input.assessmentIdColumn);
  return query.where((scoped) => participates(scoped, input.assessmentIdColumn, input.viewerId, input.part));
}

/**
 * The SQL form of `participationOf(...).mayReadNow`: `query` keeps the assessments the viewer may read now: a
 * participant once the gate is set, or (legacy, no gate) the Requestor of an assessment the caller's `released` rule
 * admits, read through its own request.
 */
export function whereViewerMayReadAssessment(
  query: Knex.QueryBuilder,
  input: { viewerId: number; assessmentIdColumn: string; released: ReleasedSql },
): Knex.QueryBuilder {
  checkSqlInput(input.viewerId, input.assessmentIdColumn);
  const { assessmentIdColumn: column, viewerId } = input;
  const { assessments, requests, assessmentRequestLink: link } = PARTICIPATION_SQL_NAMES;
  return query.where((readable) => {
    readable.where((shared) => {
      gate(shared, column, true);
      participates(shared, column, viewerId);
    }).orWhere((legacy) => {
      gate(legacy, column, false);
      participates(legacy, column, viewerId, "requestor");
      legacy.whereExists((releasedRow) => {
        releasedRow.from(`${assessments} as pp_la`)
          .join(`${link.table} as pp_lal`, `pp_lal.${link.from}`, "pp_la.id")
          .join(`${requests} as pp_lr`, "pp_lr.id", `pp_lal.${link.to}`)
          .whereRaw("pp_la.id = ??", [column]);
        input.released(releasedRow, { assessment: "pp_la", request: "pp_lr" });
        releasedRow.select("pp_la.id");
      });
    });
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Phase 17.1 (D-49, D-50; research "Lifecycle, Holder, Queues and Lists"): the pending acts of an open acceptance round
 * as SQL, the twin of request-lifecycle.ts's acceptanceFactsOf and of the viewer's pending counts. Over the active risks
 * of an assessment with an open acceptance round: an awaiting-owner risk waits on its risk owner, who decides it (or
 * proposes, D-29); an awaiting-executive risk waits on its executive approver, who decides a risk whose rating the round's
 * criteria make the executive approver's exception and approves any other (Phase 22, D-11, D-14; 22 verification gap 1).
 * The oracle tests hold it equal to the pure rule, and every name below is checked against Strapi's metadata (research
 * Pitfall 5).
 * ------------------------------------------------------------------------------------------------------------------- */

/** The acceptance round and decision state names the twin reads, beside PARTICIPATION_SQL_NAMES. */
export const ACCEPTANCE_SQL_NAMES = Object.freeze({
  rounds: "csrm_assessment_rounds",
  roundKindColumn: "kind",
  roundClosedColumn: "closed_at",
  acceptanceKind: "acceptance",
  roundAssessmentLink: Object.freeze({ table: "csrm_assessment_rounds_assessment_lnk", from: "csrm_assessment_round_id", to: "csrm_assessment_id" }),
  stateColumn: "acceptance_state",
  ratingColumn: "residual_rating",
} as const);

/** Which pending acts a predicate reads: the risks a person decides, the decisions they approve, or either. */
export type PendingAcceptanceAct = "decide" | "approve" | "any";

/**
 * Whose act waits: a person by row id (a bound value), the Requestor of the request row whose id column is named, or
 * anybody (the risk's decision state alone).
 */
export type PendingActor = { rowId: number } | { requestorOf: string } | "anybody";

/**
 * Phase 22 (D-11, D-14; 22 verification gap 1): the ratings each assessment's open acceptance round makes the executive
 * approver's exception under its criteria, keyed by assessment row id; the decide and approve predicates read them, so
 * an executive approver decides or approves as the round's authority says, never by a fixed rating. An assessment
 * absent from the map has none: its awaiting-executive risks are approvals.
 */
export type RoundExceptionRatings = ReadonlyMap<number, readonly RiskRating[]>;

/*
 * `query` holds "the risk `pa_r` of the assessment `assessmentIdColumn` is rated one of its round's exception ratings":
 * one group per distinct rating list, so the bound values stay few whatever the number of assessments.
 */
function exceptionRatingOf(query: Knex.QueryBuilder, assessmentIdColumn: string, ratingColumn: string, exceptions: RoundExceptionRatings): void {
  const groups = new Map<string, { ratings: readonly RiskRating[]; ids: number[] }>();
  for (const [assessmentId, ratings] of exceptions) {
    if (!Number.isSafeInteger(assessmentId) || assessmentId < 1) throw new Error("Participation SQL assessment is invalid.");
    const known = ratings.filter((rating) => (RISK_RATINGS as readonly string[]).includes(rating));
    if (known.length === 0) continue;
    const key = [...known].sort().join("|");
    const group = groups.get(key) ?? { ratings: known, ids: [] };
    group.ids.push(assessmentId);
    groups.set(key, group);
  }
  query.where((any) => {
    if (groups.size === 0) any.whereRaw("1 = 0");
    for (const { ratings, ids } of groups.values()) {
      any.orWhere((group) => {
        group.whereRaw(`?? in (${ids.map(() => "?").join(", ")})`, [assessmentIdColumn, ...ids])
          .whereRaw(`COALESCE(pa_r.${ratingColumn}, '') in (${ratings.map(() => "?").join(", ")})`, [...ratings]);
      });
    }
  });
}

/** The EXISTS body "the assessment `assessmentIdColumn` has an open acceptance round". */
export function openAcceptanceRoundOf(query: Knex.QueryBuilder, assessmentIdColumn: string): Knex.QueryBuilder {
  if (typeof assessmentIdColumn !== "string" || !SQL_COLUMN.test(assessmentIdColumn)) throw new Error("Participation SQL column is invalid.");
  const { rounds, roundAssessmentLink: link, roundKindColumn, roundClosedColumn, acceptanceKind } = ACCEPTANCE_SQL_NAMES;
  return query.from(`${rounds} as pa_or`)
    .join(`${link.table} as pa_orl`, `pa_orl.${link.from}`, "pa_or.id")
    .whereRaw(`pa_orl.${link.to} = ??`, [assessmentIdColumn])
    .where(`pa_or.${roundKindColumn}`, acceptanceKind)
    .whereNull(`pa_or.${roundClosedColumn}`)
    .select("pa_or.id");
}

/*
 * The person a link row names is `actor`: a bound row id, or the Requestor of the request row whose id column is named
 * (correlated through the request's requestor link).
 */
function linkNames(query: Knex.QueryBuilder, column: string, actor: Exclude<PendingActor, "anybody">): void {
  if ("rowId" in actor) {
    if (!Number.isSafeInteger(actor.rowId) || actor.rowId < 1) throw new Error("Participation SQL viewer is invalid.");
    query.where(column, actor.rowId);
    return;
  }
  if (typeof actor.requestorOf !== "string" || !SQL_COLUMN.test(actor.requestorOf)) throw new Error("Participation SQL column is invalid.");
  const requestor = PARTICIPATION_SQL_NAMES.requestorLink;
  query.whereExists((named) => {
    named.from(`${requestor.table} as pa_rq`)
      .whereRaw(`pa_rq.${requestor.from} = ??`, [actor.requestorOf])
      .whereRaw(`pa_rq.${requestor.to} = ??`, [column])
      .select("pa_rq.id");
  });
}

/**
 * The EXISTS body "an open acceptance round of the assessment `assessmentIdColumn` waits on `actor` for an `act`": an
 * active risk of the assessment awaiting its owner (a decide act) or its executive approver (a decide act on a risk its
 * round's criteria make the executive approver's exception, else an approve act), whose link names the actor. For
 * "anybody" the decision state alone decides. A decide or approve predicate needs `exceptions` (RoundExceptionRatings).
 */
export function pendingAcceptanceActOf(
  query: Knex.QueryBuilder,
  input: { assessmentIdColumn: string; actor: PendingActor; act: PendingAcceptanceAct; exceptions?: RoundExceptionRatings },
): Knex.QueryBuilder {
  const { assessmentIdColumn, actor, act, exceptions } = input;
  if (typeof assessmentIdColumn !== "string" || !SQL_COLUMN.test(assessmentIdColumn)) throw new Error("Participation SQL column is invalid.");
  if (act !== "any" && exceptions === undefined) throw new TypeError("Participation SQL needs the rounds' exception ratings to split decide from approve.");
  const { risks, riskAssessmentLink: risk, riskOwnerLink: owner, executiveApproverLink: approver } = PARTICIPATION_SQL_NAMES;
  const { stateColumn, ratingColumn } = ACCEPTANCE_SQL_NAMES;
  query.from(`${risk.table} as pa_ra`)
    .join(`${risks} as pa_r`, "pa_r.id", `pa_ra.${risk.from}`)
    .whereRaw(`pa_ra.${risk.to} = ??`, [assessmentIdColumn])
    .whereRaw(activeRiskSql("pa_r"))
    .whereExists((open) => { openAcceptanceRoundOf(open, assessmentIdColumn); })
    .where((waits) => {
      if (act !== "approve") {
        waits.orWhere((owned) => {
          owned.where(`pa_r.${stateColumn}`, "awaiting-owner");
          if (actor !== "anybody") {
            owned.whereExists((link) => {
              link.from(`${owner.table} as pa_ro`).whereRaw(`pa_ro.${owner.from} = pa_r.id`).select("pa_ro.id");
              linkNames(link, `pa_ro.${owner.to}`, actor);
            });
          }
        });
      }
      waits.orWhere((executive) => {
        executive.where(`pa_r.${stateColumn}`, "awaiting-executive");
        if (act === "decide") exceptionRatingOf(executive, assessmentIdColumn, ratingColumn, exceptions as RoundExceptionRatings);
        if (act === "approve") executive.whereNot((other) => { exceptionRatingOf(other, assessmentIdColumn, ratingColumn, exceptions as RoundExceptionRatings); });
        if (actor !== "anybody") {
          executive.whereExists((link) => {
            link.from(`${approver.table} as pa_xe`).whereRaw(`pa_xe.${approver.from} = pa_r.id`).select("pa_xe.id");
            linkNames(link, `pa_xe.${approver.to}`, actor);
          });
        }
      });
    })
    .select("pa_ra.id");
  return query;
}
