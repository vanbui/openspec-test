import type { Core } from "@strapi/strapi";

import { DECISION_FINGERPRINT_VERSION, decisionFingerprint, decisionSnapshot } from "../csrm/decision-fingerprint";
import { addUtcDays, utcToday } from "../csrm/insights/utc-date";
import { acceptanceAuthority } from "../csrm/risk-scale";
import { csrmUatFixturesEnabled } from "./seed-plan";

/*
 * Phase 20 (20-14; SC5; F-W11): the time-relative reminder fixtures, reconciled at every start to today (UTC), behind
 * csrmUatFixturesEnabled() as every CSRM fixture is, and before the start-up reminder run, so that run reminds on them.
 * Every record carries a fixed number, so later plans resolve it by number. Request A is released and closed with four
 * risks (a treatment due in three days, one overdue by two, one due in thirty, and an accepted risk whose review is due
 * in three); request B holds an open acceptance round whose risk has waited on Maya for eight days; request C (ruling
 * 10) is a released assessment with a closed response round and a completed acceptance round, for its history. The people are Maya
 * (the Secondary Requestor and risk owner), Morgan Lee (a non-participant treatment owner) and the Second Security
 * Analyst (the assigned analyst); no persona is added. History and deliveries are never deleted.
 */
export const TREATMENT_REMINDER_FIXTURE = {
  trackingRequestNumber: "RAR-E2E-P20-TRACK-001",
  trackingRequestTitle: "Phase 20 treatment reminders",
  trackingAssessmentNumber: "ASM-E2E-P20-TRACK-001",
  dueRiskNumber: "RSK-E2E-P20-DUE3-001",
  overdueRiskNumber: "RSK-E2E-P20-OVERDUE2-001",
  laterRiskNumber: "RSK-E2E-P20-LATER30-001",
  reviewRiskNumber: "RSK-E2E-P20-REVIEW3-001",
  waitingRequestNumber: "RAR-E2E-P20-WAITING-001",
  waitingRequestTitle: "Phase 20 decision waiting",
  waitingAssessmentNumber: "ASM-E2E-P20-WAITING-001",
  waitingRiskNumber: "RSK-E2E-P20-WAITING-001",
  historyRequestNumber: "RAR-E2E-P20-HISTORY-001",
  historyRequestTitle: "Phase 20 history",
  historyAssessmentNumber: "ASM-E2E-P20-HISTORY-001",
  historyRiskNumber: "RSK-E2E-P20-HISTORY-001",
} as const;

const MAYA_EMAIL = "maya.requestor@idambox.com";
const MORGAN_EMAIL = "morgan.lee@idambox.com";
const SECOND_ANALYST_EMAIL = "sam.analyst@idambox.com";
const BOB_EMAIL = "bob.doe@idambox.com";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";

type SeedDocument = { documentId: string; [key: string]: unknown };
type SeedDocumentService = {
  create: (input: { data: Record<string, unknown> }) => Promise<SeedDocument>;
  findMany: (input: Record<string, unknown>) => Promise<SeedDocument[]>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<SeedDocument>;
};

function service(strapi: Core.Strapi, uid: string): SeedDocumentService {
  return strapi.documents(uid as never) as unknown as SeedDocumentService;
}

async function userId(strapi: Core.Strapi, email: string): Promise<string | null> {
  const [user] = await service(strapi, "api::idambox-user.idambox-user").findMany({ filters: { email: { $eqi: email } }, fields: ["documentId"], limit: 1 });
  return user?.documentId ?? null;
}

/** Reconciles one record by its fixed number: updated to `data` when it exists, else created with `data`. */
async function reconcile(strapi: Core.Strapi, uid: string, key: Record<string, unknown>, data: Record<string, unknown>): Promise<SeedDocument> {
  const documents = service(strapi, uid);
  const [existing] = await documents.findMany({ filters: Object.fromEntries(Object.entries(key).map(([field, value]) => [field, { $eq: value }])), limit: 1 });
  return existing ? documents.update({ documentId: existing.documentId, data }) : documents.create({ data: { ...key, ...data } });
}

/**
 * 20-review BA-09 (seed-plan: fixtures come back to a known state at each start): every field Phase 20 lets change after
 * release (RELEASE_TRACKED_RISK_FIELDS) that a reminder fixture does not set itself, reset, so a fixture risk closed,
 * completed, re-rated, exempted or reviewed in a development session starts open and as written. The reminder keys
 * hold the governing date, which moves with today, so a database reused across days keeps the earlier days' reminders
 * beside today's: the fixtures assume a fresh database where a count of reminders matters (P20_SC5).
 */
const POST_RELEASE_RESET = Object.freeze({
  treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null, residualLikelihood: null, highestResidualConsequence: null,
  residualRatingOverrideReason: null, residualRatingRationale: null, controlEffectiveness: null, closureDate: null, closedBy: null, closureReason: null,
  isExempted: false, exemptionReviewDate: null, decisionReviewDate: null, decisionReviewOutcome: null,
});

