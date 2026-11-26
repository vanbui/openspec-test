import { formatCount } from '@/lib/copy/english';

import type { AssessmentHistory, AssessmentHistoryQuery, HistoryEvent, HistoryEventKind, HistoryWindow } from './history-schema';

/*
 * Phase 17.2 (17.2-14; D-15, D-25; X-52; 17.2-UI-SPEC §9, orchestrator amendment 4 and pilot amendment 3): the history's
 * words, from served facts only. Each event's sentence per kind, its icon, its quoted text and caption, each window's
 * heading, the states and the address. Zod-free (the schema's types only), so the history's client islands may import it
 * (zod-client-boundary.test.ts walks it). Quoted texts are plain text: nothing here turns one into markup.
 */

export type HistoryViewer = 'participant' | 'analyst';

/* D-15: participants never read the review log or the rework rows, nor the analyst's between-rounds groups. */
const ANALYST_ONLY_KINDS: ReadonlySet<HistoryEventKind> = new Set(['review-logged', 'rework-risks-changed']);

/** A person's name only when it is non-empty after trimming (pilot amendment 3), as 19.1's actorName reads it. */
function nameOf(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** The sentence an entry renders: the actor's name apart (at weight 500), then the rest; `text` is the two joined. */
export type HistorySentence = {
  readonly name: string | null;
  readonly rest: string;
  readonly text: string;
  /**
   * 17.2-PLAN-CHECK ruling 43 (WC-11's form): `rest` with its inline served label set apart, which the entry isolates in
   * `bdi`; `before + label + after` is `rest`. Only a sentence that holds such a label has one.
   */
  readonly isolated?: { readonly before: string; readonly label: string; readonly after: string };
};

const sentence = (name: string | null, named: string, nameless: string): HistorySentence => (name
  ? { name, rest: named, text: `${name}${named}` }
  : { name: null, rest: nameless, text: nameless });

const RISK_FALLBACK = 'a risk';
const CHOICE_WORDS = { changed: 'Changed', kept: 'Kept' } as const;
const UNDONE_WORDS = { resolved: 'resolution', withdrawn: 'withdrawal' } as const;

function decisionSentence(event: HistoryEvent, name: string | null): HistorySentence {
  const risk = event.riskNumber ?? RISK_FALLBACK;
  const decision = event.decision;
  const choice = decision?.choice ? `: ${decision.choice}` : '';
  if (decision?.act === 'approve') {
    const owner = nameOf(decision.approvesOwnerName);
    if (name && owner) return sentence(name, ` approved ${owner}’s decision on ${risk}.`, '');
    if (name) return sentence(name, ` approved the decision on ${risk}.`, '');
    return sentence(null, '', owner ? `${owner}’s decision on ${risk} was approved.` : `The decision on ${risk} was approved.`);
  }
  if ((decision?.revision ?? 1) > 1) return sentence(name, ` revised their decision on ${risk}${choice}.`, `The decision on ${risk} was revised${choice}.`);
  if (decision?.act === 'propose') return sentence(name, ` proposed ${risk}${choice}.`, `A decision on ${risk} was proposed${choice}.`);
  /* 17.1: an executive approver decides only under the executive-exception authority; otherwise they approve. */
  if (event.parts.includes('executive-approver')) return sentence(name, ` decided ${risk} as an exception${choice}.`, `${risk} was decided as an exception${choice}.`);
  return sentence(name, ` decided ${risk}${choice}.`, `${risk} was decided${choice}.`);
}

function voidSentence(event: HistoryEvent, name: string | null): HistorySentence {
  const risk = event.riskNumber ?? RISK_FALLBACK;
  const round = event.decision?.roundNumber ?? (event.roundNumber !== null ? event.roundNumber - 1 : null);
  const fromRound = round !== null && round >= 1 ? ` from round ${formatCount(round)}` : '';
  const why = event.voidCause === 'risk-changed' ? ' because the risk changed' : '';
  return sentence(name, `’s decision on ${risk}${fromRound} was voided${why}.`, `The decision on ${risk}${fromRound} was voided${why}.`);
}

/*
 * 17.1's review-log sentences (analysts only), as 17.2-UI-SPEC pilot amendment 7 holds them (17.2-PLAN-CHECK ruling 35):
 * 17.1 words `{name} marked the assessment reviewed.`; the other four are worded from 17.1's own lines for the same facts.
 * Each nameless form is a whole sentence, so the nameless undo reads `The review was undone.`, not the toast's fragment.
 */
function reviewSentence(event: HistoryEvent, name: string | null): HistorySentence {
  const what = event.riskNumber ?? null;
  switch (event.reviewAction) {
    case 'withdrawn':
      /* Phase 18 (18-UI-SPEC pilot amendment 13): a table save or an import commit, as the review panel words it without {at}. */
      if (event.reviewEditKind === 'table-saved' && what) {
        return sentence(name, ` saved changes in the risk table, which withdrew the review. The first changed risk is ${what}.`, `Changes saved in the risk table withdrew the review. The first changed risk is ${what}.`);
      }
      if (event.reviewEditKind === 'import-committed' && what) {
        return sentence(name, ` imported changes from a spreadsheet, which withdrew the review. The first changed risk is ${what}.`, `Changes imported from a spreadsheet withdrew the review. The first changed risk is ${what}.`);
      }
      return sentence(name, ` changed ${what ?? 'the assessment details'}, which withdrew the review.`, `${what ?? 'The assessment details'} changed, which withdrew the review.`);
    case 'undone':
      return sentence(name, ' undid the review.', 'The review was undone.');
    case 'peer-approval-requested':
      return sentence(name, ' asked a second Security Analyst to approve the assessment.', 'A second Security Analyst was asked to approve the assessment.');
    case 'peer-approval-given':
      return sentence(name, ' approved the assessment as the second Security Analyst.', 'The assessment was approved by the second Security Analyst.');
    default:
      return sentence(name, ' marked the assessment reviewed.', 'The assessment was marked reviewed.');
  }
}

/** The round a window belongs to; a group between rounds holds the round it follows. */
export type HistoryRound = Pick<HistoryWindow['round'], 'kind' | 'number'>;

/** `response round {n}` or `acceptance round {n}`, as the group between rounds and its rework row name the round they follow. */
const roundWords = (round: HistoryRound) => `${round.kind} round ${formatCount(round.number)}`;

/**
 * §9's sentence for `event`, or null when `viewer` never reads its kind (D-15). With no name to show, each sentence reads
 * pilot amendment 3's nameless form; no sentence holds an empty name. `round` is the round of the window the event is in:
 * a rework row reads from the round it follows (17.2-UI-SPEC pilot amendment 8), so with none it has no sentence.
 */
export function historyEventSentence(event: HistoryEvent, viewer: HistoryViewer, round: HistoryRound | null = null): HistorySentence | null {
  if (viewer === 'participant' && ANALYST_ONLY_KINDS.has(event.kind)) return null;
  const name = nameOf(event.actorName);
  const n = event.roundNumber !== null ? formatCount(event.roundNumber) : '';
  const k = event.pointNumber !== undefined ? formatCount(event.pointNumber) : '';
  switch (event.kind) {
    case 'response-round-opened':
      return sentence(name, ` released the assessment for response in round ${n}.`, `The assessment was released for response in round ${n}.`);
    case 'response-submitted':
      return sentence(name, ' submitted a response.', 'A response was submitted.');
    case 'response-round-closed':
      return sentence(name, ` closed response round ${n}.`, `Response round ${n} was closed.`);
    case 'acceptance-round-opened':
      return sentence(name, ` submitted the final assessment, opening acceptance round ${n}.`, `The final assessment was submitted, opening acceptance round ${n}.`);
    case 'acceptance-round-recalled':
      return sentence(name, ` recalled acceptance round ${n}.`, `Acceptance round ${n} was recalled.`);
    case 'acceptance-round-returned':
      return sentence(name, ` sent the assessment back, closing acceptance round ${n} as returned.`, `The assessment was sent back, closing acceptance round ${n} as returned.`);
    case 'acceptance-round-completed':
      return sentence(name, ' released the assessment and closed the request.', 'The assessment was released and the request closed.');
    case 'decision-recorded':
      return decisionSentence(event, name);
    case 'decision-voided':
      return voidSentence(event, name);
    case 'contest-point-raised': {
      const label = event.targetLabel || null;
      const target = label ? ` on ${label}` : '';
      const raised = sentence(name, ` raised contest point ${k}${target}.`, `Contest point ${k} was raised${target}.`);
      return label ? { ...raised, isolated: { before: raised.rest.slice(0, raised.rest.length - label.length - 1), label, after: '.' } } : raised;
    }
    case 'contest-point-replied':
      return sentence(name, ` replied to contest point ${k}.`, `A reply was posted to contest point ${k}.`);
    case 'contest-point-answered': {
      const outcome = event.answerOutcome ? `: ${CHOICE_WORDS[event.answerOutcome]}` : '';
      return sentence(name, ` answered contest point ${k}${outcome}.`, `Contest point ${k} was answered${outcome}.`);
    }
    case 'contest-point-resolved':
      return sentence(name, ` resolved contest point ${k}.`, `Contest point ${k} was resolved.`);
    case 'contest-point-withdrawn':
      return sentence(name, ` withdrew contest point ${k}.`, `Contest point ${k} was withdrawn.`);
    case 'contest-point-undone': {
      const undone = event.undoneKind ? UNDONE_WORDS[event.undoneKind] : 'resolution or withdrawal';
      return sentence(name, ` undid the ${undone} of contest point ${k}.`, `The ${undone} of contest point ${k} was undone.`);
    }
    case 'review-logged':
      return reviewSentence(event, name);
    case 'rework-risks-changed': {
      if (!round) return null;
      const count = event.changedRisks?.length ?? 0;
      return sentence(null, '', `${formatCount(count)} ${count === 1 ? 'risk' : 'risks'} changed after ${roundWords(round)}:`);
    }
  }
}

/** The confirmed lucide icons (17.2-UI-SPEC "Design System"), the only ones the history uses (orchestrator amendment 4). */
export type HistoryIconName =
  | 'MessageSquareWarning' | 'MessageSquareQuote' | 'MessageSquareCheck' | 'MessageSquareOff' | 'MessagesSquare' | 'CornerDownLeft'
  | 'Undo2' | 'History' | 'GitCompareArrows' | 'CircleCheckBig' | 'RotateCcw' | 'Lock' | 'ChevronRight';

/*
 * §9's icon per kind; where §9 names an icon outside the confirmed list, the nearest confirmed one (amendment 4):
 * MessageSquareReply → MessagesSquare, Inbox → CircleCheckBig, CirclePause → Lock, Gavel → ChevronRight,
 * CornerUpLeft → Undo2, LockKeyhole → Lock, ListChecks → CircleCheckBig, 17.1's review icons → History, FileDiff →
 * GitCompareArrows.
 */
const ICONS: Readonly<Record<HistoryEventKind, HistoryIconName>> = {
  'response-round-opened': 'MessagesSquare',
  'response-submitted': 'CircleCheckBig',
  'response-round-closed': 'Lock',
  'acceptance-round-opened': 'ChevronRight',
  'acceptance-round-recalled': 'Undo2',
  'acceptance-round-returned': 'CornerDownLeft',
  'acceptance-round-completed': 'Lock',
  'decision-recorded': 'CircleCheckBig',
  'decision-voided': 'RotateCcw',
  'contest-point-raised': 'MessageSquareWarning',
  'contest-point-replied': 'MessagesSquare',
  'contest-point-answered': 'MessageSquareQuote',
  'contest-point-resolved': 'MessageSquareCheck',
  'contest-point-withdrawn': 'MessageSquareOff',
  'contest-point-undone': 'Undo2',
  'review-logged': 'History',
  'rework-risks-changed': 'GitCompareArrows',
};

export function historyEventIcon(kind: HistoryEventKind): HistoryIconName {
  return ICONS[kind];
}

/** The event's quoted text (a message, reason, reply or answer), or null; rendered in typographic quotes as plain text. */
export function historyEventQuote(event: HistoryEvent): string | null {
  const text = event.message ?? event.reason ?? event.text ?? null;
  return text && text.trim() ? text : null;
}

/** A quoted text clamped to four lines: long enough that four lines may not hold it (no layout is read on the server). */
export function isLongQuote(text: string): boolean {
  return text.length > 280 || text.split('\n').length > 4;
}

const PART_WORDS = { requestor: 'Requestor', 'risk-owner': 'Risk owner', 'executive-approver': 'Executive approver', 'security-analyst': 'Security Analyst' } as const;

/**
 * The words before the entry's instant: `{part} · ` (X-52), or the void's `Recorded when round {n+1} opened · `, or
 * nothing for an act no person made (a rework row).
 */
export function historyEventCaption(event: HistoryEvent): string {
  if (event.kind === 'decision-voided' && event.roundNumber !== null) return `Recorded when round ${formatCount(event.roundNumber)} opened · `;
  const parts = event.parts.map((part) => PART_WORDS[part]).join(' · ');
  return parts ? `${parts} · ` : '';
}

/**
 * A window's h2: `Acceptance round {n}`, `Response round {n}` or (analysts) `After {response|acceptance} round {n}`, the
 * group between rounds named by the round it follows (17.2-UI-SPEC pilot amendment 8): the next round may be of the other
 * kind or not exist yet, so the served `toRoundNumber` (a sequence position) is never worded.
 */
export function historyGroupHeading(window: HistoryWindow): string {
  if (window.kind === 'between') return `After ${roundWords(window.round)}`;
  return `${window.round.kind === 'acceptance' ? 'Acceptance' : 'Response'} round ${formatCount(window.round.number)}`;
}

/** §9 Paging: `Show earlier rounds ({m})`. */
export function earlierRoundsLabel(count: number): string {
  return `Show earlier rounds (${formatCount(count)})`;
}

/** The states' words (§9). */
export function historyEmptyState(filtered: boolean): { title: string; description: string | null } {
  return filtered
    ? { title: 'No events match these filters', description: null }
    : { title: 'No history yet', description: 'Events show here once the assessment is released for response or submitted for acceptance.' };
}

/** A window as the page renders it: its h2's id (`round-{k}`, the newest served group k = 1) and the events the viewer reads. */
export type ShownWindow = { readonly id: string; readonly window: HistoryWindow; readonly events: readonly HistoryEvent[] };

/** The h2 id of the served group at `index` (newest first): `round-{index + 1}`. */
const groupId = (index: number) => `round-${index + 1}`;

/**
 * The windows `viewer` reads, newest first, each numbered from the newest of the groups the read serves, so a group keeps
 * its id when earlier ones load after it (WH-04). An analyst's read serves a round's group and the group between rounds
 * apart, while `earlierWindowCount` counts rounds, so the ids count served groups, never rounds. A participant reads no
 * between-rounds group and no analyst-only event (D-15); a window left with no event is not shown.
 */
export function shownWindows(history: AssessmentHistory, viewer: HistoryViewer): ShownWindow[] {
  return history.windows.flatMap((window, index) => {
    if (viewer === 'participant' && window.kind === 'between') return [];
    const events = window.events.filter((event) => !(viewer === 'participant' && ANALYST_ONLY_KINDS.has(event.kind)));
    return events.length > 0 ? [{ id: groupId(index), window, events }] : [];
  });
}

/**
 * §9 Paging's fragment: the first group the `rounds=all` read serves after the ones shown. A filter can leave that group
 * with no event, so the landing falls back to the next older group shown (`HistoryHashLanding`).
 */
export function earlierRoundsHash(history: AssessmentHistory): string {
  return `#${groupId(history.windows.length)}`;
}

export const HISTORY_SHOW_VALUES = ['everything', 'contest-points', 'decisions-and-rounds'] as const;
export type HistoryShow = (typeof HISTORY_SHOW_VALUES)[number];

/** The address's history query, from the contract's closed values only; anything else reads as the default. */
export function historyQueryOf(search: Readonly<Record<string, string | string[] | undefined>> | undefined): AssessmentHistoryQuery {
  const one = (key: string) => {
    const value = search?.[key];
    return typeof value === 'string' ? value : undefined;
  };
  const rounds = one('rounds');
  const show = one('show');
  return {
    ...(rounds === 'all' ? { rounds: 'all' as const } : {}),
    ...(show === 'contest-points' || show === 'decisions-and-rounds' ? { show } : {}),
  };
}

/** The history's address: `{path}?{rounds}&{show}` with the defaults left out, then the fragment, query first. */
export function historyHref(path: string, query: AssessmentHistoryQuery, hash = ''): string {
  const params = new URLSearchParams();
  if (query.rounds === 'all') params.set('rounds', 'all');
  if (query.show && query.show !== 'everything') params.set('show', query.show);
  const search = params.toString();
  return `${path}${search ? `?${search}` : ''}${hash}`;
}
