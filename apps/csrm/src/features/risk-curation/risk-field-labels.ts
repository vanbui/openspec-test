/*
 * The Risk form's field labels (UI-SPEC §4.3; the editor's labels in risk-editor.tsx), in a module of their own so the risk
 * table's columns read them without loading the rest of the curation domain on the Risks route's first load (18-14; E-1,
 * E-6: the route's byte budget). risk-curation-domain.ts re-exports them for its callers, unchanged.
 */

/** Every Risk field the editor shows, by its label there; the AI-writable fields are a subset. */
export const RISK_FIELD_LABELS: Readonly<Record<string, string>> = Object.freeze({
  riskType: 'Risk type',
  issueStatement: 'Issue statement',
  riskStatement: 'Risk statement',
  riskCategory: 'Risk category',
  riskSubCategory: 'Risk sub-category',
  riskCause: 'Risk cause',
  potentialImpact: 'Potential impact',
  riskOwner: 'Risk owner',
  informationSystemImpacted: 'Information system impacted',
  informationAssetImpacted: 'Information asset impacted',
  dataClassification: 'Data classification',
  inherentLikelihood: 'Inherent likelihood',
  highestInherentConsequence: 'Highest inherent consequence',
  inherentRating: 'Inherent rating',
  inherentRatingRationale: 'Inherent rating rationale',
  residualLikelihood: 'Residual likelihood',
  highestResidualConsequence: 'Highest residual consequence',
  residualRating: 'Residual rating',
  residualRatingRationale: 'Residual rating rationale',
  controlEffectiveness: 'Control effectiveness',
  riskVelocity: 'Risk velocity',
  identifiedDate: 'Identified date',
  targetDate: 'Target date',
  closureDate: 'Closure date',
  isExempted: 'Exempted',
  exemptionReviewDate: 'Exemption review date',
  escalationDetails: 'Escalation details',
  comments: 'Comments',
  riskCommunicationDate: 'Risk communication date',
  treatmentAction: 'Treatment action',
  treatmentPlan: 'Treatment plan',
  treatmentOwner: 'Treatment owner',
  treatmentResolveDate: 'Treatment resolve date',
  treatmentStatus: 'Treatment status',
  // Phase 18 (18-UI-SPEC pilot amendment 8; the re-check's ruling 14): field set 2 and the version-2 scopes carry them.
  inherentRatingOverrideReason: 'Reason for overriding the inherent rating',
  residualRatingOverrideReason: 'Reason for overriding the residual rating',
});