async function reconcileTreatmentReminders(strapi: Core.Strapi, now: Date): Promise<void> {
  const [maya, morgan, second, bob] = await Promise.all([userId(strapi, MAYA_EMAIL), userId(strapi, MORGAN_EMAIL), userId(strapi, SECOND_ANALYST_EMAIL), userId(strapi, BOB_EMAIL)]);
  // The personas come from the earlier fixtures; without them there is nothing to remind, and nothing is written.
  if (!maya || !morgan || !second || !bob) return;
  const today = utcToday(now);
  const releasedAt = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const F = TREATMENT_REMINDER_FIXTURE;
  const REQUEST = "api::csrm-assessment-request.csrm-assessment-request";
  const ASSESSMENT = "api::csrm-assessment.csrm-assessment";
  const RISK = "api::csrm-risk.csrm-risk";

  // Request A: released and closed, assigned to the Second Security Analyst.
  const tracking = await reconcile(strapi, REQUEST, { requestNumber: F.trackingRequestNumber }, {
    title: F.trackingRequestTitle, requestStatus: "closed", assessmentType: "Project", requestor: maya, assignedAnalyst: second, submittedDate: releasedAt,
  });
  const released = await reconcile(strapi, ASSESSMENT, { assessmentNumber: F.trackingAssessmentNumber }, {
    assessmentStatus: "approved", approvalDate: releasedAt, assessmentDate: releasedAt, approvedBy: bob, reviewedBy: bob, assessmentRequest: tracking.documentId,
  });
  const treat = (offsetDays: number, progress: string) => ({
    ...POST_RELEASE_RESET,
    assessment: released.documentId, treatmentAction: "Treat", treatmentOwner: morgan, riskOwner: maya, residualRating: "High", inherentRating: "High",
    riskStatement: "Phase 20 reminder fixture", treatmentPlan: "Deliver the agreed control.", treatmentResolveDate: addUtcDays(today, offsetDays),
    treatmentProgress: progress, treatmentStatus: progress,
  });
  await reconcile(strapi, RISK, { riskNumber: F.dueRiskNumber }, treat(3, "Not Started"));
  await reconcile(strapi, RISK, { riskNumber: F.overdueRiskNumber }, treat(-2, "In Progress"));
  await reconcile(strapi, RISK, { riskNumber: F.laterRiskNumber }, treat(30, "Not Started"));
  await reconcile(strapi, RISK, { riskNumber: F.reviewRiskNumber }, {
    ...POST_RELEASE_RESET,
    assessment: released.documentId, treatmentAction: "Accept", riskOwner: maya, residualRating: "Moderate", inherentRating: "Moderate",
    riskStatement: "Phase 20 review fixture", treatmentPlan: "Accepted within appetite.", decisionReviewDate: addUtcDays(today, 3),
  });

  // Request B: an open acceptance round whose risk has waited on Maya's decision for eight days.
  const waiting = await reconcile(strapi, REQUEST, { requestNumber: F.waitingRequestNumber }, {
    title: F.waitingRequestTitle, requestStatus: "under-review", assessmentType: "Project", requestor: maya, assignedAnalyst: second,
  });
  const inRound = await reconcile(strapi, ASSESSMENT, { assessmentNumber: F.waitingAssessmentNumber }, {
    assessmentStatus: "in-review", assessmentRequest: waiting.documentId, sharedWithParticipantsAt: new Date(now.getTime() - 20 * 86_400_000).toISOString(),
  });
  await reconcile(strapi, RISK, { riskNumber: F.waitingRiskNumber }, {
    assessment: inRound.documentId, riskOwner: maya, residualRating: "Moderate", inherentRating: "Moderate", riskStatement: "Phase 20 waiting fixture", acceptanceState: "awaiting-owner",
  });
  const rounds = service(strapi, "api::csrm-assessment-round.csrm-assessment-round");
  const [open] = await rounds.findMany({ filters: { assessment: { documentId: { $eq: inRound.documentId } }, kind: { $eq: "acceptance" } }, sort: ["number:desc"], limit: 1 });
  const openedAt = new Date(now.getTime() - 8 * 86_400_000).toISOString();
  if (open) await rounds.update({ documentId: open.documentId, data: { openedAt, closedAt: null } });
  else await rounds.create({ data: { assessment: inRound.documentId, kind: "acceptance", number: 1, openedAt, openedBy: second } });

  await reconcileHistory(strapi, now, { maya, second, bob });
}

const DAY = 86_400_000;

