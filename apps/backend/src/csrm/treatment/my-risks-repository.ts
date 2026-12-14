/*
 * "My risks and treatments" (Phase 20 D-20, D-21; record 1, "Owner Reads"): the risks a person holds a part on, scoped
 * by Strapi. The population is the risk's-people SQL twin for released risks (applyRiskPersonPredicate, withdrawn
 * excluded) and, before release, the risks of a shared assessment (the gate is open) the person owns or approves, so a
 * person never sees a risk they hold no part on. A person's own list is bounded (MY_RISKS_MAX), so its items, filters,
 * sort and pages are decided in memory from one load, read in a bounded number of queries whatever the person's count
 * (one risk at a time made the Requestor layout's summary count slow, 20-21). The server words nothing in prose: the web labels.
 */
import type { Knex } from "knex";

import { loadAcceptanceReadFacts } from "../../api/csrm-assessment/services/acceptance-rounds";
import { PARTICIPATION_SQL_NAMES } from "../../api/csrm-assessment/services/assessment-participation";
import { ASSESSMENT_RISK_LIST_POPULATE, projectParticipantRiskWithDecision } from "../../api/csrm-assessment/services/assessment-scope";
import { isReleasedAssessment } from "../../api/csrm-assessment/services/released-assessment-read";
import { applyActiveRisk, applyUnderAssessmentParent } from "../../api/csrm-risk/services/risk-register";
import { isActiveRisk } from "../active-risk";
import { utcToday } from "../insights/utc-date";
import { isRiskRating } from "../risk-scale";
import { completingActFactsByRisk } from "./analyst-acts";
import { decisionReviewers } from "./decision-review";
import { decisionReviewDateAndState } from "./owner-risk-read";
import { RISK_PARTS, riskPartsOf, type RiskPart } from "./risk-people";
import { applyRiskPersonPredicate, CONTROL_IMPLEMENTATIONS_POPULATE, MAX_CONTROL_IMPLEMENTATIONS, viewerFromState, type LoadedRiskPeople } from "./risk-people-repository";
import { TreatmentActError, treatmentTrackingStateOf } from "./treatment-acts";

export const MY_RISKS_PAGE_SIZE = 25;
export const MY_RISKS_PAGE_SIZE_MAX = 100;
/**
 * The most risks one person's list loads from each population read (released, and before release): a bound, not a page.
 * The list is bounded: past it, each read keeps the person's oldest risks by row id (BT-16), the same ones every time,
 * and the list's total and the summary count only what was loaded. No person is expected near it.
 */
export const MY_RISKS_MAX = 1_000;

const SHOWS = ["needs-you", "open", "closed"] as const;
const STATUSES = ["Not Started", "In Progress", "Overdue", "Complete", "not-tracked"] as const;
const DUE_STATES = ["overdue", "due-soon", "later", "no-target-date"] as const;
const STAGES = ["under-assessment", "released"] as const;
const SORTS = ["needs-you", "risk", "residual-rating", "resolve-by", "review-by"] as const;

export type MyRisksQuery = Readonly<{
  show: typeof SHOWS[number];
  part?: RiskPart;
  status?: typeof STATUSES[number];
  dueState?: typeof DUE_STATES[number];
  stage?: typeof STAGES[number];
  assessment?: string;
  q?: string;
  sort: typeof SORTS[number];
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}>;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
const invalid = (): never => { throw new TreatmentActError(400, "CSRM my risks query is invalid."); };

function one(query: RecordValue, key: string): string | undefined {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string") return invalid();
  return value;
}

