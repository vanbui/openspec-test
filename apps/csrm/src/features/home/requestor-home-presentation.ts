import { FileTextIcon, HourglassIcon, ListChecksIcon, ShieldCheckIcon } from 'lucide-react';

import { decisionActsPhrase } from '../acceptance/participant-acceptance-lines';
import { assessmentRatings } from '../assessments/assessment-domain';
import type { AssessmentRating, ReleasedAssessmentSummary } from '../assessments/assessment-schema';
import type { MyRiskItem } from '../my-risks/my-risks-domain';
import { formatRequestDate, myRequestNextStep, requestHolderPresentation, type MyRequestItem, type MyRequestList, type NextActionPresentation, type RequestHolder } from '../requests/request-domain';
import { formatTreatmentDate } from '../treatment/treatment-domain';
import { formatCalendarDays, type RequestStage } from '../reports/metrics-format';
import type { HomeSectionCopy, HomeSectionLink } from './home-section';
import type { AdministrationHomeSectionState } from '../access-review/administration-home-section';

/*
 * The Requestor Home's state and every word and destination it shows (UI-SPEC §5.2, §5.4). The server decides
 * each request's holder, stage, next step and age (D-19 to D-21); these functions only word, link and bound what
 * the reads carry, so no copy is assembled in JSX. The module is zod-free, so any client component can read it.
 */

/** One Home section's read: its data, or unavailable when that read alone failed. */
export type RequestorHomeSection<T> = { status: 'ready'; data: T } | { status: 'unavailable' };

/** The released section reads two things: the newest released assessments and the counts by overall rating. */
export type RequestorHomeReleased = {
  records: readonly ReleasedAssessmentSummary[];
  total: number;
  ratings: Record<AssessmentRating, number>;
};

/**
 * With others (Phase 17 D-08; 17-UI-SPEC §14.2) reads two lists: the requests whose open round waits on other
 * participants, and those with the Security Analyst. The section keeps its Phase 11 key, `withAnalyst`, and its partial
 * selector, so the guarded fixture that fails it is unchanged.
 */
export type WithOthersLists = { participants: MyRequestList; analyst: MyRequestList };

/*
 * Plan 17-18 (D-28; 17-UI-SPEC §14.2): a response awaited from the viewer, as the full My list serves it with
 * awaiting=me, and the first page of them with their total. Home reads the round's number, its opening instant and
 * whether the viewer's response is a draft; nothing else of the assessment.
 *
 * Plan 17.1-16 (D-50; 17.1-UI-SPEC §11.2): the same read (awaiting=me is filters[awaiting]=any) also serves the
 * assessments whose open acceptance round waits on the viewer, with the served counts of their acts. The round's number
 * and when the analyst submitted it come from the acceptance read, or null when that read failed.
 */
export type AwaitedAcceptanceRound = { number: number; openedAt: string };
export type AwaitedResponse = Pick<ReleasedAssessmentSummary, 'documentId' | 'assessmentNumber' | 'requestTitle' | 'roundNumber' | 'roundOpenedAt' | 'yourResponseDraft' | 'awaitingYourResponse' | 'pendingDecideCount' | 'pendingApproveCount'> & {
  acceptanceRound: AwaitedAcceptanceRound | null;
  /** 17.2-14 (ruling 7): how many of the pending decide acts decide a voided risk again; 0 where the list serves none. */
  pendingRedecideCount?: number;
};
export type AwaitedResponseList = { records: readonly AwaitedResponse[]; total: number };

export type RequestorHomeData = {
  needsAction: RequestorHomeSection<MyRequestList>;
  /** Phase 22 (22-19; 22-UI-SPEC §3): the Admin's Administration section, present only with access-review:read. */
  administration?: AdministrationHomeSectionState;
  /** The responses awaited from the viewer (17-18), which lead Needs your action; the section fails if this read does. */
  awaitedResponses: RequestorHomeSection<AwaitedResponseList>;
  /**
   * How many assessments the viewer takes part in at any stage (17-18; UI-D13), or null when that read failed: a
   * person who takes part in one is never offered the first-use state.
   */
  participations: number | null;
  withAnalyst: RequestorHomeSection<WithOthersLists>;
  released: RequestorHomeSection<RequestorHomeReleased>;
  /**
   * The Requestor's requests with notes new to them (D-24), from the status summary. 0 when that read failed or was
   * refused: the new-notes row is then absent and nothing else changes (13-UI-SPEC §12.3).
   */
  withUnreadNotes: number;
  /**
   * Phase 20 (20-19; D-20): the treatments and reviews that need the viewer, from My risks and treatments' needs-you
   * view, or null when that read failed: an enhancement like the summary, so the items are then absent and nothing
   * else changes. `listTotal` is the needs-you list's total, which the footer's link states (X-10).
   */
  treatments?: TreatmentWorkList | null;
};