/**
 * Request C (ruling 10; F-B17): a released assessment of Maya's whose participant history lists both rounds and their
 * events, for 20-23's populated history entry. Response round 1 closed with Maya's submitted response, then acceptance
 * round 1 completed with her completing decision, then release. Its one risk's review is a year out, outside every
 * reminder lead, so the run writes nothing about it. The rounds, the response and the decision row are written in the
 * executed shape of 17's and 17.1's acts (response-rounds.ts, risk-decisions.ts, assessment-workflow.ts), each created
 * once and found by its assessment after that: a decision row is never updated (17.1 D-32), and the round times keep
 * their order relative to today.
 */
async function reconcileHistory(strapi: Core.Strapi, now: Date, people: { maya: string; second: string; bob: string }): Promise<void> {
  const F = TREATMENT_REMINDER_FIXTURE;
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY).toISOString();
  const today = utcToday(now);
  const request = await reconcile(strapi, "api::csrm-assessment-request.csrm-assessment-request", { requestNumber: F.historyRequestNumber }, {
    title: F.historyRequestTitle, requestStatus: "closed", assessmentType: "Project", requestor: people.maya, assignedAnalyst: people.second, submittedDate: at(70),
  });
  const assessment = await reconcile(strapi, "api::csrm-assessment.csrm-assessment", { assessmentNumber: F.historyAssessmentNumber }, {
    assessmentStatus: "approved", approvalDate: at(40), assessmentDate: at(40), approvedBy: people.bob, reviewedBy: people.bob,
    assessmentRequest: request.documentId, sharedWithParticipantsAt: at(60),
  });
  const risk = await reconcile(strapi, "api::csrm-risk.csrm-risk", { riskNumber: F.historyRiskNumber }, {
    ...POST_RELEASE_RESET,
    assessment: assessment.documentId, treatmentAction: "Accept", riskOwner: people.maya, residualRating: "Low", inherentRating: "Low",
    riskStatement: "Phase 20 history fixture", treatmentPlan: "Accepted within appetite.", acceptanceState: "decided",
    decisionReviewDate: addUtcDays(today, 365), decisionReviewOutcome: null, closureDate: null,
  });

  const rounds = service(strapi, "api::csrm-assessment-round.csrm-assessment-round");
  const onAssessment = { assessment: { documentId: { $eq: assessment.documentId } } };
  const roundOf = async (kind: "response" | "acceptance", times: { openedAt: string; closedAt: string }, close: Record<string, unknown>) => {
    const [existing] = await rounds.findMany({ filters: { ...onAssessment, kind: { $eq: kind }, number: { $eq: 1 } }, limit: 1 });
    if (existing) return rounds.update({ documentId: existing.documentId, data: times });
    return rounds.create({ data: { assessment: assessment.documentId, kind, number: 1, openedBy: people.second, ...times, closedBy: people.second, ...close } });
  };
  const responseRound = await roundOf("response", { openedAt: at(60), closedAt: at(50) }, { message: "Please confirm the risk and its owner.", outcome: "closed" });
  const acceptanceRound = await roundOf("acceptance", { openedAt: at(45), closedAt: at(40) }, { outcome: "completed" });

  const responses = service(strapi, "api::csrm-round-response.csrm-round-response");
  const [response] = await responses.findMany({ filters: { round: { documentId: { $eq: responseRound.documentId } } }, limit: 1 });
  const answered = { savedAt: at(55), submittedAt: at(55) };
  if (response) await responses.update({ documentId: response.documentId, data: answered });
  else {
    await responses.create({ data: {
      round: responseRound.documentId, assessment: assessment.documentId, responder: people.maya, status: "submitted", nothingToAdd: false, ...answered,
      partsAtOpening: { schemaVersion: 1, parts: ["requestor", "risk-owner"], ownedRiskIds: [risk.documentId] },
    } });
  }

  const decisions = service(strapi, DECISION_UID);
  const [decided] = await decisions.findMany({ filters: { risk: { documentId: { $eq: risk.documentId } } }, limit: 1 });
  if (!decided) {
    await decisions.create({ data: {
      risk: risk.documentId, assessment: assessment.documentId, round: acceptanceRound.documentId, actor: people.maya, part: "risk-owner", act: "decide",
      choice: "Accept", rationale: "Low and within appetite; accepted until the next review.", residualRating: "Low", authority: acceptanceAuthority("Low"),
      reviewDate: addUtcDays(today, 365), fingerprint: decisionFingerprint(risk), fingerprintVersion: DECISION_FINGERPRINT_VERSION, snapshot: decisionSnapshot(risk),
      revision: 1, recordedAt: at(42),
    } });
  }
}

let queue: Promise<void> = Promise.resolve();

/** At each start, behind the CSRM UAT fixtures flag, before the start-up reminder run. */
export function seedTreatmentReminders(strapi: Core.Strapi, now: Date = new Date()): Promise<void> {
  if (!csrmUatFixturesEnabled()) return Promise.resolve();
  const run = queue.then(() => reconcileTreatmentReminders(strapi, now), () => reconcileTreatmentReminders(strapi, now));
  queue = run.catch(() => undefined);
  return run;
}
