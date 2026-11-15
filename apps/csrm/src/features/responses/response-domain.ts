import type { AnalystResponseStage } from '@/features/assessments/assessment-server-schema';
import type { ConflictReason } from '@/lib/api/conflict-reasons';

/*
 * The response stage's plain facts and sentences for the analyst's editor (17-UI-SPEC §2 to §5; D-09 to D-18, D-69,
 * D-73). Zod-free and client-safe: the client islands read it, and it parses no transport response (the typed service
 * does), so it is not a parser inventory entry. Every sentence is 17-UI-SPEC's, worded once here. Nothing here is
 * authorisation: Strapi decides who may nominate, release and close (17-05, 17-06, 17-09).
 */

/** One numbered response round as the contract's ResponseRound serves it (D-09, D-12). */
export type ResponseRound = {
  readonly number: number;
  readonly openedAt: string;
  readonly openedBy: { readonly documentId: string; readonly displayName: string } | null;
  readonly message: string | null;
  readonly closedAt: string | null;
  readonly closedBy: { readonly documentId: string; readonly displayName: string } | null;
  readonly askedCount: number;
  readonly submittedCount: number;
};

/* ---- Submitted responses and their decisions (17-UI-SPEC §8, §9; D-36, D-38; 17-16) ---- */

type Person = { readonly documentId: string; readonly displayName: string };

/** The Security Analyst's decision on an item, as ResponseItemDecisionView serves it. */
export type ResponseItemDecision = {
  readonly decision: 'accepted' | 'rejected' | 'lapsed';
  readonly reason: string | null;
  readonly decidedBy: Person | null;
  readonly decidedAt: string | null;
  readonly changed: readonly ('controlStatus' | 'ownerId' | 'dueDate' | 'evidence')[];
  readonly controlImplementationId: string | null;
  readonly controlLabel: string | null;
  /** For an accepted proposed risk owner, the owner it replaced while still an active user; else null. */
  readonly previousOwner: Person | null;
};

/** One item of a submitted response, as proposed (ResponseItemView). */
export type ResponseItem = {
  readonly documentId: string;
  readonly riskId: string;
  readonly position: number;
  readonly kind: 'proposed-control' | 'proposed-owner' | 'comment';
  readonly controlKey: string | null;
  readonly title: string | null;
  readonly description: string | null;
  readonly controlStatus: 'Existing' | 'Planned' | null;
  readonly owner: Person | null;
  readonly dueDate: string | null;
  readonly evidence: string | null;
  readonly reason: string | null;
  readonly text: string | null;
  readonly decision: ResponseItemDecision | null;
};

/** One submitted response, attributed (SubmittedResponse). */
export type SubmittedResponse = {
  readonly documentId: string;
  readonly responder: Person;
  readonly parts: readonly ('requestor' | 'risk-owner')[];
  readonly former: boolean;
  readonly submittedAt: string;
  readonly nothingToAdd: boolean;
  readonly items: readonly ResponseItem[];
};

/** Every round of an assessment, newest first, with its submitted responses (ResponseRoundsView). */
export type ResponseRoundsView = {
  readonly rounds: readonly { readonly round: ResponseRound; readonly responses: readonly SubmittedResponse[] }[];
};

/** The analyst's values for an accepted proposed control (ResponseDecisionAccept). */
export type ResponseDecisionAccept = {
  readonly controlId?: string;
  readonly controlStatus?: 'Existing' | 'Planned';
  readonly ownerId?: string | null;
  readonly dueDate?: string | null;
  readonly evidence?: string | null;
  readonly effectivenessRating?: 'Effective' | 'Partially Effective' | 'Ineffective' | 'Not Assessed';
};

/** One decision on one item (ResponseDecision): reject needs a reason, and so does an accept that changes a value. */
export type ResponseDecision = {
  readonly itemId: string;
  readonly action: 'accept' | 'reject' | 'restore';
  readonly accept?: ResponseDecisionAccept;
  readonly reason?: string;
};

/** What a decision batch applied, and what it found already so (ResponseDecisionResult). */
export type ResponseDecisionResult = {
  readonly applied: readonly { readonly itemId: string; readonly action: 'accept' | 'reject' | 'restore'; readonly controlImplementationId?: string }[];
  readonly unchanged: readonly { readonly itemId: string }[];
};

/** One item as a Risk's `Responses` lists it: the item, with its response's attribution and its round. */
export type RiskResponseEntry = {
  readonly item: ResponseItem;
  readonly responder: Person;
  readonly parts: readonly ('requestor' | 'risk-owner')[];
  readonly former: boolean;
  readonly submittedAt: string;
  readonly roundNumber: number;
  /** The round is closed, so its proposals may be decided (§9). */
  readonly roundClosed: boolean;
};

