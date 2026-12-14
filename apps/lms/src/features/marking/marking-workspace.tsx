'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  saveMarking,
  readMarking,
  readMarkingControls,
  publishMarking,
  resetMarking,
  reauthorizeMarking,
  requestMarkingFeedback,
  readMarkingFeedbackStatus,
} from './marking-actions';
import { FeedbackControls } from './feedback-controls';
import { createFeedbackPoller, type FeedbackPoller } from './feedback-polling';
import {
  acknowledgeRequest,
  clearFeedback,
  confirmCompletion,
  feedbackPolling,
  initialFeedbackState,
  observeStatus,
  type FeedbackState,
} from './feedback-state';
import {
  markingSaveInputSchema,
  type MarkingSaveInput,
  type TutorMarking,
} from './marking-schema';
import {
  advisoryOnlyRevision,
  adoptSuggestion,
  undoAdoption,
  type Adoption,
  type AdoptionTarget,
  publishReady,
  transitionAcknowledged,
  maskMarking,
  type MarkingTransition,
  acknowledgeMarking,
  editMarking,
  initialMarkingState,
  markingAcknowledged,
  markingEditable,
  reviewedDraft,
  rubricLines,
  rubricScore,
  sameMarkingContext,
  saveSnapshot,
  selectTier,
  type ReviewedDraft,
} from './marking-state';
import {
  MarkingWorkspaceLayout,
  MarkingTabList,
  useMarkingLayout,
} from './marking-workspace-layout';
import {
  workspaceStatus,
  publishBlockingReason,
  type MarkingPresentationInput,
} from './marking-presentation';
import { FailureNotice } from '@/features/shell/states';
import { MarkingHeader, MarkingMetadata } from './marking-header';
import { SubmittedWritingPanel } from './submitted-writing-panel';
import { ReviewedMarkingForm } from './reviewed-marking-form';
import { MarkingActionBar } from './marking-action-bar';
import {
  MarkingRecoveryPanel,
  MarkingComparison,
} from './marking-recovery-panel';
import { MarkingDialogs } from './marking-dialogs';

