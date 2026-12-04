import path from "node:path";

import { addUtcDays, utcDateToInstant } from "../../src/csrm/insights/utc-date";
import type { AuthorizationHttpHarness } from "./strapi-http-harness";

/*
 * Phase 21 (21-06; D-28's test-only twin): the records behind the Phase 21 figures, written at given instants straight
 * into the running instance (tests only; the stage history's append-only guard scans `src`, never this file), so a
 * repository test controls every instant and reads its figures with an injected today. Each writer goes through the
 * Document Service (documentIds and relations by documentId, as the harness's own fixtures do) and returns the
 * record's documentId. Nothing here reads a clock.
 */

type Json = Record<string, unknown>;
type Documents = {
  create: (input: { data: Json }) => Promise<Json>;
  update: (input: { documentId: string; data: Json }) => Promise<Json>;
};

export const INSIGHT_FIXTURE_UIDS = Object.freeze({
  request: "api::csrm-assessment-request.csrm-assessment-request",
  questionnaire: "api::csrm-questionnaire.csrm-questionnaire",
  assessment: "api::csrm-assessment.csrm-assessment",
  risk: "api::csrm-risk.csrm-risk",
  round: "api::csrm-assessment-round.csrm-assessment-round",
  response: "api::csrm-round-response.csrm-round-response",
  decision: "api::csrm-risk-decision.csrm-risk-decision",
  contestPoint: "api::csrm-contest-point.csrm-contest-point",
  contestEntry: "api::csrm-contest-point.csrm-contest-entry",
  historyEvent: "api::csrm-risk-history-event.csrm-risk-history-event",
  aiRun: "api::csrm-ai-run.csrm-ai-run",
  stageTransition: "api::csrm-stage-transition.csrm-stage-transition",
  user: "api::idambox-user.idambox-user",
} as const);

/** An injected today: the UTC date the repositories read, and instants and dates relative to it. */
export type InjectedToday = {
  today: string;
  /** `days` after today (negative before), as a `YYYY-MM-DD` UTC date. */
  date: (days: number) => string;
  /** UTC midnight of `days` after today, plus `hours`. */
  instant: (days: number, hours?: number) => Date;
};

export function injectedToday(date: string): InjectedToday {
  const midnight = utcDateToInstant(date);
  return {
    today: date,
    date: (days) => addUtcDays(date, days),
    instant: (days, hours = 0) => new Date(midnight.getTime() + days * 86_400_000 + hours * 3_600_000),
  };
}

/** The mounted application's compiled module at `relative` (under `dist/src`), as the running instance loads it. */
export function mountedModule<T>(relative: string): T {
  // Tests compile into `.tmp/tests-dist/tests/helpers`; four parents resolve apps/backend.
  return require(path.resolve(__dirname, "..", "..", "..", "..", "dist", "src", relative)) as T;
}

async function create(harness: AuthorizationHttpHarness, uid: string, data: Json): Promise<string> {
  return harness.withBackendFixture(async (backend) => {
    const created = await (backend.documents(uid as never) as unknown as Documents).create({ data });
    return String(created.documentId);
  });
}

async function update(harness: AuthorizationHttpHarness, uid: string, documentId: string, data: Json): Promise<void> {
  await harness.withBackendFixture(async (backend) => {
    await (backend.documents(uid as never) as unknown as Documents).update({ documentId, data });
  });
}

const iso = (value: Date | string | null | undefined): string | null => (value === null || value === undefined ? null : typeof value === "string" ? value : value.toISOString());

/** The numeric row id of a record, as the policy's `viewerId` and the link tables carry it. */
export async function numericIdOf(harness: AuthorizationHttpHarness, uid: string, documentId: string): Promise<number> {
  return harness.withBackendFixture(async (backend) => {
    const row = await (backend.db.query(uid as never) as unknown as { findOne: (input: Json) => Promise<Json | null> }).findOne({ where: { documentId }, select: ["id"] });
    if (!row) throw new Error(`INSIGHT_FIXTURE_MISSING_${uid}_${documentId}`);
    return Number(row.id);
  });
}

export type RequestFixture = {
  number: string;
  title?: string;
  status: string;
  assessmentType?: "Project" | "BAU" | "Other";
  division?: string;
  businessUnit?: string;
  submittedDate?: Date | string | null;
  assignedAnalyst?: string;
  requestor?: string;
};