/** The closed query: anything outside it is 400. */
export function parseMyRisksQuery(input: unknown, options: { paged?: boolean } = {}): MyRisksQuery {
  const query = isRecord(input) ? input : {};
  const allowed = ["show", "part", "status", "dueState", "stage", "assessment", "q", "sort", ...(options.paged === false ? ["format", "timeZone"] : ["page", "pageSize"])];
  if (Object.keys(query).some((key) => !allowed.includes(key))) invalid();
  const pick = <T extends string>(key: string, values: readonly T[]): T | undefined => {
    const value = one(query, key);
    if (value === undefined) return undefined;
    return (values as readonly string[]).includes(value) ? value as T : invalid();
  };
  const sortRaw = one(query, "sort") ?? "needs-you";
  const [sortKey, direction = "asc"] = sortRaw.split(":");
  if (!(SORTS as readonly string[]).includes(sortKey) || (direction !== "asc" && direction !== "desc")) invalid();
  const number = (key: string, fallback: number, max: number) => {
    const value = one(query, key);
    if (value === undefined) return fallback;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max && String(parsed) === value ? parsed : invalid();
  };
  const q = one(query, "q");
  if (q !== undefined && (q.trim().length < 1 || q.length > 200)) invalid();
  const assessment = one(query, "assessment");
  if (assessment !== undefined && (assessment.length < 1 || assessment.length > 255)) invalid();
  return {
    show: pick("show", SHOWS) ?? "open",
    ...(pick("part", RISK_PARTS) ? { part: pick("part", RISK_PARTS) } : {}),
    ...(pick("status", STATUSES) ? { status: pick("status", STATUSES) } : {}),
    ...(pick("dueState", DUE_STATES) ? { dueState: pick("dueState", DUE_STATES) } : {}),
    ...(pick("stage", STAGES) ? { stage: pick("stage", STAGES) } : {}),
    ...(assessment ? { assessment } : {}),
    ...(q ? { q: q.trim() } : {}),
    sort: sortKey as typeof SORTS[number],
    direction: direction as "asc" | "desc",
    page: number("page", 1, 1_000_000),
    pageSize: number("pageSize", MY_RISKS_PAGE_SIZE, MY_RISKS_PAGE_SIZE_MAX),
  };
}

type Connection = (table: string) => Knex.QueryBuilder;

/**
 * The ids of the risks this person may list: released with a part, and under a shared assessment they own or approve.
 * Each read is ordered by the risk's row id before its MY_RISKS_MAX bound (BT-16), so what a bounded list keeps is defined.
 */
async function populationIds(strapi: unknown, viewerDocumentId: string): Promise<string[]> {
  const connection = (strapi as { db: { connection: Connection } }).db.connection;
  const released = connection("csrm_risks as r").select("r.document_id").orderBy("r.id", "asc").limit(MY_RISKS_MAX) as Knex.QueryBuilder;
  applyRiskPersonPredicate(strapi, released, viewerDocumentId);
  const { riskOwnerLink, executiveApproverLink, riskAssessmentLink, assessments, gateColumn } = PARTICIPATION_SQL_NAMES;
  // The viewer's row id, read through the Document Service (iam's write discipline admits no builder on the user table).
  const viewer = await (strapi as { documents: (uid: string) => { findOne: (q: Record<string, unknown>) => Promise<Record<string, unknown> | null> } })
    .documents("api::idambox-user.idambox-user").findOne({ documentId: viewerDocumentId, fields: ["documentId"] });
  const viewerRowId = typeof viewer?.id === "number" ? viewer.id : null;
  const before = connection("csrm_risks as r").select("r.document_id").orderBy("r.id", "asc").limit(MY_RISKS_MAX) as Knex.QueryBuilder;
  before.where((named) => {
    for (const [index, link] of [riskOwnerLink, executiveApproverLink].entries()) {
      const exists = (linked: Knex.QueryBuilder) => {
        linked.from(`${link.table} as mr_l${index}`)
          .whereRaw(`mr_l${index}.${link.from} = r.id`).where(`mr_l${index}.${link.to}`, viewerRowId ?? -1).select(`mr_l${index}.id`);
      };
      if (index === 0) named.whereExists(exists);
      else named.orWhereExists(exists);
    }
  });
  before.whereExists((gate) => {
    gate.from(`${riskAssessmentLink.table} as mr_ra`).join(`${assessments} as mr_a`, "mr_a.id", `mr_ra.${riskAssessmentLink.to}`)
      .whereRaw(`mr_ra.${riskAssessmentLink.from} = r.id`).whereNotNull(`mr_a.${gateColumn}`).select("mr_ra.id");
  });
  applyUnderAssessmentParent(before as never);
  applyActiveRisk(before as never);
  const rows = [...(await released) as Array<{ document_id: string }>, ...(await before) as Array<{ document_id: string }>];
  return [...new Set(rows.map((row) => row.document_id))];
}

