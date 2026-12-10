import { isUtcDate, utcDateToInstant } from "../insights/utc-date";
import { isException, type RiskAppetite, type RiskRating } from "../risk-scale";
import { requireAppetite } from "./decision-sequence";

/*
 * Phase 17.1 (D-36, D-43, D-44; G-13; research "Release and Close", "Review dates and the time zone", Pitfall 5): what
 * release and close writes. Before release the risk's treatment fields hold the analyst's recommendation and the
 * decision lives in its rows; at release each active risk's JDL fields take its valid decision, and the assessment's
 * next review date is the earliest decision review date unless the analyst set an earlier one. Dates are UTC calendar
 * dates through utc-date.ts; the exemption's datetime is the review date's UTC midnight, read back by its UTC date.
 */

export type DecisionToMap = {
  choice: "Accept" | "Treat";
  /** Accept's rationale (required); Treat's optional rationale is not a risk field. */
  rationale: string | null;
  treatmentPlan: string | null;
  treatmentOwnerId: string | null;
  treatmentResolveDate: string | null;
  /** The completing act's review date, `YYYY-MM-DD` (D-36). */
  reviewDate: string | null;
};

export type ReleasedRiskFields = {
  treatmentAction: "Accept" | "Treat";
  treatmentPlan: string;
  treatmentOwner: string | null;
  treatmentResolveDate: string | null;
  treatmentStatus: "Not Started" | null;
  isExempted: boolean;
  exemptionReviewDate: string | null;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/**
 * The risk fields a valid decision writes at release (D-43). Accept: `treatmentAction` Accept, the rationale as
 * `treatmentPlan` (Phase 12 D-11's convention), and the treatment owner, resolve date and status cleared. Treat: the
 * plan, owner and resolve date from the decision, starting `Not Started`. A rating the appetite marks as an exception
 * (Critical by default): `isExempted` true and `exemptionReviewDate` the review date's UTC midnight; otherwise false
 * and cleared. A decision missing what its choice needs is refused, never written in part. Phase 22 (22-07; D-11; ruling
 * 10): the appetite is required, and release passes the closing round's criteria snapshot, so the exception flag is
 * the round's whatever the Admin changed since it opened.
 */
export function mapDecisionToRiskFields(input: { decision: DecisionToMap; rating: RiskRating; appetite: RiskAppetite }): ReleasedRiskFields {
  const { decision } = input;
  const exception = isException(input.rating, requireAppetite(input.appetite));
  let exemptionReviewDate: string | null = null;
  if (exception) {
    if (!isUtcDate(decision.reviewDate)) throw new RangeError("An exception decision needs its review date.");
    exemptionReviewDate = utcDateToInstant(decision.reviewDate).toISOString();
  }
  if (decision.choice === "Accept") {
    const rationale = text(decision.rationale);
    if (rationale === null) throw new RangeError("An Accept decision needs its rationale.");
    return { treatmentAction: "Accept", treatmentPlan: rationale, treatmentOwner: null, treatmentResolveDate: null, treatmentStatus: null, isExempted: exception, exemptionReviewDate };
  }
  if (decision.choice !== "Treat") throw new RangeError("The decision's choice is invalid.");
  const plan = text(decision.treatmentPlan);
  const owner = text(decision.treatmentOwnerId);
  if (plan === null || owner === null || !isUtcDate(decision.treatmentResolveDate)) throw new RangeError("A Treat decision needs its plan, treatment owner and resolve date.");
  return {
    treatmentAction: "Treat",
    treatmentPlan: plan,
    treatmentOwner: owner,
    treatmentResolveDate: decision.treatmentResolveDate,
    treatmentStatus: "Not Started",
    isExempted: exception,
    exemptionReviewDate,
  };
}

/**
 * The assessment's next review date at release (G-13; D-42): the earliest of the analyst's `nextReviewDate`, when set,
 * and the active risks' decision review dates, compared as `YYYY-MM-DD` strings; null when there is none.
 */
export function nextReviewDateAtRelease(input: { analystNextReviewDate: string | null; reviewDates: readonly (string | null)[] }): string | null {
  const candidates = [input.analystNextReviewDate, ...input.reviewDates].filter((date): date is string => isUtcDate(date));
  return candidates.reduce<string | null>((earliest, date) => (earliest === null || date < earliest ? date : earliest), null);
}
