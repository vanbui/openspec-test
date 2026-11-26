/*
 * Phase 17.2 (17.2-10, 17.2-07; WD-06): the closed reasons a viewer's contest act is refused with, as ContestViewerActs and
 * ViewerContestActs publish them. The one list: contest-schema.ts (the contest reads) and assessment-server-schema.ts (the
 * assessment details' acts) each build their parser from it, so a reason Strapi adds is added once. Zod-free and holding
 * no copy, so importing it pulls no parser into any graph the zod and boundary guards walk.
 */
export const CONTEST_ACT_REASONS = [
  'NOT_A_PARTICIPANT', 'SEND_BACK_NOT_PERMITTED', 'OWN_REQUEST', 'CONTEST_POINT_NOT_RAISER', 'ASSESSMENT_NOT_MUTABLE', 'ACTOR_IS_RISK_OWNER',
  'ACTOR_IS_EXECUTIVE_APPROVER', 'ACCEPTANCE_ROUND_NOT_OPEN', 'ACCEPTANCE_ROUND_CHANGED', 'ACCEPTANCE_ROUND_OPEN', 'CONTEST_POINT_CLOSED',
  'CONTEST_POINT_CHANGED', 'CONTEST_POINT_NOT_ANSWERED', 'CONTEST_POINT_LIMIT', 'SEND_BACK_NEEDS_OPEN_POINT', 'UNDO_NOT_AVAILABLE',
] as const;