/* ---- Phase 20 (20-19; 20-UI-SPEC §9.2): treatments and reviews in Needs your action ---- */

export type TreatmentWorkItem = Pick<MyRiskItem, 'id' | 'riskNumber' | 'tracking' | 'decisionReview' | 'nextStep' | 'assessment'>;
export type TreatmentWorkList = { readonly items: readonly TreatmentWorkItem[]; readonly listTotal: number };

/** The next steps the Home lists as treatment or review work; the decisions stay 17.1's items (nothing counts twice). */
const TREATMENT_STEPS: ReadonlySet<string> = new Set(['update-treatment', 'review-acceptance', 'renew-exception']);

export type TreatmentItemView = {
  key: string;
  /** `{risk number} · {assessment number}`, linking to the owner page's Treatment or Decision review. */
  title: string;
  href: string;
  /** `Treatment · Resolve by {date}` or `Acceptance review · Review by {date}`. */
  caption: string;
  /** The status (Overdue) or urgency badge, when the work is overdue or due soon. */
  badge: { kind: 'status'; value: 'Overdue' } | { kind: 'urgency'; value: 'overdue' | 'due-soon' } | null;
  nextStep: string;
};

const isTreatment = (item: TreatmentWorkItem) => item.nextStep === 'update-treatment';
const isOverdueTreatment = (item: TreatmentWorkItem) => isTreatment(item) && (item.tracking?.status === 'Overdue' || item.tracking?.dueState === 'overdue');
const groupOf = (item: TreatmentWorkItem): number => (isOverdueTreatment(item) ? 0 : isTreatment(item) ? 1 : 2);
const dateOf = (item: TreatmentWorkItem): string | null => (isTreatment(item) ? item.tracking?.resolveDate ?? null : item.decisionReview?.date ?? null);

