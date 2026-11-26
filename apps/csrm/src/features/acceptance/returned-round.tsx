'use client';

import { ContestStatusBadge } from '@/components/csrm/contest-status-badge';
import { LocalInstant } from '@/components/csrm/local-time';

import { returnedRoundLines, type ReturnedRoundOutcome } from './returned-round-lines';

/*
 * Phase 17.2 (17.2-13; D-13; X-51; 17.2-UI-SPEC §6.3; 17.2-PLAN-CHECK rulings 23 and 33): the participant round panel's
 * returned state, which the panel loads on demand only once a round is returned, so the participant page's and the
 * editor's first loads carry none of it. Every line comes from returnedRoundLines, nameless when no name is served.
 */

/** §6.3: the `Returned` badge beside the panel's heading. */
export function ReturnedRoundBadge() {
  return <ContestStatusBadge family="acceptanceRoundOutcome" value="returned" />;
}

/* Ruling 43 (WC-11's form): the earlier-round line's words, its inline message isolated so its direction never reorders them. */
function EarlierLineText({ lead, message }: { lead: string; message: string | null }) {
  return <>{lead}{message ? <>: “<bdi>{message}</bdi>”</> : null}</>;
}

/** §6.3: an earlier round's returned line, `Returned by {name}: “{message}”`, nameless when no name is served. */
export function ReturnedEarlierLine({ outcome }: { outcome: ReturnedRoundOutcome }) {
  return <>{' · '}<EarlierLineText lead={returnedRoundLines(outcome).earlierLead} message={outcome.message} /></>;
}

/** §6.3: who sent it back, in which part and when, the message quoted, what happens now, and the round's history line. */
export function ReturnedRoundBody({ history, outcome, returnedAt }: {
  returnedAt: string;
  outcome: ReturnedRoundOutcome;
  history: { number: number; openedAt: string; closedAt: string };
}) {
  const lines = returnedRoundLines(outcome);
  return (
    <>
      <p className="text-xs text-muted-foreground">Sent back <LocalInstant style="date-time" value={returnedAt} />{lines.sentBy}</p>
      {lines.quotedMessage ? (
        <div className="grid gap-1">
          <p className="micro-label text-muted-foreground">{lines.messageLabel}</p>
          <blockquote className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{lines.quotedMessage}</blockquote>
        </div>
      ) : null}
      <p className="text-sm">{lines.rework}</p>
      <ul className="grid gap-1 text-xs text-muted-foreground">
        <li className="tabular-nums [overflow-wrap:anywhere]">
          Acceptance round {history.number.toLocaleString('en-AU')} · <LocalInstant style="date" value={history.openedAt} /> to <LocalInstant style="date" value={history.closedAt} /> · <EarlierLineText lead={lines.earlierLead} message={outcome.message} />
        </li>
      </ul>
    </>
  );
}