/**
 * §8.1: each Risk's submitted items, newest round first, then by submission time, then by position (the view's own
 * order). Only submitted responses are served, so a draft never shows.
 */
export function responseEntriesByRisk(view: ResponseRoundsView): ReadonlyMap<string, readonly RiskResponseEntry[]> {
  const byRisk = new Map<string, RiskResponseEntry[]>();
  for (const { round, responses } of view.rounds) {
    for (const response of responses) {
      for (const item of response.items) {
        const entry: RiskResponseEntry = {
          item,
          responder: response.responder,
          parts: response.parts,
          former: response.former,
          submittedAt: response.submittedAt,
          roundNumber: round.number,
          roundClosed: round.closedAt !== null,
        };
        byRisk.set(item.riskId, [...(byRisk.get(item.riskId) ?? []), entry]);
      }
    }
  }
  return byRisk;
}

/**
 * §9.3: the source note of each mitigation control added from a response, by its control implementation:
 * `From {name}’s response, round {n}`.
 */
export function addedControlSources(view: ResponseRoundsView): Readonly<Record<string, string>> {
  const sources: Record<string, string> = {};
  for (const { round, responses } of view.rounds) {
    for (const response of responses) {
      for (const item of response.items) {
        const implementationId = item.decision?.decision === 'accepted' ? item.decision.controlImplementationId : null;
        if (implementationId) sources[implementationId] = `From ${response.responder.displayName}’s response, round ${formatCount(round.number)}`;
      }
    }
  }
  return sources;
}

/** One Risk's new owner, or null to clear it (RiskOwnerNominationRequest). */
export type RiskOwnerPair = { readonly riskId: string; readonly ownerId: string | null };

/** What a nomination applied, with each owner it replaced, and what it found already so (RiskOwnerNominationResult). */
export type RiskOwnerNominationResult = {
  readonly applied: readonly { readonly riskId: string; readonly previousOwnerId: string | null; readonly ownerId: string | null }[];
  readonly unchanged: readonly { readonly riskId: string }[];
};

export type ResponseStage = AnalystResponseStage;
export type Participant = AnalystResponseStage['participants'][number];
export type ResponseRounds = AnalystResponseStage['responseRounds'];
export type ReleaseForResponseReadiness = AnalystResponseStage['releaseForResponseReadiness'];
export type ReleaseForResponseRequirement = ReleaseForResponseReadiness['requirements'][number];
export type ReleaseForResponseFacts = AnalystResponseStage['releaseForResponse'];

/** A refused response stage act: its kind, the U family's sentence, and the closed reason and status it came from. */
export type ResponseRefusal = {
  readonly kind: 'field' | 'blocked' | 'retryable';
  readonly message: string;
  readonly reason?: ConflictReason;
  readonly status?: number;
};

export type ResponseActionResult<T> = { ok: true; data: T } | ({ ok: false } & ResponseRefusal);

/** The longest message to participants, counted after trimming (ResponseRoundOpenRequest; D-09). */
export const RESPONSE_MESSAGE_MAX_LENGTH = 2_000;

/** §3.2's over-limit field error, which U2's 400 row repeats. */
export const MESSAGE_TOO_LONG = 'Keep the message to 2,000 characters or fewer.';

const formatCount = (count: number): string => count.toLocaleString('en-AU');

