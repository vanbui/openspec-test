import { statusLabel } from '@/components/csrm/status-badge';

/*
 * Phase 20 (20-16; D-08 to D-10, D-13; 20-UI-SPEC "Voice, formats and shared copy rules", §1, §3.2): the treatment
 * panel's words and decisions, zod-free and outside JSX. Due phrases come from the served due state and date, never a
 * date the page works out itself; a treatment that is already Overdue never also carries the urgency badge (UI-D1); and
 * the acts drawn are exactly the server's allowed acts (D-13: navigation visibility is not authorisation).
 */

export type TreatmentProgress = 'Not Started' | 'In Progress' | 'Complete';
export type TreatmentStatus = 'Not Started' | 'In Progress' | 'Overdue' | 'Complete';
export type TreatmentDueState = 'overdue' | 'due-soon' | 'later' | 'no-target-date' | 'complete-or-closed' | 'not-tracked';

/** The tracking facts the panel reads (TreatmentTracking), typed here so client modules import no schema. */
export type TrackingFacts = Readonly<{
  riskId: string;
  applicable: boolean;
  tracked: boolean;
  closed: boolean;
  progress: TreatmentProgress;
  progressRecordedInCsrm: boolean;
  status: TreatmentStatus | null;
  dueState: TreatmentDueState;
  resolveDate: string | null;
  plan: string | null;
  treatmentOwner: Readonly<{ documentId: string; displayName: string | null }> | null;
  completion: Readonly<{
    at: string;
    by: Readonly<{ documentId: string; displayName: string | null }> | null;
    part: 'treatment-owner' | 'risk-owner' | 'executive-approver' | 'control-owner' | 'security-analyst' | null;
    statement: string | null;
  }> | null;
  lastProgressUpdate: Readonly<{ at: string; by: Readonly<{ documentId: string; displayName: string | null }> | null }> | null;
}>;

/** The treatment acts the owner read can allow (record 1's order). */
export const TREATMENT_ACTS = Object.freeze([
  'set-progress',
  'add-note',
  'complete',
  'undo-completion',
  'reopen-treatment',
  'change-resolve-date',
  'change-plan',
  'change-treatment-owner',
  'add-evidence',
  'review-decision',
] as const);
export type TreatmentAct = (typeof TREATMENT_ACTS)[number];

