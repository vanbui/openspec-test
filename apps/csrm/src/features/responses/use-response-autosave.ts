import { useRouter } from 'next/navigation';
import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import type { SaveStatusValue } from '@/components/csrm/save-status';
import { successToast } from '@/components/ui/success-toast';
import type { OwnerSearchInput, OwnerSearchResult } from '@/features/assessments/owner-combobox';
import { useAnswerAutosave, type AutosaveOutcome } from '@/features/questionnaires/use-answer-autosave';

import { readMyResponseAction, saveMyResponseAction, submitMyResponseAction } from './response-actions';
import {
  ASSIGNED_ANALYST_NOT_ELIGIBLE,
  draftCompletenessIssues,
  draftWithinBounds,
  responseSubmittedToast,
  RESPONSE_TOO_LONG,
  sameDraft,
  RESPONSE_LEAVE_COPY,
  todayUtc,
  wireDraft,
  type MyResponse,
  type ResponseDraft,
  type ResponseDraftRisk,
  type ResponseIssue,
} from './response-domain';

/*
 * The participant's response autosave (17-UI-SPEC §6.3, §6.4, §7.4; D-31, D-34, D-35; T-17-51). One draft per person and
 * round, debounced as Phase 10's answer autosave (useAnswerAutosave: a pause in typing saves, a field losing focus saves
 * at once, one save in flight). Each save sends the whole draft with the savedAt the page last read
 * (`expectedSavedAt`), the server's compare-and-set token; RESPONSE_CHANGED (another tab saved since) stops autosave with
 * U3's sentence and keeps every value on screen. A failure that is not a refusal keeps every value with X-1's failed
 * state and `Try again`; the navigation guard asks before leaving while a change is unsaved. Submitting checks
 * completeness first with the server's rules (the error summary, no dialog), then confirms. Strapi decides every save
 * and submission (17-11); nothing here is authorisation.
 *
 * The round panel's participant form and each Risk's response area (response-form.tsx, loaded on demand) read one shared
 * state through ResponseDraftScope's store (useResponseDraft), provided by the page's client island. This module has no directive and imports no
 * validation library: the Server Actions are references.
 */