export type MyRiskItem = RecordValue;

const RATING_ORDER = ["Low", "Moderate", "High", "Critical"];

/** The most risks one batched read filters on: well under SQLite's bound-variable limit. */
const READ_BATCH = 200;

const PERSON = { fields: ["documentId"] } as const;
const NAMED_PERSON = { fields: ["documentId", "displayName"] } as const;

/*
 * One read for a batch of risks: what loadRiskPeople and loadReviewRisk read per risk, less what an item never shows
 * (the assigned analyst, the participation facts). The assessment is read whole, because its gate is a private
 * attribute a `fields` list refuses; its releasing analyst and its request's status are what the released rule reads.
 */
const MY_RISK_POPULATE = {
  closedBy: NAMED_PERSON,
  treatmentOwner: NAMED_PERSON,
  treatmentCompletedBy: NAMED_PERSON,
  riskOwner: PERSON,
  executiveApprover: PERSON,
  // Security audit S1-U-2: by implementation id, so the first MAX_CONTROL_IMPLEMENTATIONS are loadRiskPeople's.
  controlImplementations: CONTROL_IMPLEMENTATIONS_POPULATE,
  assessment: { populate: { approvedBy: PERSON, assessmentRequest: { fields: ["documentId", "requestStatus"] } } },
} as const;

type RiskDocuments = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

function idOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

async function findRisks(strapi: unknown, ids: readonly string[], populate: RecordValue): Promise<Map<string, RecordValue>> {
  const risks = new Map<string, RecordValue>();
  const documents = (strapi as { documents: (uid: string) => RiskDocuments }).documents("api::csrm-risk.csrm-risk");
  for (let start = 0; start < ids.length; start += READ_BATCH) {
    const batch = ids.slice(start, start + READ_BATCH);
    for (const risk of await documents.findMany({ filters: { documentId: { $in: batch } }, populate, limit: batch.length })) {
      const id = idOf(risk);
      // The active-risk rule at the read (D-14): a withdrawn Risk is never one of my risks, so it is dropped here.
      if (id && isActiveRisk(risk)) risks.set(id, risk);
    }
  }
  return risks;
}

type MyRiskFacts = Readonly<{ loaded: LoadedRiskPeople; risk: RecordValue; assessmentNumber: string | null }>;

/** loadRiskPeople's answer from a batched risk, or null where it answers null (a broken record). */
function loadedOf(riskDocumentId: string, risk: RecordValue): MyRiskFacts | null {
  const assessment = isRecord(risk.assessment) ? risk.assessment : null;
  const request = assessment && isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  const assessmentDocumentId = idOf(assessment);
  const requestDocumentId = idOf(request);
  if (!assessment || !assessmentDocumentId || !request || !requestDocumentId) return null;
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations.slice(0, MAX_CONTROL_IMPLEMENTATIONS) : [];
  const controlOwners = [...new Set(implementations.map((implementation) => idOf(isRecord(implementation) ? implementation.controlOwner : null)).filter((id): id is string => id !== null))];
  return {
    loaded: {
      riskDocumentId,
      assessmentDocumentId,
      requestDocumentId,
      released: isReleasedAssessment(assessment),
      closed: risk.closureDate !== null && risk.closureDate !== undefined,
      withdrawn: !isActiveRisk(risk),
      treatmentAction: typeof risk.treatmentAction === "string" ? risk.treatmentAction : null,
      requestorDocumentId: null,
      assignedAnalystDocumentId: null,
      people: { riskOwner: idOf(risk.riskOwner), executiveApprover: idOf(risk.executiveApprover), treatmentOwner: idOf(risk.treatmentOwner), controlOwners },
      participation: null,
    },
    risk,
    assessmentNumber: text(assessment.assessmentNumber),
  };
}