export async function createInsightRequest(harness: AuthorizationHttpHarness, fixture: RequestFixture): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.request, {
    requestNumber: fixture.number,
    title: fixture.title ?? `Insight fixture ${fixture.number}`,
    requestStatus: fixture.status,
    ...(fixture.assessmentType ? { assessmentType: fixture.assessmentType } : {}),
    ...(fixture.division ? { division: fixture.division } : {}),
    ...(fixture.businessUnit ? { businessUnit: fixture.businessUnit } : {}),
    ...(fixture.submittedDate !== undefined ? { submittedDate: iso(fixture.submittedDate) } : {}),
    ...(fixture.assignedAnalyst ? { assignedAnalyst: fixture.assignedAnalyst } : {}),
    requestor: fixture.requestor ?? harness.users.owner,
  });
}

export async function setInsightRequestStatus(harness: AuthorizationHttpHarness, requestDocumentId: string, status: string): Promise<void> {
  await update(harness, INSIGHT_FIXTURE_UIDS.request, requestDocumentId, { requestStatus: status });
}

export type AssessmentFixture = {
  requestDocumentId: string;
  number: string;
  status?: "draft" | "in-review" | "approved" | "closed";
  /** A complete release (approved, the date and an approver) at this instant. */
  releasedAt?: Date;
  approvedBy?: string;
};

export async function createInsightAssessment(harness: AuthorizationHttpHarness, fixture: AssessmentFixture): Promise<string> {
  const released = fixture.releasedAt !== undefined;
  return create(harness, INSIGHT_FIXTURE_UIDS.assessment, {
    assessmentNumber: fixture.number,
    assessmentStatus: fixture.status ?? (released ? "approved" : "in-review"),
    assessmentRequest: fixture.requestDocumentId,
    ...(released ? { approvalDate: iso(fixture.releasedAt), approvedBy: fixture.approvedBy ?? harness.users.analyst } : {}),
  });
}

export type StageRowFixture = { stage: string; at: Date; cause?: string; round?: string | null; enteredBy?: string | null };

/** Writes a request's stage rows in order, `sequence` from `firstSequence` (1 by default) with no gap. */
export async function writeInsightStageRows(harness: AuthorizationHttpHarness, requestDocumentId: string, rows: readonly StageRowFixture[], firstSequence = 1): Promise<string[]> {
  const ids: string[] = [];
  for (const [index, row] of rows.entries()) {
    ids.push(await create(harness, INSIGHT_FIXTURE_UIDS.stageTransition, {
      request: requestDocumentId,
      stage: row.stage,
      enteredAt: row.at.toISOString(),
      cause: row.cause ?? "request-submitted",
      sequence: firstSequence + index,
      ...(row.round ? { round: row.round } : {}),
      ...(row.enteredBy ? { enteredBy: row.enteredBy } : {}),
    }));
  }
  return ids;
}

export type RoundFixture = {
  assessmentDocumentId: string;
  kind: "response" | "acceptance";
  number: number;
  openedAt: Date;
  closedAt?: Date | null;
  outcome?: "completed" | "recalled" | "returned" | null;
};

export async function createInsightRound(harness: AuthorizationHttpHarness, fixture: RoundFixture): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.round, {
    assessment: fixture.assessmentDocumentId,
    kind: fixture.kind,
    number: fixture.number,
    openedAt: fixture.openedAt.toISOString(),
    closedAt: iso(fixture.closedAt),
    outcome: fixture.outcome ?? null,
  });
}

export async function createInsightResponse(harness: AuthorizationHttpHarness, fixture: { roundDocumentId: string; assessmentDocumentId: string; submittedAt: Date | null; responder?: string }): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.response, {
    round: fixture.roundDocumentId,
    assessment: fixture.assessmentDocumentId,
    responder: fixture.responder ?? harness.users.owner,
    status: fixture.submittedAt ? "submitted" : "draft",
    submittedAt: iso(fixture.submittedAt),
  });
}

export async function createInsightDecision(harness: AuthorizationHttpHarness, fixture: {
  roundDocumentId: string;
  assessmentDocumentId: string;
  riskDocumentId?: string;
  act: "decide" | "propose" | "approve" | "void";
  recordedAt: Date;
  reviewDate?: string | null;
}): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.decision, {
    round: fixture.roundDocumentId,
    assessment: fixture.assessmentDocumentId,
    ...(fixture.riskDocumentId ? { risk: fixture.riskDocumentId } : {}),
    act: fixture.act,
    recordedAt: fixture.recordedAt.toISOString(),
    reviewDate: fixture.reviewDate ?? null,
  });
}

