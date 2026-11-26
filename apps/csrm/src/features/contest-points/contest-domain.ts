/*
 * Phase 17.2 (17.2-10; D-24, D-25; 17.2-UI-SPEC "Voice, formats and shared copy rules", §3 to §6, §11): the contest
 * points' wording and view rules, every sentence, count, plural and accessible name the contest surfaces show, from
 * served facts only. Zod-free, so client components may import it (zod-client-boundary.test.ts walks it). Contest texts
 * (reasons, replies, answers and messages) are plain text: this module never turns one into markup, and every component
 * renders them as text only (17.2-05 decision 4).
 */

import { SESSION_DRAFT_PREFIX } from '@/lib/session-drafts/session-drafts';
import { formatInstant } from '@/lib/time/format-instant';
import { formatCount } from '@/lib/copy/english';

import type { ContestActReason, ContestEntry, ContestOutcome, ContestPart, ContestPointSummary, ContestTargetInput } from './contest-schema';
import { ASSESSMENT_DETAILS, contestMarkerAccessibleName, contestMarkerSearch, contestMarkerText, contestRiskCounts, contestRollUpSearch, contestTargetCounts, contestTargetKeyOf, panelFilterToSearchParams, type ContestCountFacts, type ContestMarkerCounts, type ContestTargetRef, type PanelFilter, type PanelPoints } from './contest-marker-text';

export { ASSESSMENT_DETAILS, contestMarkerAccessibleName, contestMarkerSearch, contestMarkerText, contestRiskCounts, contestRollUpSearch, contestTargetCounts, contestTargetKeyOf, panelFilterToSearchParams, type ContestCountFacts, type ContestMarkerCounts, type ContestTargetRef, type PanelFilter, type PanelPoints };

/** §3.2: the reason's bound, after trimming, as RaiseContestPointRequest publishes it. */
export const CONTEST_REASON_MAX_LENGTH = 2_000;

const characterCount = (text: string): string => text.length.toLocaleString('en-AU');

/** §3.2's reason errors, on blur and on submit, counted on the trimmed text; null when the reason may be raised. */
export function contestReasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length === 0) return 'Write why you’re contesting this.';
  if (trimmed.length > CONTEST_REASON_MAX_LENGTH) return `Keep the reason to 2,000 characters or fewer. It has ${characterCount(trimmed)}.`;
  return null;
}

/** §5.3: the reply's bound, after trimming, as ContestReplyRequest publishes it. */
export const CONTEST_REPLY_MAX_LENGTH = 5_000;
/** §5.4: the answer's bound, after trimming, as ContestAnswerRequest publishes it. */
export const CONTEST_ANSWER_MAX_LENGTH = 2_000;
/** §6.2: the send-back message's bound, after trimming, as ReturnAcceptanceRoundRequest publishes it. */
export const SEND_BACK_MESSAGE_MAX_LENGTH = 2_000;

/** §5.3's composer errors, counted on the trimmed text; null when the reply may be posted. */
export function contestReplyError(body: string): string | null {
  const trimmed = body.trim();
  if (trimmed.length === 0) return 'Write a reply before posting it.';
  if (trimmed.length > CONTEST_REPLY_MAX_LENGTH) return `Keep the reply to 5,000 characters or fewer. It has ${characterCount(trimmed)}.`;
  return null;
}

/** §5.4's answer errors by outcome, counted on the trimmed text; null when the answer may be posted. */
export function contestAnswerError(outcome: 'changed' | 'kept', body: string): string | null {
  const trimmed = body.trim();
  if (trimmed.length === 0) return outcome === 'changed' ? 'Write what changed.' : 'Write why it’s kept.';
  if (trimmed.length > CONTEST_ANSWER_MAX_LENGTH) return `Keep the answer to 2,000 characters or fewer. It has ${characterCount(trimmed)}.`;
  return null;
}