/** `{n} {singular|plural}` with the count in the en-AU form (UI-D22: written-out plurals). */
export function countOf(count: number, singular: string, plural: string): string {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

/** The message's field error, or null when it may be sent (§3.2). */
export function releaseMessageError(message: string): string | null {
  return message.trim().length > RESPONSE_MESSAGE_MAX_LENGTH ? MESSAGE_TOO_LONG : null;
}

/** The number the next release for response opens (§3.1, §3.2): one past the latest round, or 1. */
export function nextRoundNumber(rounds: { readonly latest: { readonly number: number } | null }): number {
  return (rounds.latest?.number ?? 0) + 1;
}

/**
 * A person as the confirmation names them (§3.2; "Parts"): `{name} · Requestor`, `{name} · Risk owner of {k} {risk|risks}`,
 * or both joined by the middle dot, the Requestor first.
 */
export function participantLine(person: Pick<Participant, 'displayName' | 'parts' | 'ownedRiskCount'>): string {
  const parts: string[] = [];
  if (person.parts.includes('requestor')) parts.push('Requestor');
  if (person.parts.includes('risk-owner')) parts.push(`Risk owner of ${countOf(person.ownedRiskCount, 'risk', 'risks')}`);
  return [person.displayName, ...parts].join(' · ');
}

/** §3.2's line when earlier rounds left proposals undecided, or null when they left none. */
export function undecidedEarlierLine(count: number): string | null {
  if (count <= 0) return null;
  return `${countOf(count, 'proposal', 'proposals')} from earlier rounds ${count === 1 ? 'is' : 'are'} still awaiting your decision. You can decide them after this round closes.`;
}

/** §3.1's count line. */
export function readinessCountLine({ met, ready, total }: { met: number; total: number; ready: boolean }): string {
  return ready ? 'Ready to release for response' : `${formatCount(met)} of ${formatCount(total)} requirements met`;
}

/** §3.2's success toast. */
export function releasedForResponseToast(assessmentNumber: string, roundNumber: number): string {
  return `${assessmentNumber} released for response. Round ${formatCount(roundNumber)} is open.`;
}

/** §3.2's body line under the participant list. */
export function nothingIsFinalLine(roundNumber: number): string {
  return `Nothing is final. Editing pauses until you close round ${formatCount(roundNumber)}, and you decide each response after that.`;
}

/** §3.2's message hint. */
export function messageHint(roundNumber: number): string {
  return `Shown with round ${formatCount(roundNumber)}. Plain text, up to 2,000 characters. It isn’t sent to the AI.`;
}

/** §5.1's line at the head of Identified Risks while a round is open. */
export function roundPauseLine(roundNumber: number): string {
  return `Editing is paused while round ${formatCount(roundNumber)} is open. Close the round to edit, decide responses or ask the AI.`;
}

/** §5.1's line in the AI proposals section while a round is open. */
export function aiRoundPauseLine(roundNumber: number): string {
  return `Round ${formatCount(roundNumber)} is open for responses, so the AI can’t be asked and proposals can’t be decided until you close it.`;
}

/** §4.1's figure link to the Participants section. */
export function submittedFigure(submitted: number, asked: number): string {
  return `${formatCount(submitted)} of ${countOf(asked, 'response', 'responses')} submitted`;
}

/**
 * X-15's line for an analyst who is not the assigned one (§3.1, §4.1), or §3.1's pick-up line when nobody holds the
 * request. A shared request always keeps an assigned analyst (17-06), so an open round with none names nobody: null.
 */
export function assignedAnalystLine(name: string | null, act: 'release' | 'close'): string | null {
  if (act === 'close') return name === null ? null : `${name}, the assigned Security Analyst, closes this round.`;
  return name === null
    ? 'Pick up this request to release it for response.'
    : `${name}, the assigned Security Analyst, releases this assessment for response.`;
}

/** An English list: `A`, `A and B`, `A, B and C`. */
export function englishList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The outstanding readiness labels, each named once, in the served order (U2's `{outstanding labels}`). */
export function outstandingLabels(readiness: Pick<ReleaseForResponseReadiness, 'requirements'>): string[] {
  return [...new Set(readiness.requirements.filter((requirement) => requirement.state === 'outstanding').map((requirement) => requirement.label))];
}

/** The session store's key for a draft that belongs to one assessment (13 UI-D31's pattern). */
export const RELEASE_MESSAGE_DRAFT = 'response-round-message';

/* ---- Risk owner nomination and the Participants section (17-UI-SPEC §2; D-16 to D-21) ---- */

/** An active Risk as the Participants section and the nomination sheet read it. */
export type NominationRisk = {
  readonly documentId: string;
  readonly riskNumber: string;
  readonly riskStatement: string | null;
  /** The owner's id, or null when the Risk has none. */
  readonly riskOwner: string | null;
};

/** The owners a nomination is applying, by Risk id, while it waits for the server (§5 Optimistic UI). */
export type OwnerOverlay = Readonly<Record<string, string | null>>;

/** How the sheet opens: one owner for every risk, or for the risks chosen. */
export type NominationMode = 'every' | 'selected';

/** The session store's kind for the nomination sheet's choice (13 UI-D31's pattern). */
export const NOMINATION_DRAFT = 'risk-owner-nomination';

/** §2.2's failure toast title. */
export const RISK_OWNERS_NOT_SET = 'Risk owners not set';

/** §2.2's Undo confirmation. */
export const RISK_OWNERS_RESTORED = 'Risk owners restored.';

/** §5.2's line for an analyst who is a named risk owner, which replaces every withheld control. */
export const NAMED_OWNER_LINE = 'You’re a risk owner on this assessment, so another Security Analyst edits it, sets its risk owners, decides its responses and asks the AI about it. You can still read it, and respond on your risks.';

/** X-40's caption for the request's assigned Security Analyst in an owner field (§11; D-20). */
export const ASSIGNED_ANALYST_NOT_ELIGIBLE = 'Assigned Security Analyst - can’t own a risk';

/** §2.2's hint for the person picker in an owner field. */
export const OWNER_PICKER_HINT = 'Type at least 2 letters of a name. People on this request are listed first.';

/** The Risk's owner, the nomination being applied first. */
export function ownerOf(risk: NominationRisk, overlay: OwnerOverlay | null): string | null {
  return overlay && Object.hasOwn(overlay, risk.documentId) ? overlay[risk.documentId] ?? null : risk.riskOwner;
}

/** §2.1's owner coverage over the active Risks: how many have an owner, and which have none. */
export function ownerCoverage(risks: readonly NominationRisk[], overlay: OwnerOverlay | null): { owned: number; total: number; unownedIds: string[] } {
  const unownedIds = risks.filter((risk) => ownerOf(risk, overlay) === null).map((risk) => risk.documentId);
  return { owned: risks.length - unownedIds.length, total: risks.length, unownedIds };
}

/** §2.1's coverage line. */
export function coverageLine(owned: number, total: number): string {
  return `${formatCount(owned)} of ${countOf(total, 'risk has', 'risks have')} a risk owner`;
}

/** §2.1's figure link to the risks without an owner. */
export function withoutOwnerFigure(count: number): string {
  return `${formatCount(count)} without an owner`;
}

/** §2.1's line while a round is open, which stands in for the nomination actions. */
export function nominationPausedLine(roundNumber: number): string {
  return `Risk owners can change once round ${formatCount(roundNumber)} is closed.`;
}

/** A person's part on the request, as §2.1's table and cards read it ("Parts"). */
export function partLabel(parts: readonly string[]): string {
  return [parts.includes('requestor') ? 'Requestor' : null, parts.includes('risk-owner') ? 'Risk owner' : null].filter((part) => part !== null).join(' · ');
}

/** §2.1's card line: `{k} risks owned`. */
export function risksOwnedLine(count: number): string {
  return `${countOf(count, 'risk', 'risks')} owned`;
}

/** The sheet's action name (§2.2): `Set {name} as risk owner of {k} {risk|risks}`. */
export function setOwnerActionName(name: string, count: number): string {
  return `Set ${name} as risk owner of ${countOf(count, 'risk', 'risks')}`;
}

/** §2.2's success toast. */
export function ownersSetToast(name: string, count: number): string {
  return `${name} is now the risk owner of ${countOf(count, 'risk', 'risks')}.`;
}

/** §2.2's info toast when every pair was already so. */
export function alreadyOwnsToast(name: string, count: number): string {
  return `${name} already owns ${count === 1 ? 'that risk' : 'those risks'}.`;
}

/** A Participants row: the served person, with their owned count and parts as the nomination being applied leaves them. */
export type ParticipantRow = Participant & { readonly pending: boolean };

/**
 * §2.1's people while a nomination is applying (§5 Optimistic UI): each person's owned count recounted over the active
 * Risks with the overlay, a person who now owns none dropping their owner part, and a new owner added by name. With no
 * overlay the served list stands as it is. The Requestor comes first, then the owners by name.
 */
export function participantRows(
  participants: readonly Participant[],
  risks: readonly NominationRisk[],
  overlay: OwnerOverlay | null,
  names: Readonly<Record<string, string>>,
): ParticipantRow[] {
  if (!overlay) return participants.map((person) => ({ ...person, pending: false }));
  const counts = new Map<string, number>();
  for (const risk of risks) {
    const owner = ownerOf(risk, overlay);
    if (owner !== null) counts.set(owner, (counts.get(owner) ?? 0) + 1);
  }
  const changedOwners = new Set(risks.flatMap((risk) => (Object.hasOwn(overlay, risk.documentId) ? [risk.riskOwner, overlay[risk.documentId] ?? null] : [])));
  const rows: ParticipantRow[] = [];
  for (const person of participants) {
    const owned = counts.get(person.documentId) ?? 0;
    const parts = [...(person.parts.includes('requestor') ? ['requestor' as const] : []), ...(owned > 0 ? ['risk-owner' as const] : [])];
    if (parts.length === 0) continue;
    rows.push({ ...person, parts, ownedRiskCount: owned, pending: changedOwners.has(person.documentId) });
  }
  const known = new Set(participants.map((person) => person.documentId));
  for (const [documentId, owned] of counts) {
    if (known.has(documentId)) continue;
    rows.push({ documentId, displayName: names[documentId] ?? 'Name not available', parts: ['risk-owner'], ownedRiskCount: owned, responseStatus: null, submittedAt: null, pending: true });
  }
  const requestorFirst = (row: ParticipantRow) => (row.parts.includes('requestor') ? 0 : 1);
  return rows.sort((left, right) => requestorFirst(left) - requestorFirst(right) || left.displayName.localeCompare(right.displayName, 'en-AU'));
}

/* ---- The round panel's close and closed states (17-UI-SPEC §4; D-12) ---- */

/** Who was asked in the open round and has not submitted: §4.2 confirms only when someone is. */
export function outstandingNames(participants: readonly Pick<Participant, 'displayName' | 'responseStatus'>[]): string[] {
  return participants.filter((person) => person.responseStatus === 'requested' || person.responseStatus === 'draft').map((person) => person.displayName);
}

/** §4.2's confirmation body. */
export function notSubmittedLine(names: readonly string[]): string {
  return `${englishList(names)} ${names.length === 1 ? 'hasn’t' : 'haven’t'} submitted a response. Closing ends their turn in this round. Their drafts are kept and come back if you open another round.`;
}

/** §4.2's success toast, with the proposals that now await a decision when the count is known. */
export function roundClosedToast(roundNumber: number, undecided: number | null): string {
  const closed = `Round ${formatCount(roundNumber)} closed.`;
  if (undecided === null || undecided <= 0) return closed;
  return `${closed} ${formatCount(undecided)} ${undecided === 1 ? 'proposal awaits' : 'proposals await'} your decision.`;
}

/** §4.1's figure link on a closed round with proposals undecided. */
export function awaitingDecisionFigure(count: number): string {
  return `${countOf(count, 'proposal', 'proposals')} awaiting your decision`;
}

/** §4.1's line on a closed round with every proposal decided. */
export function everyProposalDecidedLine(roundNumber: number): string {
  return `Every proposal from round ${formatCount(roundNumber)} is decided.`;
}

/** §3.1's caption under an outstanding `Responses decided`. */
export function awaitingDecisionCaption(count: number): string {
  return `${formatCount(count)} awaiting decision`;
}

/* ---- The participant's own response (17-UI-SPEC §6.3, §6.4, §7; D-31 to D-35; 17-17) ---- */

/** One proposed mitigation control in the participant's own words (ResponseDraftControl), as the form holds it. */
export type ResponseDraftControl = {
  readonly key: string;
  readonly status: 'Existing' | 'Planned';
  readonly title?: string;
  readonly description?: string;
  readonly ownerId?: string;
  readonly dueDate?: string;
  readonly evidence?: string;
};

/** What the participant proposes on one Risk (ResponseDraftRisk). A proposed owner without a person is the form's only. */
export type ResponseDraftRisk = {
  readonly riskId: string;
  readonly controls: readonly ResponseDraftControl[];
  readonly proposedOwner?: { readonly ownerId: string; readonly reason?: string };
  readonly comment?: string;
};

/** The draft envelope v1 (ResponseDraft), rewritten whole on each save. */
export type ResponseDraft = {
  readonly schemaVersion: 1;
  readonly nothingToAdd: boolean;
  readonly risks: readonly ResponseDraftRisk[];
};

export type MyResponseStatus = 'requested' | 'draft' | 'submitted' | 'not-submitted';

/** The caller's own response in the open round, or else in the latest round (MyResponse). */
export type MyResponse = {
  readonly round: { readonly number: number; readonly openedAt: string; readonly closedAt: string | null } | null;
  readonly status: MyResponseStatus | null;
  readonly savedAt: string | null;
  readonly submittedAt: string | null;
  readonly nothingToAdd: boolean;
  readonly carriedFromRound: number | null;
  readonly draft: ResponseDraft;
  readonly permittedRiskIds: readonly string[];
  /** Each distinct eligible person the draft names, in first-mention order (display only; never sent back). */
  readonly people: readonly Person[];
  /** The request's assigned Security Analyst, who may never be proposed as a risk owner; null when nobody holds it. */
  readonly assignedAnalystId: string | null;
};

export type ResponseIssueField = 'title' | 'ownerId' | 'dueDate' | 'evidence' | 'reason' | 'nothingToAdd';

/** One thing a submission still needs (ResponseIncompleteErrorResponse's issue). */
export type ResponseIssue = { readonly riskId: string | null; readonly key?: string; readonly field: ResponseIssueField };

/** §7.1: the most proposed mitigation controls one Risk's response holds. */
export const RESPONSE_CONTROLS_MAX = 10;

/** The fields' limits (ResponseDraftControl, ResponseDraftRisk). */
export const RESPONSE_TITLE_MAX_LENGTH = 200;
export const RESPONSE_TEXT_MAX_LENGTH = 2_000;
export const RESPONSE_REASON_MAX_LENGTH = 500;

/** The draft's bounds (ResponseDraft): at most 500 items, and 262,144 bytes once serialised as UTF-8. */
export const RESPONSE_ITEMS_MAX = 500;
export const RESPONSE_DRAFT_MAX_BYTES = 262_144;

/** R1 item 1 (§7.4; WD-04): the save status of a draft over its bounds, which is not sent. */
export const RESPONSE_TOO_LONG = 'Your response is too long to save. Shorten some text or remove a control. Your changes are kept here.';

/**
 * Whether a draft as the contract takes it (`wireDraft`'s result) is within the bounds the server holds it to: its items
 * (each control, proposed owner and comment) and its serialised size in UTF-8 bytes, so an over-bound draft is never sent.
 */
export function draftWithinBounds(wire: ResponseDraft): boolean {
  const items = wire.risks.reduce((count, risk) => count + risk.controls.length + (risk.proposedOwner ? 1 : 0) + (risk.comment === undefined ? 0 : 1), 0);
  if (items > RESPONSE_ITEMS_MAX) return false;
  return new TextEncoder().encode(JSON.stringify(wire)).length <= RESPONSE_DRAFT_MAX_BYTES;
}

/* A value with every object's keys in order, so two drafts compare by content (WD-05). */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

/** Whether two drafts as the contract takes them hold the same content, whatever their keys' order. */
export function sameDraft(a: ResponseDraft, b: ResponseDraft): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** An empty draft: nothing proposed, and Nothing to add not chosen (D-35). */
export const EMPTY_RESPONSE_DRAFT: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [] };

const text = (value: string | undefined): string => value?.trim() ?? '';

/** A key for a new control, unique within its Risk and within the contract's pattern (`^[A-Za-z0-9_-]{1,64}$`). */
export function newControlKey(): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replaceAll('-', '')
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `c${random}`.slice(0, 33);
}