type NeedsYou = "decision" | "overdue" | "due-soon" | "review" | null;
type MyRiskEntry = { item: MyRiskItem; needsYou: NeedsYou };

const NO_COMPLETING_ACT = Object.freeze({ reviewDate: null, hasRows: false });

/** One released risk's item, from its batched facts: no read. */
function releasedItemFacts(viewerDocumentId: string, facts: MyRiskFacts, parts: RiskPart[], completing: { reviewDate: string | null; hasRows: boolean }, today: string) {
  const { loaded, risk: review } = facts;
  const state = treatmentTrackingStateOf(loaded, review, today);
  const tracking = { applicable: state.applicable, status: state.status, progress: state.progress, dueState: state.dueState, resolveDate: state.resolveDate };
  const reviewer = isRiskRating(review.residualRating)
    ? decisionReviewers({ residualRating: review.residualRating, riskOwner: loaded.people.riskOwner, executiveApprover: loaded.people.executiveApprover, eligible: () => true })
    : null;
  // 22 verification gap 3 (P22-E3; 20 §5): a rated risk nobody can review reads reviewer-missing, as its owner page and
  // the register read it; an unrated one keeps its date's state (22-26 decision 1).
  const projected = decisionReviewDateAndState(loaded, review, completing, today, reviewer?.missing ?? false);
  const decisionReview = projected.state === "not-applicable" ? null : projected;
  let nextStep: string | null = null;
  let needsYou: NeedsYou = null;
  const reviews = decisionReview && reviewer?.allowed.includes(viewerDocumentId) && ["due-soon", "due", "overdue", "not-confirmed"].includes(decisionReview.state);
  if (reviews) {
    nextStep = review.isExempted === true ? "renew-exception" : "review-acceptance";
    if (["due-soon", "due", "overdue"].includes(decisionReview.state)) needsYou = "review";
  } else if (state.tracked && parts.some((part) => part === "treatment-owner" || part === "risk-owner")) {
    nextStep = "update-treatment";
  }
  if (parts.includes("treatment-owner") && state.tracked && (state.dueState === "overdue" || state.dueState === "due-soon")) needsYou = needsYou ?? state.dueState;
  return { tracking, decisionReview, nextStep, needsYou };
}

function itemOf(viewerDocumentId: string, facts: MyRiskFacts, parts: RiskPart[], step: Readonly<{ tracking: RecordValue | null; decisionReview: RecordValue | null; nextStep: string | null }>): MyRiskItem {
  const { loaded, risk: review } = facts;
  const owner = isRecord(review.treatmentOwner) ? review.treatmentOwner : null;
  return {
    id: loaded.riskDocumentId,
    riskNumber: text(review.riskNumber),
    riskStatement: text(review.riskStatement),
    parts,
    residualRating: text(review.residualRating),
    stage: loaded.released ? "released" : "under-assessment",
    closed: loaded.closed,
    tracking: step.tracking,
    treatmentOwner: owner ? { documentId: String(owner.documentId), displayName: text(owner.displayName), isViewer: owner.documentId === viewerDocumentId } : null,
    decisionReview: step.decisionReview,
    nextStep: step.nextStep,
    assessment: { id: loaded.assessmentDocumentId, assessmentNumber: facts.assessmentNumber },
    destination: loaded.released ? "owner-page" : "decision-view",
  };
}

