/*
 * A page's description where its page, its loading state and its error state all show it, held once so the three never
 * drift (code review WL-08). Only the routes that need it import this module, so no other route's bundle carries it.
 */
export const pageDescriptions = {
  /* 17.1-UI-SPEC §11.1. */
  myRiskAssessments: 'Risk assessments you take part in, as the Requestor, a risk owner or an executive approver. Open one to read it, respond when asked, and decide your risks when it’s submitted for acceptance.',
  /* Phase 20 (20-UI-SPEC §2.1). */
  myRisks: 'Risks you own, approve or treat, and risks whose controls you own. Track each treatment here once its risk assessment is released.',
} as const;