export async function createInsightContestPoint(harness: AuthorizationHttpHarness, fixture: { roundDocumentId: string; assessmentDocumentId: string; number: number; raisedAt: Date }): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.contestPoint, {
    round: fixture.roundDocumentId,
    assessment: fixture.assessmentDocumentId,
    number: fixture.number,
    raisedAt: fixture.raisedAt.toISOString(),
    targetKind: "assessment",
    targetSnapshot: { schemaVersion: 1 },
    reason: `Insight fixture point ${fixture.number}`,
    status: "open",
  });
}

export async function createInsightContestEntry(harness: AuthorizationHttpHarness, fixture: { pointDocumentId: string; sequence: number; kind: "reply" | "answer" | "resolved" | "withdrawn" | "undo"; postedAt: Date }): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.contestEntry, {
    point: fixture.pointDocumentId,
    sequence: fixture.sequence,
    kind: fixture.kind,
    postedAt: fixture.postedAt.toISOString(),
    body: `Insight fixture entry ${fixture.sequence}`,
  });
}

export type RiskFixture = {
  assessmentDocumentId: string;
  number: string;
  statement?: string;
  residualRating?: string | null;
  closureDate?: string | null;
  withdrawnAt?: Date | null;
};

export async function createInsightRisk(harness: AuthorizationHttpHarness, fixture: RiskFixture): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.risk, {
    assessment: fixture.assessmentDocumentId,
    riskNumber: fixture.number,
    riskStatement: fixture.statement ?? `Insight fixture risk ${fixture.number}`,
    residualRating: fixture.residualRating ?? null,
    closureDate: fixture.closureDate ?? null,
    withdrawnAt: iso(fixture.withdrawnAt),
  });
}

export async function updateInsightRisk(harness: AuthorizationHttpHarness, riskDocumentId: string, data: Json): Promise<void> {
  await update(harness, INSIGHT_FIXTURE_UIDS.risk, riskDocumentId, data);
}

export async function createInsightHistoryRow(harness: AuthorizationHttpHarness, fixture: { riskDocumentId: string; kind: string; occurredAt: Date; changes: unknown }): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.historyEvent, {
    risk: fixture.riskDocumentId,
    kind: fixture.kind,
    occurredAt: fixture.occurredAt.toISOString(),
    sourceKind: "post-release",
    changes: fixture.changes,
  });
}

/** A history envelope v1 of field changes (Phase 16 D-19). */
export function historyChanges(fields: ReadonlyArray<{ field: string; from: unknown; to: unknown }>): Json {
  return { schemaVersion: 1, fields: fields.map((field) => ({ ...field })) };
}

export type AiRunFixture = {
  operation: string;
  status: "running" | "completed" | "failed" | "interrupted";
  startedAt: Date;
  completedAt?: Date | null;
  requestDocumentId: string;
  questionnaireDocumentId?: string;
  assessmentDocumentId?: string;
  riskDocumentId?: string;
  initiatedBy?: string;
  providerName?: string;
  jobId?: string | null;
  attempt?: number | null;
  failureCode?: string | null;
  failureMessage?: string | null;
  instruction?: string | null;
  contextSummary?: unknown;
  proposal?: unknown;
  decisions?: unknown;
};

export async function createInsightAiRun(harness: AuthorizationHttpHarness, fixture: AiRunFixture): Promise<string> {
  return create(harness, INSIGHT_FIXTURE_UIDS.aiRun, {
    operation: fixture.operation,
    status: fixture.status,
    startedAt: fixture.startedAt.toISOString(),
    completedAt: iso(fixture.completedAt),
    assessmentRequest: fixture.requestDocumentId,
    ...(fixture.questionnaireDocumentId ? { questionnaire: fixture.questionnaireDocumentId } : {}),
    ...(fixture.assessmentDocumentId ? { assessment: fixture.assessmentDocumentId } : {}),
    ...(fixture.riskDocumentId ? { risk: fixture.riskDocumentId } : {}),
    initiatedBy: fixture.initiatedBy ?? harness.users.analyst,
    providerName: fixture.providerName ?? "deterministic",
    providerVersion: "1",
    jobId: fixture.jobId ?? null,
    attempt: fixture.attempt ?? null,
    failureCode: fixture.failureCode ?? null,
    failureMessage: fixture.failureMessage ?? null,
    instruction: fixture.instruction ?? null,
    contextSummary: fixture.contextSummary ?? null,
    proposal: fixture.proposal ?? null,
    decisions: fixture.decisions ?? [],
  });
}