export type ResponseAutosaveOptions = {
  assessmentId: string;
  /** The response as the page read it. */
  initial: MyResponse;
  /** The round open now, or null when none is: the response then reads only. */
  openRoundNumber: number | null;
  /** The Risks the viewer owns, for `Your risk` and the stage notice. */
  ownRiskIds: readonly string[];
  /** The other participants, by name, whom the confirmation names (§6.4). */
  otherParticipantNames: readonly string[];
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

export type ResponseDraftState = {
  readonly assessmentId: string;
  readonly mine: MyResponse;
  readonly draft: ResponseDraft;
  readonly roundNumber: number | null;
  /** The round is open and the response not yet submitted: the fields edit. */
  readonly editable: boolean;
  /** A save or submission found the round closed (§7.4): the fields read only with U3's line. */
  readonly roundClosed: boolean;
  /** A save answered 404: the assessment is no longer available to the viewer (U3). */
  readonly gone: boolean;
  readonly permittedRiskIds: readonly string[];
  readonly ownRiskIds: readonly string[];
  readonly otherParticipantNames: readonly string[];
  /** X-1's status as the panel and the phone sheet show it, U3's sentences included. */
  readonly status: SaveStatusValue;
  readonly retryable: boolean;
  /** The status is a refusal of what the person entered, fixed by changing it, so it offers no Refresh page (WD-02). */
  readonly held: boolean;
  readonly retry: () => void;
  readonly refresh: () => void;
  readonly flush: () => void;
  readonly updateRisk: (riskId: string, update: (risk: ResponseDraftRisk) => ResponseDraftRisk) => void;
  readonly setNothingToAdd: (value: boolean) => void;
  /** What the response still needs, once a submission was asked for; null before. */
  readonly issues: readonly ResponseIssue[] | null;
  readonly today: string;
  /** Counts each submission asked for whose error summary takes focus. */
  readonly summaryFocus: number;
  readonly requestSubmit: () => void;
  readonly confirming: boolean;
  readonly closeConfirmation: () => void;
  readonly submit: () => Promise<void>;
  readonly submitting: boolean;
  readonly submitRefusal: string | null;
  /** Counts each submission that succeeded, whose panel heading takes focus. */
  readonly submittedFocus: number;
  /**
   * UR-03 (§6.4; contract 2.4.3): a field the error summary asked for while it is not on the page (below 768px it sits in
   * the Risk's closed sheet), so that Risk's sheet opens and focuses it. Each request is new (`nonce`).
   */
  readonly fieldRequest: { readonly riskId: string; readonly fieldId: string; readonly nonce: number } | null;
  readonly requestField: (riskId: string, fieldId: string) => void;
  readonly nameOf: (documentId: string) => string;
  /** §11: the request's assigned Security Analyst is not eligible in the proposed-risk-owner picker (amendment item 2). */
  readonly riskOwnerNotEligible: (person: { readonly documentId: string }) => string | null;
  readonly rememberName: (person: { readonly documentId: string; readonly displayName: string }) => void;
  readonly searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

/*
 * UR-21: the scope is always rendered, with or without a response, so a participation that starts or ends (a page read
 * after a release, a nomination) never remounts the page under it. The response's state lives in a small store the
 * scope owns: a publisher beside the page runs the autosave and writes the state before the page renders in the same
 * pass, then tells every reader after each of its own renders; with no response the store holds null.
 */
type ResponseDraftStore = { value: ResponseDraftState | null; readonly listeners: Set<() => void> };

const ResponseDraftStoreContext = createContext<ResponseDraftStore | null>(null);
const noStore = () => () => undefined;

/** The response the page's island provides, or null where the viewer has none to give. */
export function useResponseDraft(): ResponseDraftState | null {
  const store = useContext(ResponseDraftStoreContext);
  const subscribe = useCallback((listener: () => void) => {
    store?.listeners.add(listener);
    return () => { store?.listeners.delete(listener); };
  }, [store]);
  const read = () => store?.value ?? null;
  return useSyncExternalStore(store ? subscribe : noStore, read, read);
}

function ResponseDraftPublisher({ options, store }: { options: ResponseAutosaveOptions; store: ResponseDraftStore }) {
  const state = useResponseAutosave(options);
  store.value = state;
  useLayoutEffect(() => {
    for (const listener of store.listeners) listener();
  });
  useEffect(() => () => {
    store.value = null;
    for (const listener of store.listeners) listener();
  }, [store]);
  return null;
}

/** Provides one response's shared state, or none (`initial` null), to the round panel and every Risk's response area. */
export function ResponseDraftScope({ children, initial, ...options }: Omit<ResponseAutosaveOptions, 'initial'> & { initial: MyResponse | null; children: ReactNode }) {
  const [store] = useState<ResponseDraftStore>(() => ({ value: null, listeners: new Set() }));
  if (!initial) store.value = null;
  return createElement(
    ResponseDraftStoreContext,
    { value: store },
    initial ? createElement(ResponseDraftPublisher, { options: { ...options, initial }, store }) : null,
    children,
  );
}

/*
 * The last saved response per assessment and round, for this tab only. A save revalidates nothing, so Back and Forward
 * may restore a page read before it; the autosave then starts from the later of the two, so its next save carries the
 * latest savedAt and is never refused as a change from another tab (Phase 10's pattern, use-answer-autosave.ts).
 */
const savedResponses = new Map<string, MyResponse>();

/** Forgets the tab's record of saved responses (a test's fresh page). */
export function forgetSavedResponses(): void {
  savedResponses.clear();
}
const savedKey = (assessmentId: string, response: MyResponse) => `${assessmentId}:${response.round?.number ?? 0}`;
const instant = (value: string | null) => (value === null ? Number.NEGATIVE_INFINITY : Date.parse(value));

function latestOf(assessmentId: string, response: MyResponse): MyResponse {
  const saved = savedResponses.get(savedKey(assessmentId, response));
  return saved && instant(saved.savedAt) > instant(response.savedAt) ? saved : response;
}

/** U3's retryable save sentence, shown in X-1's failed state with `Try again`. */
export const RESPONSE_SAVE_FAILED = 'We couldn’t save your response. Your changes are kept here. Try again.';

export function useResponseAutosave({ assessmentId, initial, openRoundNumber, otherParticipantNames, ownRiskIds, searchOwners }: ResponseAutosaveOptions): ResponseDraftState {
  const router = useRouter();
  const [mine, setMine] = useState<MyResponse>(() => latestOf(assessmentId, initial));
  const [draft, setDraft] = useState<ResponseDraft>(() => latestOf(assessmentId, initial).draft);
  const draftRef = useRef(draft);
  /* The people the draft names, as the server last resolved them (MyResponse.people; amendment item 1, 2026-11-07). */
  const [people, setPeople] = useState<MyResponse['people']>(() => latestOf(assessmentId, initial).people);
  const savedAtRef = useRef(mine.savedAt);
  /** The last draft sent whose answer was lost, until a save is answered (WD-05). */
  const lostRef = useRef<ResponseDraft | null>(null);
  const permittedRiskIds = mine.permittedRiskIds;
  const roundNumber = mine.round?.number ?? null;
  const [roundClosed, setRoundClosed] = useState(false);
  const [gone, setGone] = useState(false);
  const [held, setHeld] = useState(false);
  const editable = !roundClosed && openRoundNumber !== null && roundNumber === openRoundNumber && mine.round?.closedAt === null && mine.status !== 'submitted';

  const save = useCallback(async (current: ResponseDraft): Promise<AutosaveOutcome> => {
    if (roundNumber === null) return { ok: false, failure: 'retryable' };
    const wire = wireDraft(current, permittedRiskIds);
    /* R1 item 1 (WD-04): a draft over its bounds is not sent; it does not latch, so the next change within them saves. */
    if (!draftWithinBounds(wire)) {
      setHeld(true);
      return { ok: false, failure: 'held', message: RESPONSE_TOO_LONG };
    }
    setHeld(false);
    const send = async (expectedSavedAt: string | null) => {
      try {
        const answer = await saveMyResponseAction({ assessmentId, roundNumber, expectedSavedAt, draft: wire });
        if (!answer.ok && answer.kind === 'retryable') lostRef.current = wire;
        return answer;
      } catch (error) {
        /* The answer was lost (a timeout or a dropped connection): the server may have committed this draft. */
        lostRef.current = wire;
        throw error;
      }
    };
    let result = await send(savedAtRef.current);
    /*
     * WD-05: a save whose answer was lost may have been committed, so the next save's savedAt is stale and is refused as
     * RESPONSE_CHANGED. Read the response once: when it holds the draft this tab sent, adopt its savedAt and send the
     * current draft; otherwise another tab saved, and U3's sentence stands.
     */
    const lost = lostRef.current;
    if (!result.ok && result.reason === 'RESPONSE_CHANGED' && lost) {
      lostRef.current = null;
      let read: Awaited<ReturnType<typeof readMyResponseAction>> | null = null;
      try {
        read = await readMyResponseAction({ assessmentId });
      } catch {
        read = null;
      }
      if (read?.ok && read.data.savedAt !== null && read.data.round?.number === roundNumber && sameDraft(read.data.draft, lost)) {
        savedAtRef.current = read.data.savedAt;
        result = await send(read.data.savedAt);
      }
    }
    if (result.ok) {
      lostRef.current = null;
      savedAtRef.current = result.data.savedAt;
      setPeople(result.data.people);
      savedResponses.set(savedKey(assessmentId, result.data), { ...result.data, draft: current });
      return { ok: true, savedAt: result.data.savedAt ?? new Date().toISOString() };
    }
    if (result.kind === 'retryable') return { ok: false, failure: 'retryable' };
    /* WD-02: a field refusal (an owner who may not be named) is the person's to fix, so the next change saves. */
    if (result.kind === 'field') {
      setHeld(true);
      return { ok: false, failure: 'held', message: result.message, ...(result.reason ? { reason: result.reason } : {}) };
    }
    /* §7.4: the round closed under the person, so the fields read only; every value stays, kept by the server. */
    if (result.reason === 'RESPONSE_ROUND_NOT_OPEN') setRoundClosed(true);
    if (result.status === 404) setGone(true);
    return { ok: false, failure: 'blocked', message: result.message, ...(result.reason ? { reason: result.reason } : {}) };
  }, [assessmentId, permittedRiskIds, roundNumber]);
  const autosave = useAnswerAutosave<ResponseDraft>({ save: (current) => save(current), getAnswers: () => draftRef.current });

  /* §7.4: the guard asks before leaving while a change waits, is saving, or failed. */
  useLeaveGuard(editable && autosave.blocking, autosave.status.kind === 'failed' ? 'failed' : 'waiting', RESPONSE_LEAVE_COPY);

  /*
   * WD-03: the UTC date the server checks a due date against, read again at each check (each change, a submission asked
   * for, and the server's issues), so a page open across UTC midnight checks against the date the server will use.
   */
  const [today, setToday] = useState(() => todayUtc());
  const [serverIssues, setServerIssues] = useState<readonly ResponseIssue[] | null>(null);

  const change = useCallback((next: ResponseDraft) => {
    draftRef.current = next;
    setDraft(next);
    setToday(todayUtc());
    /* WD-06: what the server found was found in the draft it was sent; any change asks the browser's check again. */
    setServerIssues(null);
    autosave.schedule();
  }, [autosave]);

  const updateRisk = useCallback((riskId: string, update: (risk: ResponseDraftRisk) => ResponseDraftRisk) => {
    if (!editable) return;
    const current = draftRef.current;
    const existing = current.risks.find((risk) => risk.riskId === riskId) ?? { riskId, controls: [] };
    const updated = update(existing);
    const risks = current.risks.some((risk) => risk.riskId === riskId)
      ? current.risks.map((risk) => (risk.riskId === riskId ? updated : risk))
      : [...current.risks, updated];
    /* D-35: Nothing to add is offered only while the response holds no item; adding one withdraws it. */
    change({ ...current, nothingToAdd: false, risks });
  }, [change, editable]);

  const setNothingToAdd = useCallback((value: boolean) => {
    if (!editable) return;
    change({ ...draftRef.current, nothingToAdd: value });
  }, [change, editable]);

  /*
   * Names of the people the draft names: the people the response serves (each still eligible, wherever they were chosen),
   * then everyone chosen in this tab. A person the response leaves out reads Phase 10's `Name not available`.
   */
  const served = useMemo<Readonly<Record<string, string>>>(() => Object.fromEntries(people.map((person) => [person.documentId, person.displayName])), [people]);
  const [chosen, setChosen] = useState<Readonly<Record<string, string>>>({});
  const rememberName = useCallback((person: { readonly documentId: string; readonly displayName: string }) => {
    setChosen((current) => (current[person.documentId] === person.displayName ? current : { ...current, [person.documentId]: person.displayName }));
  }, []);
  const nameOf = useCallback((documentId: string) => served[documentId] ?? chosen[documentId] ?? 'Name not available', [chosen, served]);
  /* G-11 binds risk owners only, so control owners are unchanged; the server's refusal still decides. */
  const assignedAnalystId = mine.assignedAnalystId;
  const riskOwnerNotEligible = useCallback(
    (person: { readonly documentId: string }) => (assignedAnalystId !== null && person.documentId === assignedAnalystId ? ASSIGNED_ANALYST_NOT_ELIGIBLE : null),
    [assignedAnalystId],
  );

  const [issuesShown, setIssuesShown] = useState(false);
  const [summaryFocus, setSummaryFocus] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitRefusal, setSubmitRefusal] = useState<string | null>(null);
  const [submittedFocus, setSubmittedFocus] = useState(0);
  const [fieldRequest, setFieldRequest] = useState<ResponseDraftState['fieldRequest']>(null);
  const requestField = useCallback((riskId: string, fieldId: string) => {
    setFieldRequest((current) => ({ riskId, fieldId, nonce: (current?.nonce ?? 0) + 1 }));
  }, []);
  const issues = useMemo(() => {
    if (!issuesShown) return null;
    const local = draftCompletenessIssues(draft, { permittedRiskIds, todayUtc: today });
    return local.length > 0 ? local : serverIssues;
  }, [draft, issuesShown, permittedRiskIds, serverIssues, today]);

  /* §6.4: completeness first, in the browser; an incomplete response shows the focused error summary and no dialog. */
  const requestSubmit = useCallback(() => {
    if (!editable || submitting) return;
    const now = todayUtc();
    setToday(now);
    const missing = draftCompletenessIssues(draftRef.current, { permittedRiskIds, todayUtc: now });
    setServerIssues(null);
    if (missing.length > 0) {
      setIssuesShown(true);
      setSummaryFocus((count) => count + 1);
      return;
    }
    setIssuesShown(false);
    setSubmitRefusal(null);
    setConfirming(true);
  }, [editable, permittedRiskIds, submitting]);

  const submit = useCallback(async () => {
    if (!editable || submitting || roundNumber === null) return;
    setSubmitting(true);
    setSubmitRefusal(null);
    /* The latest change is saved first, so the submission names the draft on screen. */
    if (autosave.blocking) {
      const saved = await autosave.saveNow();
      if (!saved.ok) {
        setSubmitting(false);
        setSubmitRefusal(saved.failure === 'retryable' ? RESPONSE_SAVE_FAILED : saved.message);
        return;
      }
    }
    const result = await submitMyResponseAction({ assessmentId, roundNumber, expectedSavedAt: savedAtRef.current });
    setSubmitting(false);
    if (!result.ok) {
      if (result.issues && result.issues.length > 0) {
        /* The server found what the browser did not (a due date past midnight UTC): the summary, not the dialog. */
        setConfirming(false);
        setToday(todayUtc());
        setServerIssues(result.issues);
        setIssuesShown(true);
        setSummaryFocus((count) => count + 1);
        return;
      }
      if (result.reason === 'RESPONSE_ROUND_NOT_OPEN') {
        setConfirming(false);
        setRoundClosed(true);
        return;
      }
      setSubmitRefusal(result.message);
      return;
    }
    setConfirming(false);
    setMine(result.data);
    setPeople(result.data.people);
    successToast(responseSubmittedToast(roundNumber));
    setSubmittedFocus((count) => count + 1);
    router.refresh();
  }, [assessmentId, autosave, editable, roundNumber, router, submitting]);

  /* The page was read again (a refresh after a refusal): start from what it served. */
  useEffect(() => {
    if (initial.savedAt !== null && instant(initial.savedAt) > instant(savedAtRef.current)) {
      savedAtRef.current = initial.savedAt;
      draftRef.current = initial.draft;
      setMine(initial);
      setDraft(initial.draft);
      setPeople(initial.people);
      autosave.reset();
    } else if (initial.status === 'submitted' && mine.status !== 'submitted') {
      setMine(initial);
    }
    // Only a new read of the page restarts the autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const failed = autosave.status.kind === 'failed' && autosave.status.failure === 'retryable';
  const status: SaveStatusValue = failed ? { kind: 'failed', failure: 'blocked', message: RESPONSE_SAVE_FAILED } : autosave.status;

  return {
    assessmentId,
    mine,
    draft,
    roundNumber,
    editable,
    roundClosed,
    gone,
    permittedRiskIds,
    ownRiskIds,
    otherParticipantNames,
    status,
    retryable: failed,
    held: held && autosave.status.kind === 'failed',
    retry: autosave.retry,
    refresh: () => router.refresh(),
    flush: autosave.flush,
    updateRisk,
    setNothingToAdd,
    issues,
    today,
    summaryFocus,
    requestSubmit,
    confirming,
    closeConfirmation: () => { if (!submitting) setConfirming(false); },
    submit,
    submitting,
    submitRefusal,
    submittedFocus,
    fieldRequest,
    requestField,
    nameOf,
    riskOwnerNotEligible,
    rememberName,
    searchOwners,
  };
}