/** §6.2's message error: the message is optional, so only its length can be refused. */
export function sendBackMessageError(message: string): string | null {
  return message.trim().length > SEND_BACK_MESSAGE_MAX_LENGTH ? 'Keep the message to 2,000 characters or fewer.' : null;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Counts (§4, §11; zero-one-many): written-out singular and plural forms.
 * ------------------------------------------------------------------------------------------------------------------ */

/** §4's count line: `{o} open · {a} answered · {c} closed`. */
export function pointCountLine(counts: ContestMarkerCounts): string {
  return `${formatCount(counts.open)} open · ${formatCount(counts.answered)} answered · ${formatCount(counts.closed)} closed`;
}

/** §6.3, §7 and §11: `{o} open contest {point|points}`. */
export function openPointsLabel(open: number): string {
  return `${formatCount(open)} open contest ${open === 1 ? 'point' : 'points'}`;
}

/** §11's My risk assessments link: `{a} of your points answered`. */
export function answeredOfYoursLabel(answered: number): string {
  return `${formatCount(answered)} of your points answered`;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * People and instants (pilot amendment 3): a name renders only when it is non-empty after trimming; otherwise each
 * line reads its nameless form, which drops the name and keeps the line's other facts.
 * ------------------------------------------------------------------------------------------------------------------ */

export type InstantOptions = { readonly zone: string | null };

/* 17's "Parts" form: each part by its label, several joined by the middle dot (`Requestor · Risk owner`). */
const partLabels: Readonly<Record<ContestPart, string>> = {
  requestor: 'Requestor',
  'risk-owner': 'Risk owner',
  'executive-approver': 'Executive approver',
  'security-analyst': 'Security Analyst',
};
const partOrder: readonly ContestPart[] = ['requestor', 'risk-owner', 'executive-approver', 'security-analyst'];

/** The parts a person acted in, as 17's "Parts" reads them; empty for none. */
export function contestPartLabel(parts: readonly ContestPart[]): string {
  return partOrder.filter((part) => parts.includes(part)).map((part) => partLabels[part]).join(' · ');
}

/** A served display name to render, or null when it is empty after trimming. */
export function shownName(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  return trimmed ? trimmed : null;
}

const instant = (value: string, options: InstantOptions): string => formatInstant(value, { zone: options.zone, style: 'date-time' }) ?? '';

/** Joins a line's facts with the middle dot, leaving out the ones it does not have, so no separator doubles. */
const facts = (...parts: ReadonlyArray<string | null | undefined>): string => parts.filter((part): part is string => Boolean(part)).join(' · ');

type RaisedPoint = Pick<ContestPointSummary, 'status' | 'raisedBy' | 'raiserParts' | 'roundNumber' | 'raisedAt' | 'latestAnswer'>;

/** §4 and §5: `Raised by {name} · {part} · Round {n} · {instant}`, or `Raised · {part} · Round {n} · {instant}`. */
export function raisedByLine(point: RaisedPoint, options: InstantOptions): string {
  const name = shownName(point.raisedBy.name);
  return facts(
    name ? `Raised by ${name}` : 'Raised',
    contestPartLabel(point.raiserParts),
    point.roundNumber === null ? null : `Round ${formatCount(point.roundNumber)}`,
    instant(point.raisedAt, options),
  );
}

/** §4: `Answered: {Changed|Kept} by {name} · {instant}` or its nameless form; the wait line while open; null otherwise. */
export function latestAnswerLine(point: RaisedPoint, options: InstantOptions): string | null {
  const answer = point.latestAnswer;
  if (!answer) return point.status === 'open' ? 'Waiting for the Security Analyst’s answer' : null;
  const name = shownName(answer.byName);
  return facts(`Answered: ${outcomeWord[answer.outcome]}${name ? ` by ${name}` : ''}`, instant(answer.at, options));
}

const outcomeWord: Readonly<Record<ContestOutcome, string>> = { changed: 'Changed', kept: 'Kept' };

/** §5.3's answer well label: `Answer: Changed` or `Answer: Kept`. */
export function answerLabel(outcome: ContestOutcome): string {
  return `Answer: ${outcomeWord[outcome]}`;
}

/** §5.3's answer well attribution: `{name} · Security Analyst · {instant}`, or `Security Analyst · {instant}`. */
export function answerAttribution(entry: Pick<ContestEntry, 'authorName' | 'postedAt'>, options: InstantOptions): string {
  return facts(shownName(entry.authorName), 'Security Analyst', instant(entry.postedAt, options));
}

/** §5.3's reply: the name line (null leaves it out, pilot amendment 3) and the caption `{part} · {instant}`. */
export function replyAttribution(entry: Pick<ContestEntry, 'authorName' | 'authorParts' | 'postedAt'>, options: InstantOptions): { name: string | null; caption: string } {
  return { name: shownName(entry.authorName), caption: facts(contestPartLabel(entry.authorParts), instant(entry.postedAt, options)) };
}

/**
 * What an undo undid: the entry right before it, since an undo is accepted only while the act it undoes is the point's
 * last entry. Null when that entry is not on the loaded page.
 */
export function undoneKindOf(entries: readonly Pick<ContestEntry, 'sequence' | 'kind'>[], undo: Pick<ContestEntry, 'sequence'>): 'resolved' | 'withdrawn' | null {
  const previous = entries.find((candidate) => candidate.sequence === undo.sequence - 1);
  return previous?.kind === 'resolved' || previous?.kind === 'withdrawn' ? previous.kind : null;
}

/**
 * §5.3's one-line entries: the resolution, the withdrawal (the raise's Undo reads its own line) and the undo, each with
 * its nameless form. Null for a reply or an answer, which render as entries of their own, and for an undo whose undone
 * act is not loaded (undoneKindOf), so no line names the wrong act.
 */
export function contestEntryLine(entry: Pick<ContestEntry, 'kind' | 'authorName' | 'viaUndo' | 'postedAt'>, options: InstantOptions & { readonly undoneKind?: 'resolved' | 'withdrawn' | null }): string | null {
  const name = shownName(entry.authorName);
  const at = instant(entry.postedAt, options);
  switch (entry.kind) {
    case 'resolved':
      return facts(name ? `${name} resolved this point` : 'This point was resolved', at);
    case 'withdrawn':
      if (entry.viaUndo) return facts('Withdrawn with Undo straight after it was raised', at);
      return facts(name ? `${name} withdrew this point` : 'This point was withdrawn', at);
    case 'undo': {
      if (!options.undoneKind) return null;
      const act = options.undoneKind === 'resolved' ? 'resolution' : 'withdrawal';
      return facts(name ? `${name} undid the ${act}` : `The ${act} was undone`, at);
    }
    default:
      return null;
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The panel filter's address (§4; pilot amendment 2): a query, before the fragment, never inside it. PanelFilter and
 * panelFilterToSearchParams live in contest-marker-text.ts, so the markers write the address through it (WC-03).
 * ------------------------------------------------------------------------------------------------------------------ */

export type PanelActor = 'analyst' | 'participant';

/**
 * WC-13 (§5.1): the id of the target's place on the page, which the sheet's target links to: its risk's card
 * (`risk-{documentId}`, both pages), or the assessment's details (the editor's `Assessment details` section, the
 * participant page's overview). Null when nothing on the page holds it. A target that left is never linked (§5.6).
 */
export function contestTargetAnchor(target: { readonly kind: ContestPointSummary['target']['kind']; readonly riskId: string | null }, actor: PanelActor): string | null {
  if (target.kind === 'assessment-field') return actor === 'analyst' ? 'assessment-details' : 'assessment-overview';
  return target.riskId ? `risk-${target.riskId}` : null;
}

/** The panel's fragment, and a point sheet's (`#point-{k}`). */
export const CONTEST_POINTS_HASH = '#contest-points';
export function pointHash(pointNumber: number): string {
  return `#point-${pointNumber}`;
}

const panelPoints: ReadonlySet<string> = new Set(['open', 'answered', 'closed', 'all']);
type SearchParamsLike = URLSearchParams | Readonly<Record<string, string | readonly string[] | undefined>>;

/* One value of a key, or null when it is missing or repeated (a repeated key is not the panel's address). */
function single(params: SearchParamsLike, key: string): string | null {
  if (params instanceof URLSearchParams) {
    const values = params.getAll(key);
    return values.length === 1 ? values[0]! : null;
  }
  const value = params[key];
  return typeof value === 'string' ? value : null;
}

/**
 * §4: the panel filter from the page's address; a missing or unknown value reads the default (Open for analysts, All for
 * participants). `knownRiskIds`, the risks the page shows, admits a `targetRisk` only for one of them, and
 * `knownTargets`, the target keys the page names (contestTargetLabels; WC-04), a `target` only for one of them, so a chip
 * always names its target.
 */
export function panelFilterFromSearchParams(params: SearchParamsLike, actor: PanelActor, knownRiskIds?: readonly string[], knownTargets?: readonly string[]): PanelFilter {
  const points = single(params, 'points');
  const round = single(params, 'round');
  const roundNumber = round !== null && /^[1-9][0-9]?$/.test(round) ? Number(round) : null;
  /* Trimmed first, so a blank target is no filter (WD-02), as the list's schema trims it. */
  const target = single(params, 'target')?.trim();
  const kept = target && target.length <= 600 && (!knownTargets || knownTargets.includes(target)) ? target : null;
  const targetRisk = single(params, 'targetRisk');
  const riskKept = !kept && targetRisk && /^[A-Za-z0-9][A-Za-z0-9_-]{0,254}$/.test(targetRisk) && (!knownRiskIds || knownRiskIds.includes(targetRisk)) ? targetRisk : null;
  return {
    points: points !== null && panelPoints.has(points) ? points as PanelPoints : actor === 'analyst' ? 'open' : 'all',
    round: roundNumber !== null && roundNumber <= 20 ? roundNumber : null,
    mine: single(params, 'mine') === '1',
    target: kept,
    targetRisk: riskKept,
  };
}

/** A filter changed by `next`: choosing a `target` clears `targetRisk`, and choosing a `targetRisk` clears `target` (ruling 32). */
export function withPanelFilter(current: PanelFilter, next: Partial<PanelFilter>): PanelFilter {
  const merged = { ...current, ...next };
  if (next.target) return { ...merged, targetRisk: null };
  if (next.targetRisk) return { ...merged, target: null };
  return merged;
}

/** 17.2-UI-SPEC pilot amendment 6: the chip of a risk's roll-up filter, the one new string. */
export function riskTargetChip(riskNumber: string): string {
  return `Target: ${riskNumber}, its fields and controls`;
}

/** A link to the filtered panel: `{path}?{query}#contest-points`, or the bare fragment with no filter (pilot amendment 2). */
export function panelFilterHref(path: string, filter: Partial<PanelFilter>): string {
  const query = panelFilterToSearchParams(filter).toString();
  return `${path}${query ? `?${query}` : ''}${CONTEST_POINTS_HASH}`;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The send-back control (§6.1) and the answer form (§5.4), from the served acts.
 * ------------------------------------------------------------------------------------------------------------------ */

export type SendBackLine = { kind: 'control' } | { kind: 'raise-first' | 'who-can'; line: string } | null;

/** §6.1: the Send back control, the raise-first line, the who-can line, or nothing (an analyst who takes no part). */
export function sendBackLine(sendBack: { allowed: boolean; reason?: ContestActReason | undefined; ownOpenPointCount: number } | null | undefined): SendBackLine {
  if (!sendBack) return null;
  if (sendBack.allowed) return { kind: 'control' };
  if (sendBack.reason === 'SEND_BACK_NEEDS_OPEN_POINT') {
    return { kind: 'raise-first', line: 'To send the assessment back, raise a contest point first. The Security Analyst answers it before resubmitting.' };
  }
  if (sendBack.reason === 'SEND_BACK_NOT_PERMITTED') {
    return { kind: 'who-can', line: 'Risk owners and executive approvers can send the assessment back. You can raise contest points, and the Security Analyst answers each one.' };
  }
  return null;
}

/** §6.2: one of the sender's open points, `Point {k} · {target}`. */
export function ownOpenPointLine(point: { readonly number: number; readonly target: { readonly label: string | null } }): string {
  return `Point ${formatCount(point.number)} · ${point.target.label ?? 'Not recorded'}`;
}

/** §6.2's success toast, with no Undo (D-24). */
export function sentBackToast(assessmentNumber: string, roundNumber: number): string {
  return `${assessmentNumber} sent back. Acceptance round ${formatCount(roundNumber)} is closed as returned.`;
}

export type AnswerFormMode =
  | { mode: 'form'; outcomes: readonly ContestOutcome[]; line: string | null }
  | { mode: 'line'; line: string }
  | { mode: 'none' };

/**
 * §5.4: the outcomes the analyst may give, with the round-open line when only Kept is offered; the who-sees-no-form
 * line by reason; or nothing (a participant, or a point that takes no answer now).
 */
export function answerFormMode(answer: { allowed: boolean; reason?: ContestActReason | undefined; outcomes?: readonly ContestOutcome[] }, roundNumber: number | null): AnswerFormMode {
  if (answer.allowed) {
    const outcomes = answer.outcomes ?? [];
    const keptOnly = outcomes.length === 1 && outcomes[0] === 'kept';
    return {
      mode: 'form',
      outcomes,
      line: keptOnly && roundNumber
        ? `Acceptance round ${formatCount(roundNumber)} is open, so the assessment can’t change yet. You can answer Kept now, or answer once the round is returned or recalled.`
        : null,
    };
  }
  switch (answer.reason) {
    case 'OWN_REQUEST':
      return { mode: 'line', line: 'You raised this request, so another Security Analyst answers its contest points.' };
    case 'ACTOR_IS_RISK_OWNER':
      return { mode: 'line', line: 'You’re a risk owner on this assessment, so another Security Analyst answers its contest points.' };
    case 'ACTOR_IS_EXECUTIVE_APPROVER':
      return { mode: 'line', line: 'You’re an executive approver on this assessment, so another Security Analyst answers its contest points.' };
    default:
      return { mode: 'none' };
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Undo and no lost input (D-24).
 * ------------------------------------------------------------------------------------------------------------------ */

/** Undo shows while the server's window lasts: up to and including `until`, never after it, never without it. */
export function undoAvailable(until: string | null | undefined, now: Date | number): boolean {
  if (!until) return false;
  const end = Date.parse(until);
  const at = typeof now === 'number' ? now : now.getTime();
  return Number.isFinite(end) && at <= end;
}

export type ContestDraftScope =
  | { kind: 'raise'; targetKey: string }
  | { kind: 'reply'; pointNumber: number }
  | { kind: 'answer'; pointNumber: number }
  | { kind: 'send-back'; roundNumber: number };

/**
 * The session store key of a contest draft (Phase 13 §9.3): `csrm-draft:contest-{kind}:{owner}:{assessment}:{scope}`,
 * under the store's prefix, so signing out clears it. `personId` is the draft owner key (draft-owner-key.ts), opaque, so
 * no personal value is stored in clear (T-13-32, T-17.2-37). The key has the store's `{kind}:{owner}:{record}` form, with
 * the record `{assessment}:{scope}`.
 */
export function contestDraftKey(input: { personId: string; assessmentId: string; scope: ContestDraftScope }): string {
  const { scope } = input;
  const scopeId = scope.kind === 'raise' ? scope.targetKey : scope.kind === 'send-back' ? String(scope.roundNumber) : String(scope.pointNumber);
  return `${SESSION_DRAFT_PREFIX}contest-${scope.kind}:${input.personId}:${input.assessmentId}:${scopeId}`;
}

/*
 * The session store (13 §9.3) under a contestDraftKey (WC-15: the one copy the sheet, the answer, the raise form and send
 * back share). A browser without storage keeps the text on the page only: a read is null and a write keeps nothing.
 */
export function readSessionDraft(key: string | null): string | null {
  if (!key) return null;
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
/** Keeps `value` under `key`, or clears the key for an empty value. */
export function writeSessionDraft(key: string | null, value: string): void {
  if (!key) return;
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch { /* Not kept; the text stays in the field. */ }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The copy guard (D-25): a point is never a comment, dispute, objection, declined or rejected.
 * ------------------------------------------------------------------------------------------------------------------ */

export const CONTEST_COPY_FORBIDDEN_WORDS = ['Comment', 'Dispute', 'Objection', 'Decline', 'Reject'] as const;
const forbiddenWord = new RegExp(`\\b(${CONTEST_COPY_FORBIDDEN_WORDS.join('|')})`, 'i');

/** Throws when contest copy uses a word D-25 refuses for a point, in any form (`Rejected`, `comments`). */
export function assertContestCopy(text: string): void {
  const found = forbiddenWord.exec(text);
  if (found) throw new Error(`Contest copy uses “${found[1]}”, which a contest point is never called (D-25).`);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Raising, answering and closing (17.2-12; 17.2-UI-SPEC §3, §5.4, §5.5; orchestrator amendments 1 and 5; pilot
 * amendment 3): the targets as the reader saw them, and every line and toast of the acts.
 * ------------------------------------------------------------------------------------------------------------------ */

/**
 * "Targets are named as the reader saw them": `Assessment details · {field label}`, `{risk number}`, `{risk number} ·
 * {field label}` or `{risk number} · {control name}`, with the field label served from the target vocabulary.
 */
export function contestTargetLabel(target: ContestTargetRef, names: { riskNumber?: string | null; fieldLabel?: string | null; controlName?: string | null }): string {
  const riskNumber = names.riskNumber ?? '';
  switch (target.kind) {
    case 'assessment-field': return facts(ASSESSMENT_DETAILS, names.fieldLabel);
    case 'risk': return riskNumber;
    case 'risk-field': return facts(riskNumber, names.fieldLabel);
    case 'control-implementation': return facts(riskNumber, names.controlName);
  }
}

/** §3.2's reason hint. */
export const CONTEST_REASON_HINT = 'Say what you disagree with and why. The Security Analyst and everyone taking part will read it. A contest point can’t be changed once raised; you can withdraw it.';
/** §3.1: what `Ask for another approver`'s form hint adds. */
export const ANOTHER_APPROVER_HINT = 'The Security Analyst can name another executive approver once the assessment is sent back or the round recalled.';
/** Phase 13 §9.3's restored draft line. */
export const RESTORED_FROM_SESSION = 'Restored from earlier in this session.';

/** §3.2: `{where} already has {n} contest {point|points}.` with its figure link `Show {them|it}`; null with none. */
export function earlierPointsLine(where: string, count: number): { line: string; link: string } | null {
  if (count <= 0) return null;
  return { line: `${where} already has ${formatCount(count)} contest ${count === 1 ? 'point' : 'points'}.`, link: count === 1 ? 'Show it' : 'Show them' };
}

/** §3.2's Undo toast after a raise, and its confirmation (D-06). */
export function raisedToast(pointNumber: number, targetLabel: string): string {
  return `Contest point ${formatCount(pointNumber)} raised on ${targetLabel}. The Security Analyst is told.`;
}
export function raiseUndoneToast(pointNumber: number): string {
  return `Contest point ${formatCount(pointNumber)} withdrawn.`;
}

/** §5.5's toasts: `Point {k} resolved.` or `Point {k} withdrawn.`, and Undo's `Point {k} is {answered|open} again.` */
export function closingToast(kind: 'resolved' | 'withdrawn', pointNumber: number): string {
  return `Point ${formatCount(pointNumber)} ${kind}.`;
}
export function closingUndoneToast(pointNumber: number, status: 'answered' | 'open'): string {
  return `Point ${formatCount(pointNumber)} is ${status} again.`;
}

/* The raiser's part a nameless line names (pilot amendment 3), the decider's part first. */
function raiserPartWords(parts: readonly ContestPart[]): string {
  if (parts.includes('risk-owner')) return 'risk owner';
  if (parts.includes('executive-approver')) return 'executive approver';
  return 'Requestor';
}

/** §5.4's hint by outcome, naming the raiser, or ending `Everyone taking part will read it.` without a name. */
export function answerHint(outcome: ContestOutcome, raiserName: string | null | undefined): string {
  const name = shownName(raiserName);
  const first = outcome === 'changed' ? 'Say what you changed and where.' : 'Say why the assessment stays as it is.';
  return `${first} ${name ? `${name} and everyone taking part will read it.` : 'Everyone taking part will read it.'} An answer can’t be changed; you can answer again.`;
}

/** §5.4's labels by outcome. */
export function answerFieldLabel(outcome: ContestOutcome): string {
  return outcome === 'changed' ? 'What changed' : 'Why it’s kept';
}

/** §5.4's polite status once an answer is posted, or pilot amendment 3's nameless form from the raiser's part. */
export function answerPostedStatus(raiserName: string | null | undefined, raiserParts: readonly ContestPart[]): string {
  const name = shownName(raiserName);
  return name ? `Answer posted. ${name} is told.` : `Answer posted. The ${raiserPartWords(raiserParts)} who raised it is told.`;
}

/** §5.4: `Changed` chosen while the comparison shows the target unchanged (D-08: never blocking). */
export function unchangedTargetCaption(targetLabel: string): string {
  return `${targetLabel} itself hasn’t changed. Say what changed elsewhere.`;
}

/** §5.3 (17.2-UI-SPEC pilot amendment 8, R7): the visually hidden polite status once a reply is posted, as 13 §9.1's `Note added.` */
export const REPLY_POSTED = 'Reply posted.';

/** §5.4: the caption on a point already answered. */
export const ANSWERING_AGAIN = 'You’re answering again. Your answer replaces the earlier one, which stays in the thread.';

/* ---------------------------------------------------------------------------------------------------------------------
 * The panel's order and query, and the raise form's targets (WC-15: pure mappings, moved here from the components).
 * ------------------------------------------------------------------------------------------------------------------ */

const statusRank: Readonly<Record<ContestPointSummary['status'], number>> = { open: 0, answered: 1, resolved: 2, withdrawn: 2 };

/** §4: open first, then answered, then closed; within each, by number. */
export function ordered(points: readonly ContestPointSummary[]): ContestPointSummary[] {
  return [...points].sort((left, right) => statusRank[left.status] - statusRank[right.status] || left.number - right.number);
}

/** The list query a filter sends: the status always, the other keys only when set. */
export function listFilter(filter: PanelFilter) {
  return {
    points: filter.points,
    ...(filter.round === null ? {} : { round: filter.round }),
    ...(filter.mine ? { mine: true } : {}),
    ...(filter.target === null ? {} : { target: filter.target }),
    ...(filter.targetRisk === null ? {} : { riskId: filter.targetRisk }),
  };
}

/** Where the raise form opens: `assessment`, or a risk with the whole risk, one of its fields or one of its controls, or nothing. */
export type ContestPreset = {
  readonly where: 'assessment' | { readonly riskId: string };
  readonly what: { readonly kind: 'risk' } | { readonly kind: 'field'; readonly field: string } | { readonly kind: 'control'; readonly controlImplementationId: string } | null;
  /** §3.1: `Ask for another approver` adds its line to the hint. */
  readonly anotherApprover?: boolean;
};
export type ContestWhat = ContestPreset['what'];

/** §3.1: a follow-up opens on the answered point's own target. */
export function presetOf(target: ContestPointSummary['target']): ContestPreset {
  if (target.kind === 'assessment-field') return { where: 'assessment', what: target.field ? { kind: 'field', field: target.field } : null };
  const where = { riskId: target.riskId ?? '' };
  if (target.kind === 'risk-field' && target.field) return { where, what: { kind: 'field', field: target.field } };
  if (target.kind === 'control-implementation' && target.controlImplementationId) return { where, what: { kind: 'control', controlImplementationId: target.controlImplementationId } };
  return { where, what: { kind: 'risk' } };
}

/** The raise form's `What` as its radio value, and back. */
export function whatValue(what: ContestWhat): string {
  if (!what) return '';
  return what.kind === 'risk' ? 'risk' : what.kind === 'field' ? `field:${what.field}` : `control:${what.controlImplementationId}`;
}
export function whatOf(value: string): ContestWhat {
  if (value === 'risk') return { kind: 'risk' };
  if (value.startsWith('field:')) return { kind: 'field', field: value.slice(6) };
  if (value.startsWith('control:')) return { kind: 'control', controlImplementationId: value.slice(8) };
  return null;
}

/** The target a `Where` and a `What` name, or null with nothing chosen. */
export function targetOf(where: ContestPreset['where'], what: ContestWhat): ContestTargetRef | null {
  if (!what) return null;
  if (where === 'assessment') return what.kind === 'field' ? { kind: 'assessment-field', field: what.field } : null;
  if (what.kind === 'risk') return { kind: 'risk', riskId: where.riskId };
  if (what.kind === 'field') return { kind: 'risk-field', riskId: where.riskId, field: what.field };
  return { kind: 'control-implementation', riskId: where.riskId, controlImplementationId: what.controlImplementationId };
}

/** The raise's target as the action takes it. */
export function targetInput(target: ContestTargetRef): ContestTargetInput {
  switch (target.kind) {
    case 'assessment-field': return { kind: target.kind, field: target.field as ContestTargetInput['field'] };
    case 'risk': return { kind: target.kind, riskId: target.riskId };
    case 'risk-field': return { kind: target.kind, field: target.field as ContestTargetInput['field'], riskId: target.riskId };
    case 'control-implementation': return { kind: target.kind, riskId: target.riskId, controlImplementationId: target.controlImplementationId };
  }
}