/** Whether a Risk's response holds an item: a control, a proposed owner with their person, or a comment. */
export function riskHasResponse(risk: ResponseDraftRisk | undefined): boolean {
  if (!risk) return false;
  return risk.controls.length > 0 || Boolean(risk.proposedOwner?.ownerId) || text(risk.comment).length > 0;
}

/** The permitted Risks with a response, for §6.3's progress line. */
export function risksWithResponse(draft: ResponseDraft, permittedRiskIds: readonly string[]): number {
  return draft.risks.filter((risk) => permittedRiskIds.includes(risk.riskId) && riskHasResponse(risk)).length;
}

/** §6.3's progress line, over the Risks the person may respond on. */
export function progressLine(withResponse: number, permitted: number): string {
  return `${formatCount(withResponse)} of ${countOf(permitted, 'risk has', 'risks have')} a response`;
}

/** The UTC calendar date the server checks a due date against, `YYYY-MM-DD`. */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** The last due date a Planned control may take: five years after `today` (a 29 February rolls to 1 March). */
export function latestDueDate(today: string): string {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year + 5, month - 1, day)).toISOString().slice(0, 10);
}

/** §7.2's due date error, or null when the date may be submitted. */
export function dueDateError(value: string | undefined, today: string): string | null {
  const date = text(value);
  if (!date) return 'Enter the date the control will be in place.';
  if (date < today) return 'Enter a date from today onwards.';
  if (date > latestDueDate(today)) return 'Enter a date within five years.';
  return null;
}