const DAY_MS = 86_400_000;
const calendarDate = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function isCalendarDate(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** An X-3 calendar date (`12 Mar 2027`), with no zone. */
export function formatTreatmentDate(value: string): string {
  return calendarDate.format(new Date(`${value}T00:00:00Z`));
}

function wholeDaysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/**
 * The one due phrase: `Overdue by {n} {day|days}`, `Due today`, `Due in {n} {day|days}`, `Resolve by {date}` or `No
 * resolve date`, from the served due state, the resolve date and the server's UTC today.
 */
export function duePhrase(dueState: TreatmentDueState, resolveDate: string | null, today: string): string {
  if (!isCalendarDate(resolveDate)) return 'No resolve date';
  if (dueState === 'no-target-date') return 'No resolve date';
  if (dueState === 'overdue' && isCalendarDate(today)) return `Overdue by ${days(Math.max(1, wholeDaysBetween(resolveDate, today)))}`;
  if (dueState === 'due-soon' && isCalendarDate(today)) {
    const ahead = wholeDaysBetween(today, resolveDate);
    return ahead <= 0 ? 'Due today' : `Due in ${days(ahead)}`;
  }
  return `Resolve by ${formatTreatmentDate(resolveDate)}`;
}

export type StatusLine = Readonly<{
  /** The treatment status badge's value, or null when the treatment is not tracked. */
  status: TreatmentStatus | null;
  /** `due-soon` only while the treatment is due soon and neither Overdue nor Complete (UI-D1: no double signal). */
  urgency: 'due-soon' | null;
  /** `{progress} · {due phrase}`. */
  caption: string;
}>;

/** The status line: the badge, the urgency only when due soon, and the caption. */
export function statusLine(tracking: Pick<TrackingFacts, 'status' | 'progress' | 'dueState' | 'resolveDate'>, today: string): StatusLine {
  const status = tracking.status;
  const urgency = tracking.dueState === 'due-soon' && status !== 'Overdue' && status !== 'Complete' && tracking.progress !== 'Complete' ? 'due-soon' : null;
  const progress = statusLabel('treatment', tracking.progress);
  const caption = tracking.progress === 'Complete' ? progress : `${progress} · ${duePhrase(tracking.dueState, tracking.resolveDate, today)}`;
  return { status, urgency, caption };
}

/**
 * The facts after an optimistic progress change: the progress the person chose, and a status that follows it, except that
 * an Overdue treatment stays Overdue until its date moves (20-UI-SPEC §4.1).
 */
export function withProgress(tracking: TrackingFacts, progress: Exclude<TreatmentProgress, 'Complete'>): TrackingFacts {
  return { ...tracking, progress, status: tracking.status === 'Overdue' ? 'Overdue' : progress };
}

/** The acts the server allows this viewer, as a set the panel reads; an unknown name is dropped. */
export function visibleTreatmentActs(allowedActs: readonly string[]): ReadonlySet<TreatmentAct> {
  const known = new Set<string>(TREATMENT_ACTS);
  return new Set(allowedActs.filter((act): act is TreatmentAct => known.has(act)));
}

/**
 * The completion a reopening names as its base (D-10): the served completion's time, or null when none is served. An
 * earlier release stored Complete holds no completion record (D-07), so the reopening says so (Phase 22 ruling 13,
 * docs/contract-gaps/phase-20-followup-amendment.md item 3); Strapi matches a null base only while no completion is
 * stored, and with one stored it is 409 TREATMENT_CHANGED.
 */
export function reopeningBaseOf(tracking: Pick<TrackingFacts, 'completion'>): string | null {
  return tracking.completion?.at ?? null;
}

/** Until when the completer may undo a completion (the server's 120 seconds after completedAt). */
export function completionUndoUntil(completion: Pick<NonNullable<TrackingFacts['completion']>, 'at'>): Date {
  return new Date(Date.parse(completion.at) + 120_000);
}

/** `Not started` and `In progress`, the progress control's two segments. */
export function progressOptions(): ReadonlyArray<Readonly<{ value: Exclude<TreatmentProgress, 'Complete'>; label: string }>> {
  return [
    { value: 'Not Started', label: statusLabel('treatment', 'Not Started') },
    { value: 'In Progress', label: statusLabel('treatment', 'In Progress') },
  ];
}

/**
 * §3.2 (WT-16): what a released risk's Treatment section holds: the tracking panel for a tracked treatment, the accepted
 * line only for an accepted risk, and nothing for a risk released with no treatment action (D-09), which no line names.
 */
export function treatmentSectionOf(treatmentAction: string | null | undefined, applicable: boolean): 'tracked' | 'accepted' | 'none' {
  if (treatmentAction === 'Accept') return 'accepted';
  return applicable ? 'tracked' : 'none';
}

/**
 * §3.5 (WT-10; 14 §3.4; D-18): an evidence file's state in Phase 14's file mapping: a removed file reads `removed`, and an
 * active one its screening state; only an `available` file (active and clean) can be downloaded.
 */
export function evidenceFileState(file: Readonly<{ removedAt: string | null; scanStatus: 'pending' | 'clean' | 'blocked' }>): 'available' | 'pending' | 'blocked' | 'removed' {
  if (file.removedAt !== null) return 'removed';
  return file.scanStatus === 'clean' ? 'available' : file.scanStatus;
}

/* ---- Phase 20 (20-17; D-17; X-64; 20-UI-SPEC §5): the decision review's words ---- */

export type ReviewPart = 'risk-owner' | 'executive-approver';
export type DecisionReviewFacts = Readonly<{
  date: string | null;
  state: 'not-confirmed' | 'reviewer-missing' | 'overdue' | 'due' | 'due-soon' | 'later';
  opensOn: string | null;
  intervalMonths: number | null;
  /** The last confirmation both reads serve (who, when, the outcome); absent or null before the first. */
  lastConfirmation?: Readonly<{ by: Readonly<{ documentId: string; displayName: string | null }> | null; at: string; outcome: string | null }> | null;
  /**
   * 22-09 (ruling 12; follow-up item 7): the reviews before the latest, newest first and at most 50, and how many there are;
   * both reads serve them, so the owner page and the register detail list them alike (22-22).
   */
  earlierReviews?: readonly EarlierDecisionReview[];
  earlierReviewCount?: number;
}>;

export type EarlierDecisionReview = Readonly<{
  outcome: 'confirmed' | 'not-confirmed';
  exception: boolean;
  reviewer: Readonly<{ documentId: string; displayName: string | null }> | null;
  part: ReviewPart;
  reviewedAt: string;
  rationale: string | null;
}>;


const REVIEW_PART_WORDS: Readonly<Record<ReviewPart, string>> = { 'risk-owner': 'risk owner', 'executive-approver': 'executive approver' };

export type DecisionReviewer = Readonly<{ part: ReviewPart | null; name: string | null; exception: boolean }>;

/**
 * Who reviews a standing acceptance or exception (D-17; record 1, "Decision Reviews"), as Strapi serves it on both decision
 * reviews (22-26; ruling 11; follow-up item 4): the person the review act admits first under the current appetite and the
 * part they hold, or no part and no name when nobody can. The web keeps no copy of the appetite's rule, so the owner page
 * and the register detail follow the Admin's appetite. A served review of a risk that is not a standing Accept is an
 * exception's, since only an exception makes a Treat risk reviewable. Null when the read serves no decision review.
 */
export function servedDecisionReviewer(
  review: Readonly<{ reviewerPart: ReviewPart | null; reviewerName: string | null }> | null,
  treatmentAction: string | null,
): DecisionReviewer | null {
  if (!review) return null;
  return { part: review.reviewerPart, name: review.reviewerName, exception: treatmentAction !== 'Accept' };
}

/** A reviewing part in running text (§15 Y3's `as {part}`). */
export const reviewPartWords = (part: ReviewPart): string => REVIEW_PART_WORDS[part];

/**
 * §5's `Last confirmed by {name} · {part} · {date}` (WT-13): the person the read serves as the last to confirm, and the
 * part they hold on the risk now when the page knows it (a person no longer holding one is named without a part). A
 * review never confirmed, last not confirmed, or confirmed by someone the read does not name, shows no line.
 */
export function lastConfirmationOf(
  review: DecisionReviewFacts,
  people: Readonly<{ riskOwner?: string | null; executiveApprover?: string | null }> = {},
): { name: string; part: ReviewPart | null; at: string } | null {
  const last = review.lastConfirmation;
  const name = last?.by?.displayName?.trim();
  if (!last || last.outcome === 'not-confirmed' || !name) return null;
  const id = last.by?.documentId;
  const part: ReviewPart | null = id === undefined ? null : id === people.riskOwner ? 'risk-owner' : id === people.executiveApprover ? 'executive-approver' : null;
  return { name, part, at: last.at };
}

/** The date `months` calendar months after `date`, clamped to the month's last day. */
export function addCalendarMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

/** Whether the review is open for its reviewer now (within its lead, on its date or after it). */
export function reviewOpen(review: DecisionReviewFacts): boolean {
  return review.state === 'due-soon' || review.state === 'due' || review.state === 'overdue';
}

/**
 * §5's served authority line for this viewer: the reviewer's own line (not yet open, or open), the risk owner's line
 * when the executive approver reviews, nobody eligible (no reviewer served), or the reader's line. A served reviewer
 * whose name is missing reads `Name not available` (22-UI-SPEC pilot amendment 1).
 */
export function reviewAuthorityLine(input: Readonly<{
  rating: string;
  reviewerPart: ReviewPart | null;
  reviewerName: string | null;
  viewerParts: readonly string[];
  review: DecisionReviewFacts;
  exception: boolean;
}>): string {
  const { rating, reviewerPart, reviewerName, viewerParts, review, exception } = input;
  if (review.state === 'reviewer-missing' || reviewerPart === null) return `No one can review this risk until a Security Analyst reassesses it: it’s rated ${rating} and has no executive approver who can act.`;
  if (viewerParts.includes(reviewerPart)) {
    const lead = `You review this ${rating} risk as its ${REVIEW_PART_WORDS[reviewerPart]}.`;
    if (!reviewOpen(review) && review.opensOn) return `${lead} You can review it from ${formatTreatmentDate(review.opensOn)}.`;
    if (review.intervalMonths) return `${lead} Confirming renews the ${exception ? 'exception' : 'acceptance'} for ${review.intervalMonths} months.`;
    return lead;
  }
  const name = reviewerName?.trim() || 'Name not available';
  if (reviewerPart === 'executive-approver' && viewerParts.includes('risk-owner')) return `${name}, the executive approver, reviews this ${rating} risk.`;
  return `${name} reviews this ${rating} risk as its ${REVIEW_PART_WORDS[reviewerPart]}.`;
}