/**
 * Every item of the person's list, read in a bounded number of queries whatever the count: the population, one risk
 * read and one decision-row read per READ_BATCH risks, and, for the risks still under assessment, one risk read per
 * batch and one acceptance read per assessment (never one per risk). The list and its summary read the same items, so
 * the summary's needsYou is the needs-you list's total (BT-09, WA-03; X-10).
 */
async function allItems(strapi: unknown, state: unknown, now: Date) {
  const viewer = viewerFromState(state);
  if (!viewer.documentId || viewer.isServiceIdentity) throw new TreatmentActError(403, "CSRM my risks are not available.");
  const viewerDocumentId = viewer.documentId;
  const today = utcToday(now);
  const ids = await populationIds(strapi, viewerDocumentId);
  const risks = await findRisks(strapi, ids, MY_RISK_POPULATE);
  const held: Array<{ facts: MyRiskFacts; parts: RiskPart[] }> = [];
  for (const id of ids) {
    const risk = risks.get(id);
    const facts = risk ? loadedOf(id, risk) : null;
    if (!facts || facts.loaded.withdrawn) continue;
    const parts = riskPartsOf(viewerDocumentId, facts.loaded.people);
    if (parts.length === 0) continue;
    held.push({ facts, parts });
  }
  const releasedIds = held.filter((entry) => entry.facts.loaded.released).map((entry) => entry.facts.loaded.riskDocumentId);
  const completing = await completingActFactsByRisk(strapi, releasedIds);
  const pending = held.filter((entry) => !entry.facts.loaded.released);
  const participantRisks = await findRisks(strapi, pending.map((entry) => entry.facts.loaded.riskDocumentId), { ...ASSESSMENT_RISK_LIST_POPULATE, executiveApprover: true });
  const acceptance = new Map<string, Awaited<ReturnType<typeof loadAcceptanceReadFacts>>>();
  for (const assessmentId of new Set(pending.map((entry) => entry.facts.loaded.assessmentDocumentId))) {
    acceptance.set(assessmentId, await loadAcceptanceReadFacts(strapi as never, assessmentId));
  }
  const items: MyRiskEntry[] = [];
  for (const { facts, parts } of held) {
    const { loaded } = facts;
    if (loaded.released) {
      const step = releasedItemFacts(viewerDocumentId, facts, parts, completing.get(loaded.riskDocumentId) ?? NO_COMPLETING_ACT, today);
      items.push({ item: itemOf(viewerDocumentId, facts, parts, step), needsYou: step.needsYou });
      continue;
    }
    let nextStep: string | null = null;
    let needsYou: NeedsYou = null;
    const risk = participantRisks.get(loaded.riskDocumentId);
    const facts17 = acceptance.get(loaded.assessmentDocumentId);
    const projected = risk && facts17 ? projectParticipantRiskWithDecision(risk, { beingPrepared: false, released: false, acceptance: { facts: facts17, viewerId: viewerDocumentId } }) : null;
    const act = Array.isArray(projected?.viewerActs) ? (projected?.viewerActs as RecordValue[]).find((candidate) => candidate.allowed === true && candidate.pending === true) : undefined;
    if (act) {
      nextStep = act.act === "approve" ? "approve" : typeof act.revisesDecisionId === "string" ? "decide-again" : "decide";
      needsYou = "decision";
    }
    items.push({ item: itemOf(viewerDocumentId, facts, parts, { tracking: null, decisionReview: null, nextStep }), needsYou });
  }
  return { viewer, items };
}