/**
 * What a submission still needs (D-31, D-35), with the server's rules and in its order: per control its title, its
 * owner, then a due date from today to five years ahead when Planned or evidence when Existing; per proposed owner its
 * reason, or its person when it has a reason and no person (UR-07); and Nothing to add when the response holds no item
 * on a permitted Risk. Text that is only spaces is absent.
 */
export function draftCompletenessIssues(draft: ResponseDraft, { permittedRiskIds, todayUtc: today }: { permittedRiskIds: readonly string[]; todayUtc: string }): ResponseIssue[] {
  const issues: ResponseIssue[] = [];
  let items = 0;
  for (const risk of draft.risks) {
    if (!permittedRiskIds.includes(risk.riskId)) continue;
    for (const control of risk.controls) {
      items += 1;
      const issue = (field: ResponseIssueField) => issues.push({ riskId: risk.riskId, key: control.key, field });
      if (!text(control.title)) issue('title');
      if (!text(control.ownerId)) issue('ownerId');
      if (control.status === 'Planned' && dueDateError(control.dueDate, today) !== null) issue('dueDate');
      if (control.status === 'Existing' && !text(control.evidence)) issue('evidence');
    }
    if (risk.proposedOwner?.ownerId) {
      items += 1;
      if (!text(risk.proposedOwner.reason)) issues.push({ riskId: risk.riskId, field: 'reason' });
    } else if (text(risk.proposedOwner?.reason)) {
      /* UR-07: a reason with no person is a proposal the save cannot carry, so its person is asked for, never dropped. */
      items += 1;
      issues.push({ riskId: risk.riskId, field: 'ownerId' });
    }
    if (text(risk.comment)) items += 1;
  }
  if (items === 0 && !draft.nothingToAdd) issues.push({ riskId: null, field: 'nothingToAdd' });
  return issues;
}

