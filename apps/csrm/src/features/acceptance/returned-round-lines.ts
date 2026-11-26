import { formatCount } from '@/lib/copy/english';

import { PART_LABELS } from './decision-record-model';

/*
 * Phase 17.2 (17.2-13; D-13; X-51; 17.2-UI-SPEC §6.3 and pilot amendment 3): the returned round's words, for both
 * actors. The plan named participant-acceptance-lines.ts for them; that module is on the participant page's first load
 * whole (Turbopack keeps a module's unused exports), so they live here, off it, under ruling 33.
 */

/** The latest closed round as served (LatestRoundOutcome), or the analyst's closed AcceptanceRound read the same way. */
export type ReturnedRoundOutcome = {
  readonly number: number;
  readonly closedAt: string;
  readonly closedByName: string | null;
  readonly closedByParts: readonly ('risk-owner' | 'executive-approver' | 'requestor')[] | null;
  readonly message: string | null;
};

/**
 * 17.2-13 (D-13; X-51; 17.2-UI-SPEC §6.3 and pilot amendment 3): every line a returned round reads, from the served
 * outcome. The instant renders between `Sent back ` and `sentBy` (and between the analyst's lead and `analystTail`), in
 * the reader's time zone. With no name to show after trimming, each line reads its nameless form; no line holds an empty
 * name. Zod-free; only lazily loaded bodies and server code import it (17.2-PLAN-CHECK ruling 33): the participant round
 * panel, Review and submit, the analyst's earlier rounds and the server's stage notice (assessment-server-schema.ts).
 */
export function returnedRoundLines(outcome: ReturnedRoundOutcome) {
  const n = formatCount(outcome.number);
  const name = outcome.closedByName?.trim() || null;
  const part = (['risk-owner', 'executive-approver'] as const).filter((key) => outcome.closedByParts?.includes(key)).map((key) => PART_LABELS[key]).join(' · ');
  const byPart = `${name ? ` by ${name}` : ''}${part ? ` · ${part}` : ''}`;
  const quoted = outcome.message ? `“${outcome.message}”` : null;
  return {
    heading: `Acceptance round ${n} returned`,
    sentBy: byPart,
    messageLabel: name ? `Message from ${name}` : 'Message',
    quotedMessage: quoted,
    rework: 'The Security Analyst is answering the contest points and reworking the assessment. Your recorded decisions stand while their risks stay unchanged.',
    stageNotice: `${name ? `${name} sent the assessment back` : 'The assessment was sent back'} in acceptance round ${n}. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.`,
    analystLead: `Acceptance round ${n} was sent back `,
    analystTail: `${byPart}.`,
    analystRework: `Answer every contest point, mark the assessment reviewed again, then submit to open round ${formatCount(outcome.number + 1)}.`,
    earlierLine: `Returned${name ? ` by ${name}` : ''}${quoted ? `: ${quoted}` : ''}`,
    /* Ruling 43 (WC-11's form): earlierLine before its message, which the readers render after it, isolated in `bdi`. */
    earlierLead: `Returned${name ? ` by ${name}` : ''}`,
  };
}