function matches(entry: MyRiskEntry, query: MyRisksQuery): boolean {
  const { item } = entry;
  if (query.show === "needs-you" && entry.needsYou === null) return false;
  if (query.show === "open" && item.closed === true) return false;
  if (query.show === "closed" && item.closed !== true) return false;
  if (query.part && !(item.parts as RiskPart[]).includes(query.part)) return false;
  const tracking = item.tracking as RecordValue | null;
  if (query.status && (query.status === "not-tracked" ? tracking !== null && tracking.applicable === true : tracking?.status !== query.status)) return false;
  if (query.dueState && tracking?.dueState !== query.dueState) return false;
  if (query.stage && item.stage !== query.stage) return false;
  if (query.assessment && (item.assessment as RecordValue).id !== query.assessment) return false;
  if (query.q) {
    const needle = query.q.toLocaleLowerCase("en-AU");
    if (![item.riskNumber, item.riskStatement].some((value) => typeof value === "string" && value.toLocaleLowerCase("en-AU").includes(needle))) return false;
  }
  return true;
}

function sortKey(entry: MyRiskEntry, sort: MyRisksQuery["sort"]): string {
  const { item } = entry;
  switch (sort) {
    case "risk": return String(item.riskNumber ?? "");
    case "residual-rating": return String(RATING_ORDER.indexOf(String(item.residualRating))).padStart(2, "0");
    case "resolve-by": return String((item.tracking as RecordValue | null)?.resolveDate ?? "9999-99-99");
    case "review-by": return String((item.decisionReview as RecordValue | null)?.date ?? "9999-99-99");
    case "needs-you": return `${{ decision: 0, overdue: 1, review: 2, "due-soon": 3 }[entry.needsYou ?? "due-soon"] ?? 9}${entry.needsYou ? "" : "z"}${String(item.riskNumber ?? "")}`;
  }
}

/** GET /v1/my_risks: one page of the person's risks. */
export async function listMyRisks(input: Readonly<{ strapi: unknown; state: unknown; query: unknown; now?: Date; paged?: boolean }>): Promise<{ items: MyRiskItem[]; pagination: { page: number; pageSize: number; pageCount: number; total: number } }> {
  const query = parseMyRisksQuery(input.query, { paged: input.paged });
  const { items } = await allItems(input.strapi, input.state, input.now ?? new Date());
  const filtered = items.filter((entry) => matches(entry, query));
  filtered.sort((left, right) => {
    const order = sortKey(left, query.sort).localeCompare(sortKey(right, query.sort));
    return (query.direction === "desc" ? -order : order) || String(left.item.riskNumber).localeCompare(String(right.item.riskNumber));
  });
  if (input.paged === false) return { items: filtered.map((entry) => entry.item), pagination: { page: 1, pageSize: filtered.length, pageCount: 1, total: filtered.length } };
  const start = (query.page - 1) * query.pageSize;
  return {
    items: filtered.slice(start, start + query.pageSize).map((entry) => entry.item),
    pagination: { page: query.page, pageSize: query.pageSize, pageCount: Math.ceil(filtered.length / query.pageSize), total: filtered.length },
  };
}

/**
 * GET /v1/my_risks/summary: what needs the person. needsYou is the total of the list it opens (`show=needs-you`, X-10),
 * so a decision pending on a risk under assessment is counted in it as the list holds it (20-review BT-09, WA-03); the
 * three named figures stay the treatments overdue and due soon and the reviews due.
 */
export async function summariseMyRisks(input: Readonly<{ strapi: unknown; state: unknown; query?: unknown; now?: Date }>): Promise<{ needsYou: number; overdueTreatments: number; dueSoonTreatments: number; reviewsDue: number }> {
  if (isRecord(input.query) && Object.keys(input.query).length > 0) invalid();
  const { items } = await allItems(input.strapi, input.state, input.now ?? new Date());
  const overdueTreatments = items.filter((entry) => entry.needsYou === "overdue").length;
  const dueSoonTreatments = items.filter((entry) => entry.needsYou === "due-soon").length;
  const reviewsDue = items.filter((entry) => entry.needsYou === "review").length;
  const needsYou = items.filter((entry) => entry.needsYou !== null).length;
  return { needsYou, overdueTreatments, dueSoonTreatments, reviewsDue };
}