/** §7.2's field errors. */
export const CONTROL_TITLE_REQUIRED = 'Give the control a title.';
export const CONTROL_OWNER_REQUIRED = 'Choose a control owner.';
/** UR-07: a proposed risk owner's missing person reads §2.2's `Choose a risk owner.` (R1, a confirmed reuse). */
export const PROPOSED_OWNER_REQUIRED = 'Choose a risk owner.';
export const CONTROL_EVIDENCE_REQUIRED = 'Say what shows this control works.';
/* §7.1 marks the reason required but words no error: derived in §7.2's voice (executor decision, 17-17). */
export const OWNER_REASON_REQUIRED = 'Give a reason for proposing a different risk owner.';
/** §6.4's line for an empty response. */
export const EMPTY_RESPONSE_ERROR = 'Add a response to at least one risk, or choose Nothing to add.';

/** The field error an issue reads, in the error summary and under its field. */
export function issueMessage(issue: ResponseIssue, draft: ResponseDraft, today: string): string {
  switch (issue.field) {
    case 'title': return CONTROL_TITLE_REQUIRED;
    case 'ownerId': return issue.key === undefined ? PROPOSED_OWNER_REQUIRED : CONTROL_OWNER_REQUIRED;
    case 'evidence': return CONTROL_EVIDENCE_REQUIRED;
    case 'reason': return OWNER_REASON_REQUIRED;
    case 'nothingToAdd': return EMPTY_RESPONSE_ERROR;
    case 'dueDate': {
      const control = draft.risks.find((risk) => risk.riskId === issue.riskId)?.controls.find((candidate) => candidate.key === issue.key);
      return dueDateError(control?.dueDate, today) ?? 'Enter the date the control will be in place.';
    }
  }
}