/** The Home's treatment and review work: overdue treatments, then due-soon treatments, then reviews, each by date. */
export function treatmentWork(items: readonly TreatmentWorkItem[]): TreatmentWorkItem[] {
  return items
    .filter((item) => item.nextStep !== null && TREATMENT_STEPS.has(item.nextStep))
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const group = groupOf(a.item) - groupOf(b.item);
      if (group !== 0) return group;
      const [left, right] = [dateOf(a.item), dateOf(b.item)];
      if (left !== right) return left === null ? 1 : right === null ? -1 : left.localeCompare(right);
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

/** One treatment or review item as §9.2 lines it. */
export function treatmentItemView(item: TreatmentWorkItem): TreatmentItemView {
  const page = `/app/my-risks/${encodeURIComponent(item.id)}`;
  const title = [item.riskNumber ?? 'Risk', item.assessment.assessmentNumber].filter(Boolean).join(' · ');
  const date = dateOf(item);
  if (isTreatment(item)) {
    const overdue = isOverdueTreatment(item);
    return {
      key: `treatment-${item.id}`,
      title,
      href: `${page}#treatment`,
      caption: date ? `Treatment · Resolve by ${formatTreatmentDate(date)}` : 'Treatment · No resolve date',
      badge: overdue ? { kind: 'status', value: 'Overdue' } : item.tracking?.dueState === 'due-soon' ? { kind: 'urgency', value: 'due-soon' } : null,
      nextStep: 'Update the treatment or mark it complete.',
    };
  }
  const state = item.decisionReview?.state;
  return {
    key: `review-${item.id}`,
    title,
    href: `${page}#decision-review`,
    caption: date ? `Acceptance review · Review by ${formatTreatmentDate(date)}` : 'Acceptance review',
    badge: state === 'overdue' ? { kind: 'urgency', value: 'overdue' } : state === 'due' || state === 'due-soon' ? { kind: 'urgency', value: 'due-soon' } : null,
    nextStep: 'Review the acceptance.',
  };
}

export type RequestorHomeState =
  | { kind: 'ready'; home: RequestorHomeData }
  | { kind: 'error' }
  | { kind: 'permission-denied' };

const noRequests: MyRequestList = { items: [], pagination: { page: 1, pageSize: 10, pageCount: 0, total: 0 } };

/** The Home a Requestor with no request at all sees, and the empty fixture's safe data (D-23). */
export const emptyRequestorHome: RequestorHomeData = {
  needsAction: { status: 'ready', data: noRequests },
  awaitedResponses: { status: 'ready', data: { records: [], total: 0 } },
  participations: 0,
  withAnalyst: { status: 'ready', data: { participants: noRequests, analyst: noRequests } },
  released: { status: 'ready', data: { records: [], total: 0, ratings: { Low: 0, Moderate: 0, High: 0, Critical: 0 } } },
  withUnreadNotes: 0,
};

const countFormat = new Intl.NumberFormat('en-AU');

function formatCount(value: number): string {
  return countFormat.format(value);
}

/** A Home section's frame copy, its error noun, its empty states and the list its figures open. */
export type RequestorHomeSectionCopy = HomeSectionCopy & {
  /** Completes "We couldn’t load {noun}". */
  errorNoun: string;
  /** The list the section's total opens, filtered to exactly the section's records (D-35). */
  list: { name: string; href: string };
  /** How many items the section shows (D-19). */
  bound: number;
  /** "No {noun} yet": the Requestor has never had such a record; only Needs your action carries an action (UI-D18). */
  firstUse?: { noun: string; description: string; action?: HomeSectionLink };
  /** "No {noun}": the work is done; quiet, with no action (direction §4 Empty states). */
  cleared?: { noun: string; description: string };
};

/** Every word the Requestor Home shows (UI-SPEC §5.2, §5.4). */
export const requestorHomeCopy = {
  needsAction: {
    heading: 'Needs your action',
    headingId: 'requestor-home-needs-action-heading',
    icon: ListChecksIcon,
    // Phase 20 (20-UI-SPEC §9.2): treatments and reviews join the work waiting for the viewer.
    description: 'Requests, questionnaires, risk assessments, treatments and reviews waiting for you.',
    errorNoun: 'requests waiting for you',
    list: { name: 'My requests', href: '/app/requests?holder=requestor' },
    bound: 10,
    firstUse: {
      noun: 'requests',
      description: 'Start a request when you plan a change that needs a cyber risk assessment.',
      action: { label: 'New request', href: '/app/requests/new' },
    },
    cleared: { noun: 'work waiting for you', description: 'When a request, questionnaire, risk assessment, treatment or review needs you, it appears here.' },
    /* 17-UI-SPEC §14.2: the awaited responses' list, which the footer opens; its total equals the figure (X-10). */
    awaitedList: { name: 'My risk assessments', href: '/app/assessments?awaiting=me' },
    /* Phase 20 (20-UI-SPEC §9.2): the treatments and reviews' list, the needs-you view of My risks and treatments. */
    risksList: { name: 'My risks and treatments', href: '/app/my-risks?show=needs-you' },
  } satisfies RequestorHomeSectionCopy & { awaitedList: { name: string; href: string }; risksList: { name: string; href: string } },
  /* Phase 17 D-08 (17-UI-SPEC §14.2): With the Security Analyst becomes With others; its footer links each holder's list. */
  withAnalyst: {
    heading: 'With others',
    headingId: 'requestor-home-with-analyst-heading',
    icon: HourglassIcon,
    description: 'Requests a Security Analyst or another participant is working on.',
    errorNoun: 'requests with others',
    bound: 5,
    cleared: { noun: 'requests with others', description: 'Requests appear here while a Security Analyst or another participant works on them.' },
  } satisfies Omit<RequestorHomeSectionCopy, 'list'>,
  released: {
    heading: 'Released assessments',
    headingId: 'requestor-home-released-heading',
    icon: ShieldCheckIcon,
    description: 'Your most recently released risk assessments.',
    errorNoun: 'released assessments',
    /* UL-01 (X-10): My risk assessments holds every stage since 17-18, so the released footer opens its released stage. */
    list: { name: 'My risk assessments', href: '/app/assessments?stage=released' },
    bound: 5,
    firstUse: { noun: 'released risk assessments', description: 'Assessments appear here after a Security Analyst releases them.' },
    chipsLabel: 'Released assessments by overall rating',
    itemsLabel: 'Released risk assessments',
    releasedLead: 'Released',
    notRated: 'Not rated',
  } satisfies RequestorHomeSectionCopy & Record<'chipsLabel' | 'itemsLabel' | 'releasedLead' | 'notRated', string>,
  /** The skeleton's status name, shared with the analyst Home (§5.4). */
  loadingLabel: 'Loading Home',
  returnedLead: 'Returned to draft on',
  /** The page error, when every read failed (§5.4). */
  pageErrorNoun: 'your requests',
  /** A refused read. Home is where this renders, so a link back to Home would loop (UI-D19). */
  permission: { area: 'your requests', action: { label: 'Return to sign in', href: '/sign-in' } },
} as const;

/** The footer of a populated section: "Showing {shown} of {total}" when truncated, then "View all {total} in {list}". */
export function sectionFooter(copy: RequestorHomeSectionCopy, shown: number, total: number): { note: string | null; links: HomeSectionLink[] } {
  if (total === 0) return { note: null, links: [] };
  return {
    note: shown < total ? `Showing ${formatCount(shown)} of ${formatCount(total)}` : null,
    links: [{ label: `View all ${formatCount(total)} in ${copy.list.name}`, href: copy.list.href }],
  };
}

/**
 * Needs your action's footer (17-UI-SPEC §14.2): "Showing {shown} of {total}" over both lists when truncated, then
 * "View all {r} in My requests" and "View all {a} in My risk assessments", each only above zero, each opening the list
 * whose total equals it.
 */
export function needsActionFooter(shown: number, counts: { requests: number; responses: number; repeated?: number; risks?: number; risksList?: number }): { note: string | null; links: HomeSectionLink[] } {
  const copy = requestorHomeCopy.needsAction;
  /* UL-02: a request that is the Requestor's own awaited response is one piece of work, so the note counts it once. */
  const total = counts.requests + counts.responses - (counts.repeated ?? 0) + (counts.risks ?? 0);
  if (total === 0) return { note: null, links: [] };
  const links: HomeSectionLink[] = [];
  if (counts.requests > 0) links.push({ label: `View all ${formatCount(counts.requests)} in ${copy.list.name}`, href: copy.list.href });
  if (counts.responses > 0) links.push({ label: `View all ${formatCount(counts.responses)} in ${copy.awaitedList.name}`, href: copy.awaitedList.href });
  /* Phase 20 (§9.2; X-10): `View all {t} in My risks and treatments`, the needs-you list's own total. */
  if ((counts.risksList ?? 0) > 0) links.push({ label: `View all ${formatCount(counts.risksList ?? 0)} in ${copy.risksList.name}`, href: copy.risksList.href });
  return { note: shown < total ? `Showing ${formatCount(shown)} of ${formatCount(total)}` : null, links };
}

/**
 * UL-02 (17-UI-SPEC §14.2): the request rows that are not the Requestor's own awaited response. While a round awaits the
 * Requestor, the request's next step (`Respond to round {n}.`) goes to the same response its awaited row does, so the row
 * leads and the request is left out, and counted once.
 */
export function requestsNotAwaited<T extends { readonly nextAction: { readonly href?: string | null } | null }>(items: readonly T[], awaitedHrefs: readonly string[]): { items: T[]; repeated: number } {
  const awaited = new Set(awaitedHrefs);
  const kept = items.filter((item) => !(item.nextAction?.href && awaited.has(item.nextAction.href)));
  return { items: kept, repeated: items.length - kept.length };
}

export type AwaitedResponseItemView = {
  key: string;
  /** `{assessment number} · {request title}`, linking to the viewer's response, or (17.1-16) to their decisions. */
  title: string;
  href: string;
  /**
   * Line 2's lead, `Round {n} · Released for response` (or, 17.1-16, `Acceptance round {n} · Submitted`), before the
   * round's opening date; null when the acceptance read failed, and line 2 is then left out.
   */
  caption: string | null;
  /** The round's opening instant, which the page shows as a date in the viewer's zone (X-3). */
  openedAt: string | null;
  /** ` · Draft saved` when the viewer's response is a draft, else null. */
  draftNote: string | null;
  /** Line 3, `Respond to round {n}.`: plain text, because the title already goes to the response (UI-D17). */
  nextStep: string;
};

/** An awaited response (17-UI-SPEC §14.2), or null for an item with no round, which the server never awaits. */
export function awaitedResponseItemView(item: AwaitedResponse): AwaitedResponseItemView | null {
  if (!item.awaitingYourResponse || item.roundNumber === null) return null;
  return {
    key: item.documentId,
    title: named(item.assessmentNumber, item.requestTitle),
    href: `/app/assessments/${encodeURIComponent(item.documentId)}#your-response`,
    caption: `Round ${formatCount(item.roundNumber)} · Released for response`,
    openedAt: item.roundOpenedAt,
    draftNote: item.yourResponseDraft ? ' · Draft saved' : null,
    nextStep: `Respond to round ${formatCount(item.roundNumber)}.`,
  };
}

/**
 * 17.1-UI-SPEC §11.2 line 3: `Decide {k} {risk|risks}.`, `Approve {k} {decision|decisions}.`, or both joined by `and` in
 * one sentence, `Decide {k} {risk|risks} and approve {k} {decision|decisions}.`, as Strapi's next action words them
 * (code review WL-01, WD-05).
 */
export function awaitedDecisionStep(decide: number, approve: number, redecide = 0): string {
  /* 17.1-UI-SPEC §11.2 :464 (17.2-14; ruling 7): every pending decide act a re-decide, and nothing to approve. §11.2
     approves no sentence joining a re-decide with a first decision or an approval, so those keep 17.1's words. */
  if (decide > 0 && redecide === decide && approve === 0) return `Decide ${formatCount(decide)} ${decide === 1 ? 'risk' : 'risks'} again.`;
  return `${decisionActsPhrase(decide, approve)}.`;
}

/**
 * An assessment whose open acceptance round waits on the viewer (17.1-UI-SPEC §11.2), or null when no act of theirs
 * waits: line 1 opens their decisions in one step, line 2 is the round and its submission date, line 3 the acts.
 */
export function awaitedDecisionItemView(item: AwaitedResponse): AwaitedResponseItemView | null {
  if (item.awaitingYourResponse || item.pendingDecideCount + item.pendingApproveCount === 0) return null;
  return {
    key: item.documentId,
    title: named(item.assessmentNumber, item.requestTitle),
    href: `/app/assessments/${encodeURIComponent(item.documentId)}#your-decisions`,
    caption: item.acceptanceRound ? `Acceptance round ${formatCount(item.acceptanceRound.number)} · Submitted` : null,
    openedAt: item.acceptanceRound?.openedAt ?? null,
    draftNote: null,
    nextStep: awaitedDecisionStep(item.pendingDecideCount, item.pendingApproveCount, item.pendingRedecideCount ?? 0),
  };
}

/**
 * Needs your action's awaited work (17.1-UI-SPEC §11.2): the responses and decisions waiting for the viewer, listed
 * together, oldest first by when their round opened; an item whose instant is unknown keeps its served place at the end.
 */
export function awaitedItemViews(records: readonly AwaitedResponse[]): AwaitedResponseItemView[] {
  const views = records.flatMap((record) => awaitedResponseItemView(record) ?? awaitedDecisionItemView(record) ?? []);
  const since = (view: AwaitedResponseItemView) => (view.openedAt === null ? Number.POSITIVE_INFINITY : Date.parse(view.openedAt));
  return views.map((view, index) => ({ view, index })).sort((a, b) => since(a.view) - since(b.view) || a.index - b.index).map(({ view }) => view);
}

function named(identifier: string, name: string | null): string {
  return name ? `${identifier} · ${name}` : identifier;
}

/**
 * With others' footer (17-UI-SPEC §14.2): "Showing {shown} of {total}" when truncated, then `View {a} with the Security
 * Analyst` and `View {p} with other participants`, each only above zero, each opening the list whose total equals it.
 */
export function withOthersFooter(shown: number, counts: { analyst: number; participants: number }): { note: string | null; links: HomeSectionLink[] } {
  const total = counts.analyst + counts.participants;
  if (total === 0) return { note: null, links: [] };
  const links: HomeSectionLink[] = [];
  if (counts.analyst > 0) links.push({ label: `View ${formatCount(counts.analyst)} with the Security Analyst`, href: '/app/requests?holder=analyst' });
  if (counts.participants > 0) links.push({ label: `View ${formatCount(counts.participants)} with other participants`, href: '/app/requests?holder=participants' });
  return { note: shown < total ? `Showing ${formatCount(shown)} of ${formatCount(total)}` : null, links };
}

/** With others' items: the requests with other participants first, then the Security Analyst's, up to the bound. */
export function withOthersItems(lists: WithOthersLists): MyRequestItem[] {
  return [...lists.participants.items, ...lists.analyst.items].slice(0, requestorHomeCopy.withAnalyst.bound);
}

function requestHref(item: Pick<MyRequestItem, 'documentId'>): string {
  return `/app/requests/${encodeURIComponent(item.documentId)}`;
}

/* ------------------------------------------------------- New notes (D-17, D-24; 13-UI-SPEC §12.3) */

/** The new-notes row: a block link under the page header to My requests filtered to the requests with new notes. */
export type NewNotesRow = { label: string; href: string };

/**
 * `New notes on {n} {request|requests}`, opening the list whose total equals the figure (X-10), or null at zero: the
 * row is absent rather than a zero, because there is nothing new to act on (UI-D25).
 */
export function newNotesRow(withUnreadNotes: number): NewNotesRow | null {
  if (!Number.isSafeInteger(withUnreadNotes) || withUnreadNotes <= 0) return null;
  return {
    label: `New notes on ${formatCount(withUnreadNotes)} ${withUnreadNotes === 1 ? 'request' : 'requests'}`,
    href: '/app/requests?notes=unread',
  };
}

/** An item's X-17 marker: `{k} new {note|notes}`, a link to the request's thread named for the request. */
export type UnreadMarker = { text: string; label: string; href: string };

function unreadMarker(item: MyRequestItem): UnreadMarker | null {
  if (item.unreadNotes <= 0) return null;
  const text = `${formatCount(item.unreadNotes)} new ${item.unreadNotes === 1 ? 'note' : 'notes'}`;
  return { text, label: `${text} on ${item.requestNumber}`, href: `${requestHref(item)}#notes` };
}

/** Line 2 gains ` · Assigned to {name}` when a Security Analyst holds the request, and nothing otherwise (D-17). */
function withAssignee(caption: string, item: MyRequestItem): string {
  return item.assignee ? `${caption} · Assigned to ${item.assignee.displayName}` : caption;
}

export type NeedsActionItemView = {
  key: string;
  title: string;
  href: string;
  /** `{request number} · Due {due date}` or `{request number} · No due date`. */
  caption: string;
  /** The server's next step; it links only to somewhere the title does not already go (UI-D17). */
  nextStep: NextActionPresentation | null;
  /** A returned draft: when, as an instant the page shows in the viewer's zone, and the reason line, if any. */
  returned: { at: string; reasonText: string | null } | null;
  /** A questionnaire to answer: `{answered} of {total} answered` and the progress bar's name and value. */
  progress: { text: string; label: string; percent: number } | null;
  /** The notes new to the Requestor, below the item's last line (X-17). */
  unread: UnreadMarker | null;
};

/** A request or questionnaire waiting for the Requestor (UI-SPEC §5.2, Needs your action). */
export function needsActionItemView(item: MyRequestItem): NeedsActionItemView {
  const href = requestHref(item);
  const due = formatRequestDate(item.dueDate);
  const nextStep = myRequestNextStep(item);
  const progress = item.questionnaire;

  return {
    key: item.documentId,
    title: item.title,
    href,
    caption: withAssignee(`${item.requestNumber} · ${due ? `Due ${due}` : 'No due date'}`, item),
    nextStep: nextStep && nextStep.href === href ? { summary: nextStep.summary } : nextStep,
    returned: item.returned ? { at: item.returned.at, reasonText: item.returned.reason ? `Reason: ${item.returned.reason}` : null } : null,
    progress: progress ? {
      text: `${formatCount(progress.answered)} of ${formatCount(progress.total)} answered`,
      label: `${formatCount(progress.answered)} of ${formatCount(progress.total)} questions answered`,
      percent: progress.total === 0 ? 0 : Math.round((Math.min(progress.answered, progress.total) / progress.total) * 100),
    } : null,
    unread: unreadMarker(item),
  };
}

/**
 * Whether the Requestor has no request at all, so Needs your action offers New request rather than its cleared
 * state (UI-D18). Every request is held by the Requestor, by other participants, by the Security Analyst, or by no one
 * once its assessment is released (D-20; Phase 17 D-08), so three known empty sections mean no request. An unavailable
 * section is not known to be empty, and the Home then shows the cleared state, which offers no action it cannot stand
 * behind.
 */
export function isFirstUse(home: RequestorHomeData): boolean {
  // 17-18 (UI-D13): a person who takes part in an assessment, or whose participations are unknown, is not new here.
  return home.participations === 0
    && home.awaitedResponses.status === 'ready' && home.awaitedResponses.data.total === 0
    && home.needsAction.status === 'ready' && home.needsAction.data.pagination.total === 0
    && home.withAnalyst.status === 'ready' && home.withAnalyst.data.participants.pagination.total === 0
    && home.withAnalyst.data.analyst.pagination.total === 0
    && home.released.status === 'ready' && home.released.data.total === 0;
}

/** How long ago a request was submitted, from the server's whole days since submission (UI-SPEC §5.2). */
export function submittedAgo(days: number): string {
  if (days === 0) return 'Submitted today';
  return days === 1 ? 'Submitted 1 day ago' : `Submitted ${formatCount(days)} days ago`;
}

export type WithAnalystItemView = {
  key: string;
  title: string;
  href: string;
  /**
   * `{request number} · With the Security Analyst for {n} days` from the stage history (21-07), else `{request number} ·
   * Submitted …`, or the number alone when the server has no submission date.
   */
  caption: string;
  /** The server's sentence naming the Security Analyst; never a link, because the Requestor does not hold the step. */
  sentence: string | null;
  /** The notes new to the Requestor, below the item's last line (X-17). */
  unread: UnreadMarker | null;
};

/*
 * The stages the Security Analyst holds (record 1's stage table: intake, drafting, rework). The holder follows responses
 * and decisions while the stage follows rounds, so the analyst can hold a request whose stage began when other people
 * took it: an open response round whose responses are all submitted, or an acceptance round whose risks are all decided
 * (17.1 D-49). Only these stages' time is the analyst's (MD-02).
 */
const analystHeldStages: ReadonlySet<RequestStage> = new Set<RequestStage>(['intake', 'drafting', 'rework']);

/**
 * Phase 21 (21-07; D-17; 21-UI-SPEC §9; UI-D13): how long a request the Security Analyst holds has been with them, from its
 * stage history's whole calendar days: `With the Security Analyst for {n} {day|days}`, or `since today` at 0. Without a
 * history, for a request other participants hold, or in a stage the analyst does not hold (MD-02), null, so the line
 * keeps 11 §5.2's submitted age.
 */
export function withSecurityAnalystFor(item: Pick<MyRequestItem, 'holder' | 'inStage'>): string | null {
  if (item.holder !== 'analyst' || !item.inStage || !analystHeldStages.has(item.inStage.stage)) return null;
  return item.inStage.calendarDays === 0 ? 'With the Security Analyst since today' : `With the Security Analyst for ${formatCalendarDays(item.inStage.calendarDays)}`;
}

/** A request a Security Analyst or another participant is working on (UI-SPEC §5.2, With others; D-21; Phase 17 D-08). */
export function withAnalystItemView(item: MyRequestItem): WithAnalystItemView {
  const withAnalystFor = withSecurityAnalystFor(item);
  const age = withAnalystFor ?? (item.daysSinceSubmission === null ? null : submittedAgo(item.daysSinceSubmission));
  return {
    key: item.documentId,
    title: item.title,
    href: requestHref(item),
    caption: withAssignee(age === null ? item.requestNumber : `${item.requestNumber} · ${age}`, item),
    sentence: myRequestNextStep(item)?.summary ?? null,
    unread: unreadMarker(item),
  };
}

export type ReleasedItemView = {
  key: string;
  assessmentNumber: string;
  href: string;
  requestTitle: string | null;
  /** The release instant, which the page shows as a date in the viewer's zone (D-55). */
  approvalDate: string | null;
  rating: AssessmentRating | null;
};

/** A released risk assessment of the Requestor's (UI-SPEC §5.2, Released assessments). */
export function releasedItemView(assessment: ReleasedAssessmentSummary): ReleasedItemView {
  return {
    key: assessment.documentId,
    assessmentNumber: assessment.assessmentNumber,
    href: `/app/assessments/${encodeURIComponent(assessment.documentId)}`,
    requestTitle: assessment.requestTitle,
    approvalDate: assessment.approvalDate,
    rating: assessment.overallRating,
  };
}

export type RatingChip = {
  rating: AssessmentRating;
  count: number;
  countText: string;
  /**
   * My risk assessments filtered by this overall rating, whose total equals the count: Strapi matches the rating against
   * released assessments only (UL-01, the pilot's revised fix). Null for a zero, which is plain (X-10).
   */
  href: string | null;
  /** `{Rating}: {n} released risk {assessment|assessments}` (UI-SPEC §8.1), beginning with the visible rating (WCAG 2.5.3). */
  accessibleName: string;
};

/** The four rating chips in the ladder's order, Low to Critical (UI-SPEC §5.2, D-35). */
export function ratingChipLinks(ratings: Record<AssessmentRating, number>): RatingChip[] {
  return assessmentRatings.map((rating) => {
    const count = ratings[rating];
    return {
      rating,
      count,
      countText: formatCount(count),
      href: count > 0 ? `/app/assessments?overallRating=${encodeURIComponent(rating)}` : null,
      accessibleName: `${rating}: ${formatCount(count)} released risk ${count === 1 ? 'assessment' : 'assessments'}`,
    };
  });
}

/* ------------------------------------------------------- The analyst Home's own requests */

/** Your own requests on the analyst Home (D-18 item 7, UI-SPEC §5.3). */
export const ownRequestsCopy = {
  // Phase 20 (20-19; UI-D10; 20-UI-SPEC §9.3): the analyst's own work, their risks and treatments with their requests.
  heading: 'Your own work',
  headingId: 'analyst-home-own-requests-heading',
  icon: FileTextIcon,
  description: 'Requests you raised yourself, as a Requestor.',
  /** Completes "We couldn’t load {noun}". */
  errorNoun: 'your own requests',
  links: [
    { label: 'View My requests', href: '/app/requests' },
    { label: 'New request', href: '/app/requests/new' },
  ],
} as const satisfies HomeSectionCopy & { errorNoun: string; links: readonly HomeSectionLink[] };

export type OwnRequestsRow = {
  key: Exclude<RequestHolder, 'none'>;
  label: string;
  count: number;
  countText: string;
  /** My requests filtered by this holder, whose total equals the count (D-35). */
  href: string;
  /** `{label}: {n} {request|requests}` (UI-SPEC §5.3), which begins with the visible label and count (SC 2.5.3). */
  accessibleName: string;
};

/**
 * The three link rows of Your own requests, from the status summary's byHolder: the requests waiting for the
 * analyst as a Requestor, those waiting on other participants (Phase 17 D-08), then those with a Security Analyst. A
 * zero row still renders, because a zero is data. The labels are My requests' holder words, so one vocabulary runs
 * from Home to My requests.
 */
/**
 * Phase 20 (20-19; 20-UI-SPEC §9.3): `My risks and treatments` {n}, opening the needs-you list whose total equals it,
 * named `My risks and treatments: {n} {risk|risks} need you`; null when the count did not load (absent, never wrong).
 */
export function myRisksOwnRow(needsYou: number | null): { label: string; countText: string; href: string; accessibleName: string } | null {
  if (needsYou === null) return null;
  const countText = formatCount(needsYou);
  return {
    label: 'My risks and treatments',
    countText,
    href: '/app/my-risks?show=needs-you',
    accessibleName: `My risks and treatments: ${countText} ${needsYou === 1 ? 'risk needs you' : 'risks need you'}`,
  };
}

export function ownRequestsRows(byHolder: Record<RequestHolder, number>): OwnRequestsRow[] {
  return (['requestor', 'participants', 'analyst'] as const).map((holder) => {
    const label = requestHolderPresentation[holder].label;
    const count = byHolder[holder];
    const countText = formatCount(count);
    return {
      key: holder,
      label,
      count,
      countText,
      href: `/app/requests?holder=${holder}`,
      accessibleName: `${label}: ${countText} ${count === 1 ? 'request' : 'requests'}`,
    };
  });
}
