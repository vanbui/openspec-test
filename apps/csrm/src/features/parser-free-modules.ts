import type { ContractResponseParser } from './assessments/assessment-service';

/**
 * Modules the contract parity inventory must account for but which parse no
 * transport response themselves.
 *
 * These declarations used to live in the modules they describe. That is not
 * possible for a server-action module: a `'use server'` file may export only
 * async functions, and exporting this object from one broke every route that
 * imported it at runtime — while still passing the unit suite and both
 * typechecks, because nothing there renders a route.
 *
 * A statement that a module has no response parsers is a statement *about* the
 * module rather than part of it, so the registry is the right home regardless.
 */
export type ParserFreeModule = {
  readonly modulePath: string;
  readonly mode: 'no-direct-response-parser';
  readonly parsers: readonly ContractResponseParser[];
  readonly reason: string;
};

const delegatesTo = (service: string) =>
  `Server actions validate input and delegate successful transport response parsing to ${service}.`;

export const parserFreeModules: readonly ParserFreeModule[] = [
  {
    modulePath: 'features/requests/request-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('request-service'),
  },
  {
    modulePath: 'features/questionnaires/questionnaire-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('questionnaire-service'),
  },
  {
    modulePath: 'features/assessments/assessment-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('assessment-service'),
  },
  {
    modulePath: 'features/administration/administration-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('administration-service'),
  },
  {
    modulePath: 'features/risks/risk-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: 'Risk server actions validate input and delegate successful transport response parsing to risk-service.',
  },
  {
    modulePath: 'features/ai-assistance/ai-assistance-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: 'The AI run Server Action validates its input and delegates response parsing to ai-assistance-service.',
  },
  {
    modulePath: 'features/questionnaire-ai/questionnaire-ai-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('questionnaire-ai-service'),
  },
  {
    modulePath: 'features/risk-curation/risk-curation-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('risk-curation-service'),
  },
  {
    modulePath: 'features/notifications/notifications-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('notifications-service'),
  },
  /* Phase 17 (17-15): the response stage's Server Actions (nomination, release for response, close round). */
  {
    modulePath: 'features/responses/response-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('responses-service'),
  },
  /* Phase 17.1 (17.1-13): the review and submission Server Actions (Mark reviewed, peer approval, submit). */
  {
    modulePath: 'features/review/review-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('review-service'),
  },
  /* Phase 17.1 (17.1-14): the analyst's acceptance Server Actions (executive approvers, recall, the rounds read). */
  {
    modulePath: 'features/acceptance/acceptance-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('acceptance-service'),
  },
  /* Phase 17.2 (17.2-10): the contest point Server Actions (raise, reply, answer, resolve, withdraw, undo, send back, reads). */
  {
    modulePath: 'features/contest-points/contest-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('contest-service'),
  },
  /* Phase 20 (20-17): the owner page's evidence Server Actions (upload, removal and restore, download). */
  {
    modulePath: 'features/treatment/evidence-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('evidence-service'),
  },
  /* Phase 20 (20-16): the owner page's treatment Server Actions (progress, completion, reopening). */
  {
    modulePath: 'features/treatment/treatment-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('treatment-service'),
  },
  /* Phase 18 (18-11): the risk table's save Server Action. */
  {
    modulePath: 'features/risk-table/risk-table-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('risk-table-service'),
  },
  /* Phase 18 (18-14): the saved views' Server Actions (list, create, update, delete). */
  {
    modulePath: 'features/saved-views/saved-views-actions.ts',
    mode: 'no-direct-response-parser',
    parsers: [],
    reason: delegatesTo('saved-views-service'),
  },
];