/** The id of the field an issue is on, which the error summary's link moves focus to. */
export function issueFieldId(issue: ResponseIssue): string {
  if (issue.field === 'nothingToAdd' || issue.riskId === null) return RESPONSE_NOTHING_TO_ADD_ID;
  if (issue.field === 'reason' || issue.key === undefined) return `response-${issue.riskId}-owner-${issue.field}`;
  return `response-${issue.riskId}-${issue.key}-${issue.field}`;
}

/** The Nothing to add checkbox in the round panel. */
export const RESPONSE_NOTHING_TO_ADD_ID = 'response-nothing-to-add';

/** §6.4's error summary title. */
export function errorSummaryTitle(count: number): string {
  return `${formatCount(count)} ${count === 1 ? 'item needs' : 'items need'} attention before you submit`;
}

/**
 * §6.4's summary line: `{c} proposed {control|controls}, {o} proposed {owner|owners} and {m} {comment|comments} on {r}
 * {risk|risks}`, or `Nothing to add` for an empty response with it chosen.
 */
export function draftSummary(draft: ResponseDraft, permittedRiskIds: readonly string[]): string {
  let controls = 0;
  let owners = 0;
  let comments = 0;
  let risks = 0;
  for (const risk of draft.risks) {
    if (!permittedRiskIds.includes(risk.riskId) || !riskHasResponse(risk)) continue;
    risks += 1;
    controls += risk.controls.length;
    if (risk.proposedOwner?.ownerId) owners += 1;
    if (text(risk.comment)) comments += 1;
  }
  if (risks === 0) return 'Nothing to add';
  return `${countOf(controls, 'proposed control', 'proposed controls')}, ${countOf(owners, 'proposed owner', 'proposed owners')} and ${countOf(comments, 'comment', 'comments')} on ${countOf(risks, 'risk', 'risks')}`;
}