/** TUT-11 (UI17-11..13): the queue this item came from, its class, the Student's earlier marks and the next item. */
export type MarkingContext = {
  className?: string;
  queueHref: string;
  history?: ReactNode;
  next?: () => Promise<string | null>;
  /** TUT-12: the amend panel for a published mark. */
  amend?: ReactNode;
};
function MarkingWorkspaceContent({
  initial,
  scope,
  canSave,
  prompt,
  context,
}: {
  initial: TutorMarking;
  scope: string;
  canSave: boolean;
  prompt: ReactNode;
  context?: MarkingContext;
}) {
  const publishThenNext = useRef(false);
  const { select } = useMarkingLayout();
  const [state, setState] = useState(() => initialMarkingState(initial));
  const [activeScope, setActiveScope] = useState(scope);
  // Long-lived poller callbacks read the current scope, not the first render's.
  const scopeRef = useRef(scope);
  scopeRef.current = activeScope;
  const latestScope = useRef(scope);
  const [controls, setControls] = useState({
    publish: false,
    reset: false,
    suggest: false,
  });
  // False until the first capability read settles (any outcome), so the bar says
  // "checking" rather than "not available" on first render. Controls stay closed meanwhile.
  const [controlsSettled, setControlsSettled] = useState(false);
  const [feedback, setFeedbackState] =
    useState<FeedbackState>(initialFeedbackState);
  const feedbackRef = useRef(feedback);
  const setFeedback = (next: FeedbackState) => {
    feedbackRef.current = next;
    setFeedbackState(next);
  };
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const feedbackFlight = useRef(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const [replacing, setReplacing] = useState(false);
  const [adoption, setAdoption] = useState<Adoption>();
  const poller = useRef<FeedbackPoller | undefined>(undefined);
  const [review, setReview] = useState<MarkingTransition>();
  const [operation, setOperation] = useState<MarkingTransition>();
  const [notice, setNotice] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [useInitialPrompt, setUseInitialPrompt] = useState(true);
  const [copyNotice, setCopyNotice] = useState('');
  const epoch = useRef(0);
  const pendingTransition = useRef<
    { action: MarkingTransition; base: TutorMarking } | undefined
  >(undefined);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const current = useRef(state);
  current.current = state;
  const sentSnapshot = useRef<
    { sequence: number; input: MarkingSaveInput } | undefined
  >(undefined);
  const departureOpener = useRef<HTMLAnchorElement | null>(null);
  const leaveAuthorized = useRef(false);
  const flight = useRef(false),
    mounted = useRef(true);
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState<
    'refused' | 'expired' | 'conflict' | 'uncertain' | undefined
  >();
  const [latest, setLatest] = useState<TutorMarking>();
  const [destination, setDestination] = useState<string>();
  const error = useRef<HTMLDivElement>(null);
  const dirty = state.sequence !== state.acceptedSequence;
  const score = rubricScore(
    state.base.writingHomework.criteria,
    state.draft.tutorRubric,
  );
  const overLimit =
    state.draft.tutorFeedback.length > 100000 ||
    state.draft.tutorCorrection.length > 100000;
  const editable =
    canSave && markingEditable(state.base) && !blocked && !operation && !review;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function accessLost(reason: 'expired' | 'refused') {
    poller.current?.halt();
    setFeedback(clearFeedback(feedbackRef.current));
    setAdoption(undefined);
    setReplacing(false);
    epoch.current += 1;
    setRecovering(true);
    setUseInitialPrompt(false);
    setDestination(undefined);
    setBlocked(reason);
    setLatest(undefined);
    setReview(undefined);
    setControls({ publish: false, reset: false, suggest: false });
    sentSnapshot.current = undefined;
    pendingTransition.current = undefined;
    setState((value) => maskMarking(value));
    setFailed(true);
  }
  useEffect(() => {
    let active = true;
    void readMarkingControls({ submissionId: initial.documentId, scope })
      .then((result) => {
        if (!active || epoch.current !== 0) return;
        if (result?.status === 'available') setControls(result.data);
        else if (result?.status === 'expired' || result?.status === 'refused')
          accessLost(result.status);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setControlsSettled(true);
      });
    return () => {
      active = false;
    };
  }, [initial.documentId, scope]);
  useEffect(() => {
    const instance = createFeedbackPoller({
      check: () => checkFeedback(),
      visible: () => document.visibilityState === 'visible',
    });
    poller.current = instance;
    const visibility = () => instance.visibilityChanged();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      instance.stop();
      document.removeEventListener('visibilitychange', visibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.documentId]);
  useEffect(() => {
    // Only with the confirmed suggestion capability; a status read never enqueues, it shows what already exists.
    if (!controls.suggest) return;
    void checkFeedback().then((active) => {
      if (active) poller.current?.start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls.suggest]);
  useEffect(() => {
    const refuse = () => accessLost('refused');
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key.includes('auth')) refuse();
    };
    const channel =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel('next-auth')
        : undefined;
    if (channel) channel.onmessage = refuse;
    window.addEventListener('pagehide', refuse);
    window.addEventListener('storage', storage);
    return () => {
      channel?.close();
      window.removeEventListener('pagehide', refuse);
      window.removeEventListener('storage', storage);
    };
  }, []);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (!leaveAuthorized.current && (dirty || flight.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const navigate = (event: MouseEvent) => {
      const link =
        event.target instanceof Element ? event.target.closest('a') : null;
      if (
        leaveAuthorized.current ||
        (!dirty && !flight.current) ||
        !link ||
        link.target === '_blank' ||
        link.hasAttribute('download') ||
        link.getAttribute('href')?.startsWith('#') ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      departureOpener.current = link;
      setDestination(link.href);
    };
    const navigation = (window as Window & { navigation?: EventTarget })
      .navigation;
    const browserNavigate = (event: Event) => {
      const intent = event as Event & {
        canIntercept?: boolean;
        hashChange?: boolean;
        destination?: { url: string };
      };
      if (!intent.destination) return;
      // The router's own same-page history updates (refresh, revalidation) are not a departure.
      const target = new URL(intent.destination.url, window.location.href);
      if (
        target.origin === window.location.origin &&
        target.pathname === window.location.pathname &&
        target.search === window.location.search
      )
        return;
      if (
        !leaveAuthorized.current &&
        (dirty || flight.current) &&
        event.cancelable &&
        intent.canIntercept &&
        !intent.hashChange
      ) {
        event.preventDefault();
        setDestination(intent.destination.url);
      }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', navigate, true);
    navigation?.addEventListener('navigate', browserNavigate);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', navigate, true);
      navigation?.removeEventListener('navigate', browserNavigate);
    };
  }, [dirty]);
  function edit(draft: ReviewedDraft) {
    setNotice('');
    setState((value) => editMarking(value, draft));
    setFailed(false);
  }
  function focusError() {
    window.setTimeout(() => error.current?.focus(), 0);
  }
  async function save(leave?: string) {
    if (flight.current || !editable) return;
    const sent = current.current;
    const input = saveSnapshot(sent.base, activeScope, sent.draft);
    if (!input || !markingSaveInputSchema.safeParse(input).success) {
      setFailed(true);
      focusError();
      return;
    }
    sentSnapshot.current = { sequence: sent.sequence, input };
    const started = epoch.current;
    flight.current = true;
    setBusy(true);
    setFailed(false);
    setNotice('');
    try {
      const result = await saveMarking(input);
      if (!mounted.current || epoch.current !== started) return;
      if (
        result.status === 'available' &&
        markingAcknowledged(input, result.data) &&
        result.data.student.documentId === sent.base.student.documentId &&
        result.data.submissionText === sent.base.submissionText &&
        result.data.writingHomework.documentId ===
          sent.base.writingHomework.documentId
      ) {
        setState((value) =>
          acknowledgeMarking(value, sent.sequence, input, result.data),
        );
        if (leave && current.current.sequence === sent.sequence) {
          leaveAuthorized.current = true;
          window.location.assign(leave);
        } else if (leave) setDestination(undefined);
      } else {
        setFailed(true);
        if (
          result.status === 'refused' ||
          result.status === 'expired' ||
          result.status === 'not-found'
        )
          accessLost(result.status === 'expired' ? 'expired' : 'refused');
        else
          setBlocked(result.status === 'conflict' ? 'conflict' : 'uncertain');
        focusError();
      }
    } catch {
      if (mounted.current && epoch.current === started) {
        setFailed(true);
        setBlocked('uncertain');
        focusError();
      }
    } finally {
      flight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function compare() {
    if (flight.current) return;
    const started = epoch.current;
    flight.current = true;
    setBusy(true);
    try {
      if (blocked === 'refused' || blocked === 'expired') {
        const result = await reauthorizeMarking({
          submissionId: initial.documentId,
          scope: activeScope,
        });
        if (!mounted.current || epoch.current !== started) return;
        if (result.status === 'available') {
          latestScope.current = result.data.scope;
          setControls(result.data.controls);
          setControlsSettled(true);
          setLatest(result.data.row);
          setBlocked('conflict');
        } else if (
          result.status === 'expired' ||
          result.status === 'refused' ||
          result.status === 'not-found'
        )
          accessLost(result.status === 'expired' ? 'expired' : 'refused');
        else {
          setFailed(true);
          focusError();
        }
        return;
      }
      const result = await readMarking({
        submissionId: initial.documentId,
        scope: activeScope,
      });
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'available') {
        const transition = pendingTransition.current;
        if (
          transition &&
          transitionAcknowledged(
            transition.action,
            transition.base,
            result.data,
          )
        ) {
          acceptTransition(transition.action, result.data);
          return;
        }
        const sent = sentSnapshot.current;
        if (
          blocked === 'uncertain' &&
          sent &&
          markingAcknowledged(sent.input, result.data)
        ) {
          setState((value) =>
            acknowledgeMarking(value, sent.sequence, sent.input, result.data),
          );
          setBlocked(undefined);
          setLatest(undefined);
          setFailed(false);
        } else {
          setLatest(result.data);
          if (pendingTransition.current)
            setNotice(
              pendingTransition.current.action === 'publish'
                ? 'Publish not confirmed. Check publication status before trying again.'
                : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.',
            );
        }
      } else if (
        result.status === 'refused' ||
        result.status === 'not-found' ||
        result.status === 'expired'
      ) {
        setLatest(undefined);
        accessLost(result.status === 'expired' ? 'expired' : 'refused');
      } else {
        setFailed(true);
        focusError();
      }
    } catch {
      if (mounted.current && epoch.current === started) {
        setFailed(true);
        focusError();
      }
    } finally {
      flight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function reconcile(discard: boolean) {
    if (
      !latest ||
      (!discard && !sameMarkingContext(state.base, latest)) ||
      flight.current
    )
      return;
    if (
      discard &&
      !window.confirm(
        'Discard your unsaved feedback, correction and rubric selections?',
      )
    )
      return;
    setRecovering(false);
    setUseInitialPrompt(false);
    setActiveScope(latestScope.current);
    pendingTransition.current = undefined;
    sentSnapshot.current = undefined;
    setNotice('');
    setState((value) => ({
      ...initialMarkingState(latest),
      draft: discard ? reviewedDraft(latest) : value.draft,
      sequence: value.sequence + 1,
      acceptedSequence: discard ? value.sequence + 1 : value.acceptedSequence,
    }));
    setBlocked(undefined);
    setLatest(undefined);
    setFailed(false);
  }
  function acceptTransition(action: MarkingTransition, row: TutorMarking) {
    poller.current?.halt();
    setAdoption(undefined);
    setReplacing(false);
    if (action === 'reset') setFeedback(clearFeedback(feedbackRef.current));
    setState(
      initialMarkingState({
        ...row,
        writingHomework: {
          ...current.current.base.writingHomework,
          ...row.writingHomework,
        },
      }),
    );
    pendingTransition.current = undefined;
    sentSnapshot.current = undefined;
    setBlocked(undefined);
    setLatest(undefined);
    setFailed(false);
    setReview(undefined);
    setNotice(
      action === 'publish'
        ? 'Published'
        : 'Marking reset. The essay remains submitted.',
    );
    window.setTimeout(() => statusHeading.current?.focus(), 0);
    // Publish and next: only after an acknowledged publish, read the queue fresh and open its first other item.
    if (action === 'publish' && publishThenNext.current && context?.next) {
      publishThenNext.current = false;
      void context.next().then(href => {
        if (!mounted.current) return;
        leaveAuthorized.current = true;
        window.location.assign(href ?? context.queueHref);
      }).catch(() => { if (mounted.current) setNotice('Published. The next item could not be opened. Return to the queue to continue.'); });
    }
  }
  async function mutate() {
    const action = review,
      base = current.current.base;
    if (
      !action ||
      flight.current ||
      blocked ||
      !controls[action] ||
      (action === 'publish' && !publishReady(current.current))
    )
      return;
    pendingTransition.current = { action, base };
    poller.current?.pause();
    const started = epoch.current;
    flight.current = true;
    setBusy(true);
    setOperation(action);
    setFailed(false);
    setNotice('');
    try {
      let result;
      try {
        result = await (action === 'publish' ? publishMarking : resetMarking)({
          submissionId: base.documentId,
          scope: activeScope,
          expectedUpdatedAt: base.updatedAt,
        });
      } catch {
        result = { status: 'unavailable' as const, reason: 'network' as const };
      }
      if (!mounted.current || epoch.current !== started) return;
      if (
        result.status === 'refused' ||
        result.status === 'expired' ||
        result.status === 'not-found'
      ) {
        accessLost(result.status === 'expired' ? 'expired' : 'refused');
        return;
      }
      if (result.status !== 'available' && result.status !== 'conflict') {
        result = await readMarking({
          submissionId: base.documentId,
          scope: activeScope,
        });
        if (!mounted.current || epoch.current !== started) return;
      }
      if (
        result.status === 'available' &&
        transitionAcknowledged(action, base, result.data)
      )
        acceptTransition(action, result.data);
      else if (
        result.status === 'expired' ||
        result.status === 'refused' ||
        result.status === 'not-found'
      )
        accessLost(result.status === 'expired' ? 'expired' : 'refused');
      else {
        setReview(undefined);
        setBlocked(result.status === 'conflict' ? 'conflict' : 'uncertain');
        setFailed(true);
        if (result.status === 'available') setLatest(result.data);
        setNotice(
          action === 'publish'
            ? 'Publish not confirmed. Check publication status before trying again.'
            : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.',
        );
        focusError();
      }
    } catch {
      if (mounted.current && epoch.current === started) {
        setReview(undefined);
        setBlocked('uncertain');
        setFailed(true);
        setNotice(
          action === 'publish'
            ? 'Publish not confirmed. Check publication status before trying again.'
            : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.',
        );
        focusError();
      }
    } finally {
      flight.current = false;
      if (mounted.current) {
        setBusy(false);
        setOperation(undefined);
        if (!pausedRef.current) poller.current?.resume();
      }
    }
  }
  /** One safe status read (and, once completed, one confirmed detail reread). Resolves whether checks should continue. */
  async function checkFeedback(): Promise<boolean> {
    if (feedbackFlight.current) return feedbackPolling(feedbackRef.current);
    const started = epoch.current,
      intent = feedbackRef.current.epoch;
    const stale = () =>
      !mounted.current ||
      epoch.current !== started ||
      feedbackRef.current.epoch !== intent;
    feedbackFlight.current = true;
    setFeedbackBusy(true);
    try {
      const status = await readMarkingFeedbackStatus({
        submissionId: initial.documentId,
        scope: scopeRef.current,
      });
      if (stale()) return false;
      if (status.status === 'expired') {
        accessLost('expired');
        return false;
      }
      // A refused status read closes suggestions only; detail, save and transitions keep their own refusal handling.
      if (status.status === 'refused' || status.status === 'not-found') {
        setFeedback({
          ...clearFeedback(feedbackRef.current),
          phase: 'unavailable',
        });
        return false;
      }
      if (status.status !== 'available') {
        setFeedback({ ...feedbackRef.current, phase: 'status-error' });
        return false;
      }
      let next = observeStatus(feedbackRef.current, status.data);
      if (next.phase === 'completed' && !next.suggestions) {
        setFeedback(next);
        const detail = await readMarking({
          submissionId: initial.documentId,
          scope: scopeRef.current,
        });
        if (stale()) return false;
        if (detail.status !== 'available') {
          if (detail.status === 'refused' || detail.status === 'expired')
            accessLost(detail.status);
          else setFeedback({ ...next, phase: 'status-error' });
          return false;
        }
        // The job must still be the completed current one after the detail read.
        const after = await readMarkingFeedbackStatus({
          submissionId: initial.documentId,
          scope: scopeRef.current,
        });
        if (stale()) return false;
        if (after.status !== 'available') {
          setFeedback({ ...next, phase: 'status-error' });
          return false;
        }
        next = confirmCompletion(
          next,
          detail.data,
          current.current.base.writingHomework.criteria,
          after.data,
        );
        if (next.suggestions) {
          setReplacing(false);
          // Completion changed only advisory fields: take the new revision as base and keep the local draft untouched.
          const base = current.current.base,
            row = detail.data;
          if (advisoryOnlyRevision(base, row)) {
            setState((value) => ({
              ...value,
              base: {
                ...row,
                writingHomework: {
                  ...value.base.writingHomework,
                  ...row.writingHomework,
                },
              },
            }));
          }
        }
      }
      setFeedback(next);
      return feedbackPolling(next);
    } catch {
      if (!stale())
        setFeedback({ ...feedbackRef.current, phase: 'status-error' });
      return false;
    } finally {
      feedbackFlight.current = false;
      if (mounted.current) setFeedbackBusy(false);
    }
  }
  const [consentMissing, setConsentMissing] = useState(initial.aiConsent === 'NOT_GIVEN');
  async function requestSuggestions(retryOfJobId?: string) {
    if (
      feedbackFlight.current ||
      !controls.suggest ||
      !markingEditable(current.current.base) ||
      blocked
    )
      return;
    const started = epoch.current,
      previous = feedbackRef.current;
    feedbackFlight.current = true;
    setFeedbackBusy(true);
    setPaused(false);
    setFeedback({ ...previous, phase: 'request-pending' });
    let reconcile = false;
    try {
      const result = await requestMarkingFeedback({
        submissionId: initial.documentId,
        scope: scopeRef.current,
        ...(retryOfJobId ? { retryOfJobId } : {}),
      });
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'available') {
        setReplacing(!!previous.suggestions && result.data.created);
        const next = acknowledgeRequest(
          previous,
          result.data.job,
          result.data.created,
        );
        setFeedback(next);
        // A new intent moves the submission's revision (advisory link only): rebase so the next save does not conflict.
        if (result.data.created) await rebaseAdvisory(started);
        if (feedbackPolling(next)) poller.current?.start();
        else if (next.phase === 'completed') reconcile = true;
      } else if (
        result.status === 'refused' ||
        result.status === 'expired' ||
        result.status === 'not-found'
      )
        accessLost(result.status === 'expired' ? 'expired' : 'refused');
      else if (result.status === 'unavailable' && result.reason === 'service')
        setFeedback({ ...previous, phase: 'unavailable' });
      // UI20-13: consent was withdrawn since the page loaded; the panel switches to the note.
      else if (result.status === 'consent-required') {
        setFeedback(previous);
        setConsentMissing(true);
      }
      // A conflict or an ambiguous outcome is reconciled from the latest status before anything else is requested.
      else {
        setFeedback(previous);
        reconcile = true;
      }
    } catch {
      if (mounted.current && epoch.current === started) {
        setFeedback(previous);
        reconcile = true;
      }
    } finally {
      feedbackFlight.current = false;
      if (mounted.current) setFeedbackBusy(false);
    }
    if (
      reconcile &&
      mounted.current &&
      epoch.current === started &&
      (await checkFeedback())
    )
      poller.current?.start();
  }
  async function rebaseAdvisory(started: number) {
    try {
      const detail = await readMarking({
        submissionId: initial.documentId,
        scope: scopeRef.current,
      });
      if (
        !mounted.current ||
        epoch.current !== started ||
        detail.status !== 'available'
      )
        return;
      const row = detail.data;
      if (advisoryOnlyRevision(current.current.base, row)) {
        setState((value) => ({
          ...value,
          base: {
            ...row,
            writingHomework: {
              ...value.base.writingHomework,
              ...row.writingHomework,
            },
          },
        }));
      }
    } catch {
      /* the normal comparison flow still covers a later conflict */
    }
  }
  function adopt(target: AdoptionTarget) {
    const suggestions = feedbackRef.current.suggestions;
    if (!suggestions || !editable) return;
    const result = adoptSuggestion(current.current, target, suggestions);
    setNotice('');
    setFailed(false);
    setState(result.state);
    setAdoption(result.adoption);
    select(
      'marking',
      target === 'rubric' ? '#rubric [role="radio"]' : `#${target}`,
    );
  }
  function undo() {
    if (!adoption) return;
    const restored = undoAdoption(current.current, adoption);
    if (restored) setState(restored);
    setAdoption(undefined);
    select('ai', '#ai-suggestions-heading');
  }
  async function copyDraft() {
    const draft = current.current.draft;
    const text = `Feedback for Student\n${draft.tutorFeedback}\nCorrected writing for Student\n${draft.tutorCorrection}\nRubric selections\n${rubricLines(undefined, draft.tutorRubric).join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopyNotice('Unsaved marking copied.');
    } catch {
      setCopyNotice(
        'Copy unavailable. Select the text in the read-only fields below and copy it.',
      );
    }
  }
  const masked = blocked === 'refused' || blocked === 'expired';
  const presentation: MarkingPresentationInput = {
    state,
    canPublish: controlsSettled || controls.publish ? controls.publish : undefined,
    canSave,
    blocked,
    pendingTransition: pendingTransition.current?.action,
    operation,
    busy,
    flight: flight.current,
    review,
    failed,
    notice:
      notice === 'Published'
        ? 'published'
        : notice === 'Marking reset. The essay remains submitted.'
          ? 'reset-success'
          : undefined,
  };
  const persistence = workspaceStatus(presentation);
  const publishReason = publishBlockingReason(presentation);
  function openPublishReview() {
    if (
      publishBlockingReason({
        ...presentation,
        state: current.current,
        flight: flight.current,
      })
    )
      return;
    setReview('publish');
  }
  return (
    <>
      <MarkingHeader
        title={
          masked
            ? 'Marking unavailable'
            : state.base.writingHomework.title || 'Marking'
        }
        status={persistence}
        statusHeading={statusHeading}
        queueHref={context?.queueHref}
      />
      {failed && (
        <div ref={error} tabIndex={-1}>
          <FailureNotice
            message={
              pendingTransition.current && notice
                ? notice
                : blocked === 'expired'
                  ? 'Your session has ended. Your unsaved marking is still on this page. Keep this tab open while signing in.'
                  : blocked === 'refused'
                    ? 'Access ended. Your unsaved marking cannot be saved here.'
                    : blocked === 'conflict'
                      ? 'Marking changed on the server. Compare latest marking before saving.'
                      : blocked === 'uncertain'
                        ? 'The save outcome is uncertain. Compare latest marking before saving again.'
                        : persistence
            }
          >
            {overLimit && (
              <>
                <a
                  href="#feedback"
                  className="lms-inline-link"
                  onClick={(event) => {
                    event.preventDefault();
                    select('marking', '#feedback');
                  }}
                >
                  Check feedback length
                </a>
                <a
                  href="#correction"
                  className="lms-inline-link"
                  onClick={(event) => {
                    event.preventDefault();
                    select('marking', '#correction');
                  }}
                >
                  Check correction length
                </a>
              </>
            )}
          </FailureNotice>
        </div>
      )}
      {masked || recovering ? (
        <MarkingRecoveryPanel
          draft={state.draft}
          copyNotice={copyNotice}
          blocked={blocked}
          busy={busy}
          onCopy={() => void copyDraft()}
          onCompare={compare}
        />
      ) : (
        <>
          <MarkingMetadata base={state.base} className={context?.className} />
          {context?.history}
          {context?.amend}
          <nav aria-label="Marking sections" className="flex flex-wrap gap-4">
            <a
              href="#essay"
              className="lms-inline-link"
              onClick={(event) => {
                event.preventDefault();
                select('essay', '#essay');
              }}
            >
              Go to essay
            </a>
            <a
              href="#feedback"
              className="lms-inline-link"
              onClick={(event) => {
                event.preventDefault();
                select('marking', '#feedback');
              }}
            >
              Go to feedback
            </a>
            <a
              href="#rubric"
              className="lms-inline-link"
              onClick={(event) => {
                event.preventDefault();
                select('marking', '#rubric [role="radio"]');
              }}
            >
              Go to rubric
            </a>
          </nav>
          <MarkingTabList />
          <div className="lms-marking-columns">
            <SubmittedWritingPanel
              base={state.base}
              useInitialPrompt={useInitialPrompt}
              prompt={prompt}
              activeScope={activeScope}
            />
            <ReviewedMarkingForm
              base={state.base}
              draft={state.draft}
              editable={editable}
              score={score}
              canSave={canSave}
              suggestions={
                <FeedbackControls
                  state={feedback}
                  allowed={controls.suggest && editable}
                  busy={feedbackBusy}
                  paused={paused}
                  draft={state.draft}
                  criteria={state.base.writingHomework.criteria}
                  replacing={replacing}
                  consentMissing={consentMissing}
                  undo={
                    adoption &&
                    state.sequence === adoption.sequence &&
                    state.acceptedSequence !== adoption.sequence
                      ? adoption.target
                      : undefined
                  }
                  onRequest={() => void requestSuggestions()}
                  onRetry={(id) => void requestSuggestions(id)}
                  onCheck={() =>
                    void checkFeedback().then((active) => {
                      if (active) poller.current?.start();
                    })
                  }
                  onPause={() => {
                    setPaused(true);
                    poller.current?.pause();
                  }}
                  onResume={() => {
                    setPaused(false);
                    poller.current?.resume();
                  }}
                  onAdopt={adopt}
                  onUndo={undo}
                />
              }
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
              onFieldChange={{
                tutorFeedback: (event) =>
                  edit({
                    ...current.current.draft,
                    tutorFeedback: event.target.value,
                  }),
                tutorCorrection: (event) =>
                  edit({
                    ...current.current.draft,
                    tutorCorrection: event.target.value,
                  }),
              }}
              onTierChange={(criterionId, points) => () => {
                if (criterionId && points !== undefined)
                  edit(selectTier(current.current.draft, criterionId, points));
              }}
            />
          </div>
        </>
      )}
      <MarkingComparison
        base={state.base}
        draft={state.draft}
        latest={latest}
        masked={masked}
        recovering={recovering}
        blocked={blocked}
        busy={busy}
        checkPublication={
          blocked === 'uncertain' &&
          pendingTransition.current?.action === 'publish'
        }
        onCompare={compare}
        onUseLatest={() => reconcile(true)}
        onReapply={() => reconcile(false)}
      />
      <MarkingActionBar
        formId="reviewed-marking-form"
        dirty={dirty || (busy && !operation && !blocked)}
        masked={masked}
        saving={busy && !operation && !blocked}
        operation={operation}
        saveDisabled={
          masked ||
          recovering ||
          !editable ||
          busy ||
          overLimit ||
          (!score.valid && state.draft.tutorRubric.length > 0)
        }
        publishReason={publishReason}
        resetDisabled={
          masked ||
          recovering ||
          busy ||
          !!blocked ||
          !controls.reset ||
          state.base.submissionStatus !== 'SUBMITTED'
        }
        onPublish={openPublishReview}
        onReset={() => setReview('reset')}
      />
      <MarkingDialogs
        destination={destination}
        review={review}
        busy={busy}
        editable={editable}
        overLimit={overLimit}
        base={state.base}
        onDepartureOpenChange={(open) => {
          if (!open && !busy) setDestination(undefined);
        }}
        onDepartureOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(
            () => document.getElementById('keep-editing')?.focus(),
            0,
          );
        }}
        onDepartureCloseAutoFocus={(event) => {
          event.preventDefault();
          departureOpener.current?.focus();
        }}
        onKeepEditing={() => setDestination(undefined)}
        onSaveAndLeave={() => void save(destination)}
        onLeave={() => {
          leaveAuthorized.current = true;
          window.location.assign(destination!);
        }}
        onReviewOpenChange={(open) => {
          if (!open && !busy) setReview(undefined);
        }}
        onReviewOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(
            () => document.getElementById('keep-marking')?.focus(),
            0,
          );
        }}
        onReviewCloseAutoFocus={(event) => {
          event.preventDefault();
          statusHeading.current?.focus();
        }}
        onKeepMarking={() => setReview(undefined)}
        onConfirm={() => { publishThenNext.current = false; void mutate(); }}
        onConfirmNext={context?.next ? () => { publishThenNext.current = true; void mutate(); } : undefined}
      />
    </>
  );
}

export function MarkingWorkspace(props: {
  initial: TutorMarking;
  scope: string;
  canSave: boolean;
  prompt: ReactNode;
  context?: MarkingContext;
}) {
  return (
    <MarkingWorkspaceLayout>
      <MarkingWorkspaceContent {...props} />
    </MarkingWorkspaceLayout>
  );
}
