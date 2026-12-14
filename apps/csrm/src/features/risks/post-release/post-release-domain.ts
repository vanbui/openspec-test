import type { OwnerSearchInput, OwnerSearchResult } from '../../assessments/owner-combobox';
import type { ServedScale } from '../../risk-table/risk-scale-domain';
import type { TreatmentEvidenceList } from '../../treatment/evidence-service';
import { servedDecisionReviewer, type DecisionReviewer } from '../../treatment/treatment-domain';
import type { ProgressNote } from '../../treatment/treatment-schema';
import type { RiskDetail } from '../risk-schema';

/*
 * Phase 20 (20-22; D-13, D-15, D-17; G-1, G-11; 20-UI-SPEC §5, §7, §7.5): the register risk detail's post-release facts as
 * the page draws them, taken only from what the server sent. Plain and zod-free, with no directive, so the risk detail
 * loads it in its first load at a few hundred bytes. Strapi decides every act; nothing here allows one.
 */

/** The parts that withhold the analyst acts (G-11; D-13), in the server's order. A control owner is not withheld. */
export const WITHHOLDING_PARTS = ['risk-owner', 'executive-approver', 'treatment-owner'] as const;
export type WithholdingPart = (typeof WITHHOLDING_PARTS)[number];

/** The part §7.5's line names: the first withholding part the viewer holds, or null when they hold none. */
export function withholdingPartOf(parts: readonly string[]): WithholdingPart | null {
  return WITHHOLDING_PARTS.find((part) => parts.includes(part)) ?? null;
}

/** What the page reads beside a released risk's detail for its post-release panel (20-22), on the server. */
export type PostReleaseReads = {
  /** The treatment's progress notes, oldest first; null when they could not be read, which leaves the list out. */
  notes: readonly ProgressNote[] | null;
  /** The treatment's evidence; null when it could not be read, which leaves the list out. */
  evidence: TreatmentEvidenceList | null;
  /** The withholding part the analyst holds (G-11), for §7.5's line; null otherwise. */
  withheldPart: WithholdingPart | null;
  /** The server's UTC calendar date, for the due phrase. */
  today: string;
  /** The assessment's published scale for the residual review's matrix (X-57); null when no review is offered or it could not be read. */
  riskScale?: ServedScale | null;
  /** The person search a treatment owner change uses; absent, no owner change is drawn. */
  searchOwners?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

/** A part in running text (§7.5, §15 Y2). */
export const PART_WORDS: Readonly<Record<WithholdingPart, string>> = Object.freeze({
  'risk-owner': 'risk owner',
  'executive-approver': 'executive approver',
  'treatment-owner': 'treatment owner',
});

/** Whether a risk detail carries the post-release block: released, active and served with its tracking facts (20-10). */
export function hasPostRelease(detail: RiskDetail): boolean {
  return detail.parentLock === 'released' && detail.withdrawal === null && detail.tracking !== null;
}

/**
 * The header's governance act (D-15; §7): `close` for an open risk and `reopen` for a closed one, each only when the server
 * allows it and never for an analyst whom separation of duties withholds (§7.5), else null.
 */
export function closureActOf(detail: RiskDetail): 'close' | 'reopen' | null {
  if (!hasPostRelease(detail) || detail.withheldReason !== null) return null;
  if (detail.closure === null) return detail.allowedActs.includes('close-risk') ? 'close' : null;
  return detail.allowedActs.includes('reopen-risk') ? 'reopen' : null;
}

/** Whether closing would leave a tracked treatment incomplete, so the confirmation says so (§7.2). */
export function treatmentIncomplete(detail: RiskDetail): boolean {
  const tracking = detail.tracking;
  return tracking !== null && tracking.applicable && detail.treatmentAction !== 'Accept' && tracking.progress !== 'Complete';
}

/**
 * Who reviews a standing acceptance or exception (§5, read-only for analysts), as Strapi serves it on the detail's decision
 * review (22-26; ruling 11): the person the review act admits and the part they hold, the owner page's one reading
 * (treatment-domain's servedDecisionReviewer). Null when the detail serves no decision review.
 */
export function registerDecisionReviewerOf(detail: RiskDetail): DecisionReviewer | null {
  return servedDecisionReviewer(detail.decisionReview, detail.treatmentAction);
}

/** Whether the analyst may record what the server allows on this open, unwithheld risk now (D-14, D-16). */
export function analystMayAct(detail: RiskDetail, act: 'record-residual-review' | 'record-control-delivery'): boolean {
  return hasPostRelease(detail) && detail.withheldReason === null && detail.closure === null && detail.allowedActs.includes(act);
}

/** D-16: the moves a control's status may make after release, as Strapi allows them; none from any other status. */
const DELIVERY_MOVES: Readonly<Record<string, readonly ('Implemented' | 'Retired')[]>> = Object.freeze({ Planned: ['Implemented', 'Retired'], Existing: ['Retired'] });

export function deliveryMovesOf(status: string | null): readonly ('Implemented' | 'Retired')[] {
  return status ? DELIVERY_MOVES[status] ?? [] : [];
}

/**
 * §7.1's lines for a residual review that takes the rating to `rating`: an unchanged rating is still recorded; a rating the
 * appetite does not make the executive approver's exception ends a time-limited exception (Strapi clears it); and an
 * accepted risk raised to a rating the appetite gives an executive approver, with none named, leaves nobody able to review
 * its acceptance. 22 verification gap 1 (P22-E3; D-14): both read the appetite's served ratings (`exceptionRatings`,
 * `executiveApproverRatings`), never fixed ones. The exception line keeps 20 §7.1's words, naming the lowest exception
 * rating (Critical under the defaults); with no exception rating at all it names the new rating instead. WT-15: the
 * detail does not carry the risk's executive approver, so the last line rests on the one served fact that settles it:
 * the review is already `reviewer-missing`, which Strapi serves only when no executive approver who can act is named
 * (decisionReviewers). Where the detail can't know, the line is left out rather than guessed. A review that keeps a rating
 * the appetite no longer makes an exception rating says so instead of naming a move (22 review F LW-07).
 */
export function residualReviewLines(detail: RiskDetail, rating: string | null): string[] {
  const lines: string[] = [];
  if (rating !== null && rating === detail.residualRating) lines.push(`The rating stays ${rating}. The review is still recorded.`);
  const exceptionRatings: readonly string[] = detail.exceptionRatings;
  if (detail.isExempted === true && rating !== null && !exceptionRatings.includes(rating)) {
    const lowest = exceptionRatings[0];
    /* 22 review F LW-07: a review that keeps the rating takes the risk nowhere; the appetite has changed under it. */
    lines.push(rating === detail.residualRating
      ? `The appetite no longer allows an exception at ${rating}, so its time-limited exception ends.`
      : lowest === undefined
        ? `This review takes ${detail.riskNumber} to ${rating}, so its time-limited exception ends.`
        : `This review takes ${detail.riskNumber} below ${lowest}, so its time-limited exception ends.`);
  }
  const noApprover = detail.decisionReview?.state === 'reviewer-missing';
  const approverRatings: readonly string[] = detail.executiveApproverRatings;
  if (detail.treatmentAction === 'Accept' && rating !== null && rating !== detail.residualRating && approverRatings.includes(rating) && noApprover) {
    lines.push('No one will be able to review its acceptance until it’s reassessed, because it has no executive approver.');
  }
  return lines;
}