/* Plain text as the server takes it: no control character but a tab, line feed or carriage return. */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu;
const LINE_BREAKS = /[\t\n\r]+/gu;

function plain(value: string | undefined, singleLine = false): string | undefined {
  if (value === undefined) return undefined;
  let cleaned = value.replace(DISALLOWED_CONTROL, '');
  if (singleLine) cleaned = cleaned.replace(LINE_BREAKS, ' ');
  cleaned = cleaned.trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * The draft as the contract takes it (MyResponseSaveRequest's ResponseDraft): text trimmed and cleaned of control
 * characters, empty values left out, a proposed owner only with their person, and only the Risks the person may
 * respond on, so a save never fails for what the form holds (D-31). The form keeps every value as typed.
 */
export function wireDraft(draft: ResponseDraft, permittedRiskIds: readonly string[]): ResponseDraft {
  const risks: ResponseDraftRisk[] = [];
  for (const risk of draft.risks) {
    if (!permittedRiskIds.includes(risk.riskId)) continue;
    const controls = risk.controls.map((control) => {
      const values = {
        title: plain(control.title, true),
        description: plain(control.description),
        ownerId: plain(control.ownerId, true),
        dueDate: plain(control.dueDate, true),
        evidence: plain(control.evidence),
      };
      return { key: control.key, status: control.status, ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) } as ResponseDraftControl;
    });
    const ownerId = plain(risk.proposedOwner?.ownerId, true);
    const reason = plain(risk.proposedOwner?.reason);
    const comment = plain(risk.comment);
    if (controls.length === 0 && !ownerId && !comment) continue;
    risks.push({
      riskId: risk.riskId,
      controls,
      ...(ownerId ? { proposedOwner: { ownerId, ...(reason ? { reason } : {}) } } : {}),
      ...(comment ? { comment } : {}),
    });
  }
  return { schemaVersion: 1, nothingToAdd: draft.nothingToAdd, risks };
}

/** §6.1's stage notice while a round is open, for the viewer's parts (the view words the later stages' notices). */
export function stageNotice(stage: string, input: { parts: readonly string[]; ownRiskCount: number; roundNumber: number | null }): string | null {
  if (stage !== 'released-for-response') return null;
  const round = `Round ${formatCount(input.roundNumber ?? 1)} is open. Read the whole assessment, then tell the Security Analyst which controls you have or plan on`;
  return input.parts.includes('requestor')
    ? `${round} any risk. Nothing here is final.`
    : `${round} your ${countOf(input.ownRiskCount, 'risk', 'risks')}. Nothing here is final.`;
}

/** §6.4's confirmation body, naming the other participants who will read the response. */
export function submitConfirmationBody(otherNames: readonly string[]): string {
  const lead = 'You can’t change it in this round once it’s submitted.';
  /* With no other participant §6.4's sentence has no names to give, so it names the Security Analyst alone (executor decision, 17-17). */
  return otherNames.length > 0
    ? `${lead} The Security Analyst and the other participants (${englishList(otherNames)}) will see it.`
    : `${lead} The Security Analyst will see it.`;
}

/** §6.4's success toast. */
export function responseSubmittedToast(roundNumber: number): string {
  return `Response submitted for round ${formatCount(roundNumber)}.`;
}

/** §7.3's phone summary of one Risk's response. */
export function phoneSummary(risk: ResponseDraftRisk | undefined, ownerName: string | null): string {
  if (!riskHasResponse(risk) || !risk) return 'No response yet';
  const parts: string[] = [];
  if (risk.controls.length > 0) parts.push(countOf(risk.controls.length, 'proposed control', 'proposed controls'));
  if (risk.proposedOwner?.ownerId) parts.push(`Proposed risk owner: ${ownerName ?? 'Name not available'}`);
  if (text(risk.comment)) parts.push('Comment');
  return parts.join(' · ');
}

/** The leave warning while the response has unsaved changes (§7.4). */
export const RESPONSE_LEAVE_COPY = {
  title: 'Leave without saving your response?',
  description: 'Your last changes haven’t saved yet.',
  cancelLabel: 'Keep editing',
  confirmLabel: 'Leave page',
  pendingLabel: 'Leaving page…',
} as const;
