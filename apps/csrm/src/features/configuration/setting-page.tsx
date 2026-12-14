'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { CircleAlert, GitMerge, PenLine, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { toast } from 'sonner';

import { LocalInstant } from '@/components/csrm/local-time';
import { GuardedLink, useLeaveGuard } from '@/components/csrm/navigation-guard';
import { EmptyState } from '@/components/states/states';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { ChangeHistorySheet } from '@/features/access-review/change-history-sheet';
import { COULD_NOT_BE_READ, changeActionLabel, changedByLabel, isUnreadableChange } from '@/features/access-review/access-review-domain';
import type { ConfigurationChangeItem } from '@/features/access-review/access-review-schema';

import { updateSettingAction } from './configuration-actions';
import { ChangeConfirmation } from './change-confirmation';
import {
  EDIT_LABELS,
  NAME_NOT_AVAILABLE,
  NEVER_CHANGED,
  NO_CHANGES_DESCRIPTION,
  NO_CHANGES_TITLE,
  PEER_APPROVAL_NEVER_WARNING,
  RECENT_CHANGES_HEADING,
  SETTING_DESCRIPTIONS,
  SETTING_LABELS,
  changedByName,
  changedPaths,
  confirmationRows,
  conflictTitle,
  discardedToast,
  fieldErrors,
  fieldId,
  fieldLabel,
  fieldProblems,
  fieldValueText,
  invalidTitle,
  problemMessage,
  rebaseDraft,
  policyInForce,
  relatedPaths,
  settingChangeLogHref,
  settingLeaveCopy,
  unsavedLine,
  updatedToast,
  withLeaf,
  type FieldConflict,
  type ReviewPolicyValue,
  type SettingDetail,
  type SettingKey,
  type SettingValue,
} from './configuration-domain';

/*
 * X-74's settings editor (22-UI-SPEC §6.1; D-10, D-25): the header with its meta line, `Edit {short name}` and `History`;
 * the values in read mode, or as fields in place while editing, with on-blur advice from the domain module; X-54's bar
 * counting the unsaved changes with `Discard changes` and `Review changes`; the leave warning; the confirmation, which
 * applies nothing until the server has the reason; then `Recent changes`. A refusal never loses an edit: a stale version
 * rebases the edits on the newer values with X-56's single-record conflict lines, and refused values show at their fields
 * with a summary linking to each. The page receives the setting as the server parsed it and imports no validation
 * library; each key's editor loads with next/dynamic.
 */

type Leaf = string | number | boolean | null;

/** What a setting's editor is given: its values, its mode, and each field's id, advice and blur. */
export type EditorProps<V extends SettingValue = SettingValue> = {
  mode: 'read' | 'edit';
  value: V;
  onChange: (path: string, leaf: Leaf) => void;
  field: (path: string) => FieldState;
  /** The setting as served, for a source line that names who changed it (the AI data policy, §6.5). */
  setting: SettingDetail;
};

export type FieldState = {
  id: string;
  error: string | null;
  /** The ids that describe the field beyond its hint: its error and any conflict line. */
  describedBy: string | undefined;
  onBlur: () => void;
  /** The field's error and any conflict line, shown under it. */
  help: ReactNode;
};

function EditorSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-3" role="status">
      <span className="sr-only">Loading…</span>
      <Skeleton aria-hidden="true" className="h-6 w-56" />
      <Skeleton aria-hidden="true" className="h-24 w-full" />
    </div>
  );
}

/* Each key's editor, loaded on demand and rendered on the server too, so read mode is in the first paint. */
const EDITORS: Partial<Record<SettingKey, ComponentType<EditorProps>>> = {
  'risk-appetite': dynamic(() => import('./scale-and-appetite-editors').then((module) => module.AppetiteEditor as ComponentType<EditorProps>), { loading: () => <EditorSkeleton /> }),
  'risk-scale': dynamic(() => import('./scale-and-appetite-editors').then((module) => module.ScaleEditor as ComponentType<EditorProps>), { loading: () => <EditorSkeleton /> }),
  'review-policy': dynamic(() => import('./policy-editors').then((module) => module.PeerReviewEditor as ComponentType<EditorProps>), { loading: () => <EditorSkeleton /> }),
  'ai-data-policy': dynamic(() => import('./policy-editors').then((module) => module.AiDataPolicyEditor as ComponentType<EditorProps>), { loading: () => <EditorSkeleton /> }),
  'record-retention': dynamic(() => import('./policy-editors').then((module) => module.RetentionEditor as ComponentType<EditorProps>), { loading: () => <EditorSkeleton /> }),
};

function RecentChange({ item }: { item: ConfigurationChangeItem }) {
  if (isUnreadableChange(item)) {
    return (
      <li className="grid gap-1 border-t border-border py-3 first:border-t-0 first:pt-0">
        <p className="text-sm font-medium text-foreground">{COULD_NOT_BE_READ}</p>
        <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant style="date-time" value={item.createdAt} /></p>
      </li>
    );
  }
  return (
    <li className="grid gap-1 border-t border-border py-3 first:border-t-0 first:pt-0">
      <p className="text-sm font-medium text-foreground">{changeActionLabel(item.action)}</p>
      <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant style="date-time" value={item.createdAt} /> · {changedByLabel(item.changedBy)}</p>
      {item.reason ? <p className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{item.reason}</p> : null}
    </li>
  );
}

function MetaLine({ setting }: { setting: SettingDetail }) {
  const name = changedByName(setting);
  if (name === null) return <p className="text-xs text-foreground-secondary">{NEVER_CHANGED}</p>;
  return <p className="text-xs tabular-nums text-foreground-secondary">Changed <LocalInstant style="date-time" value={setting.changedAt} /> by {name}</p>;
}

/* X-56's line under a stale field: `Yours: {value} · Theirs: {value}, saved by {name} {instant}`, `Keep mine`, `Take theirs`. */
function FieldConflictLine({ id, settingKey, conflict, by, at, onKeep, onTake }: {
  id: string;
  settingKey: SettingKey;
  conflict: FieldConflict;
  by: string;
  at: string | null;
  onKeep: () => void;
  onTake: () => void;
}) {
  return (
    <div className="grid gap-2 rounded-md border border-warning-border bg-warning-subtle p-2" data-slot="field-conflict">
      <p className="text-sm text-foreground" id={id}>
        {`Yours: ${fieldValueText(settingKey, conflict.path, conflict.mine)} · Theirs: ${fieldValueText(settingKey, conflict.path, conflict.theirs)}, saved by ${by}`}
        {at ? <> <LocalInstant style="date-time" value={at} /></> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-full" onClick={onKeep} size="sm" type="button" variant="outline">Keep mine</Button>
        <Button className="rounded-full" onClick={onTake} size="sm" type="button" variant="outline">Take theirs</Button>
      </div>
    </div>
  );
}

type Conflict = { by: string; at: string | null; fields: FieldConflict[] };

export type SettingPageProps = {
  setting: SettingDetail;
};

export function SettingPage({ setting: served }: SettingPageProps) {
  const router = useRouter();
  const key = served.key;
  const name = SETTING_LABELS[key];
  const Editor = EDITORS[key];
  const [setting, setSetting] = useState<SettingDetail>(served);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SettingValue>(() => policyInForce(served));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [applying, setApplying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [served400, setServed400] = useState<ReadonlyMap<string, string>>(new Map());
  /* Read by the discard toast's Undo when pressed, not when the toast was raised (22 review F LW-03). */
  const editingRef = useRef(editing);
  const versionRef = useRef(setting.version);
  useEffect(() => {
    editingRef.current = editing;
    versionRef.current = setting.version;
  }, [editing, setting.version]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const valuesRef = useRef<HTMLDivElement>(null);
  /* Each refusal alert has its own reference, so focus goes to the one that closed the confirmation (22 review UI 11). */
  const conflictAlertRef = useRef<HTMLDivElement>(null);
  const invalidAlertRef = useRef<HTMLDivElement>(null);
  /* The discard toast's id, dismissed once the Admin edits again or applies, so its Undo can't replace later work (22 review F LW-03). */
  const discardToast = useRef<{ id?: string } | null>(null);
  const focusFirstField = useRef(false);
  /*
   * Where focus goes when the confirmation closes (2.4.3): the h1 after a change applies, the alert after a refusal that
   * closes it (a stale version, refused values), else back to its trigger.
   */
  const closeFocus = useRef<'heading' | 'conflict' | 'invalid' | null>(null);

  /* What the page reads and edits from: the stored value, the AI data policy's ceiling the one in force (22 review F HI-01). */
  const base = useMemo(() => policyInForce(setting), [setting]);
  const changes = useMemo(() => (editing ? changedPaths(base, draft) : []), [base, draft, editing]);
  const advice = useMemo(() => fieldErrors(key, draft), [draft, key]);
  const leaveCopy = useMemo(() => settingLeaveCopy(key, changes.length), [changes.length, key]);
  useLeaveGuard(editing && changes.length > 0, 'waiting', leaveCopy);

  useEffect(() => {
    if (!editing || !focusFirstField.current) return;
    const first = valuesRef.current?.querySelector<HTMLElement>('[role="radiogroup"], input:not([type="hidden"]):not([aria-hidden="true"]), select, textarea, [role="switch"]');
    if (!first) return;
    focusFirstField.current = false;
    const target = first.getAttribute('role') === 'radiogroup'
      ? first.querySelector<HTMLElement>('[role="radio"][data-state="checked"]') ?? first.querySelector<HTMLElement>('[role="radio"]')
      : first;
    target?.focus();
  });

  function field(path: string): FieldState {
    const id = fieldId(path);
    const errorId = `${id}-error`;
    const conflictId = `${id}-conflict`;
    const shown = touched.has(path) || relatedPaths(key, path).some((other) => touched.has(other));
    const error = served400.get(path) ?? (shown ? advice.get(path) ?? null : null);
    const stale = conflict?.fields.find((entry) => entry.path === path);
    const describedBy = [error ? errorId : null, stale ? conflictId : null].filter(Boolean).join(' ') || undefined;
    return {
      id,
      error,
      describedBy,
      onBlur: () => setTouched((current) => (current.has(path) ? current : new Set(current).add(path))),
      help: (
        <>
          {error ? <p className="text-xs text-destructive" id={errorId}>{error}</p> : null}
          {stale && conflict ? (
            <FieldConflictLine
              at={conflict.at}
              by={conflict.by}
              conflict={stale}
              id={conflictId}
              onKeep={() => settleConflict(path)}
              onTake={() => settleConflict(path, { theirs: stale.theirs })}
              settingKey={key}
            />
          ) : null}
        </>
      ),
    };
  }

  /**
   * Settles one stale field: `Keep mine` keeps the edit (no take), `Take theirs` takes their value, even an empty one
   * (22 review F LW-02: a cleared ceiling is their value too).
   */
  function settleConflict(path: string, take?: { theirs: Leaf | null }) {
    if (take) setDraft((current) => withLeaf(current, path, take.theirs));
    setConflict((current) => {
      if (!current) return null;
      const fields = current.fields.filter((entry) => entry.path !== path);
      return fields.length ? { ...current, fields } : null;
    });
  }

  function settleAll(take: boolean) {
    if (take && conflict) setDraft((current) => conflict.fields.reduce((next, entry) => withLeaf(next, entry.path, entry.theirs), current));
    setConflict(null);
  }

  function onFieldChange(path: string, leaf: Leaf) {
    setDraft((current) => withLeaf(current, path, leaf));
    if (served400.has(path)) {
      setServed400((current) => {
        const next = new Map(current);
        next.delete(path);
        return next;
      });
    }
  }

  function dismissDiscardToast() {
    if (discardToast.current?.id) toast.dismiss(discardToast.current.id);
    discardToast.current = null;
  }

  function startEditing() {
    dismissDiscardToast();
    setDraft(base);
    setTouched(new Set());
    setReason('');
    setFormError(null);
    setConflict(null);
    setServed400(new Map());
    focusFirstField.current = true;
    setEditing(true);
  }

  function stopEditing() {
    setEditing(false);
    setConfirming(false);
    setTouched(new Set());
    setConflict(null);
    setServed400(new Map());
  }

  function discard() {
    const kept = draft;
    const count = changes.length;
    stopEditing();
    setDraft(base);
    if (count > 0) {
      const version = setting.version;
      const raised: { id?: string } = {};
      discardToast.current = raised;
      raised.id = successToast(discardedToast(count), {
        action: toastAction('Undo', () => {
          /* Only while nothing has happened since: never over a later edit session or a newer version. */
          if (discardToast.current !== raised || editingRef.current || versionRef.current !== version) return;
          discardToast.current = null;
          setDraft(kept);
          setEditing(true);
        }),
      });
    }
  }

  function review() {
    if (changes.length === 0) return;
    setTouched(new Set(changes));
    if (changes.some((path) => advice.has(path))) return;
    setFormError(null);
    setConfirming(true);
  }

  async function apply() {
    setApplying(true);
    setFormError(null);
    try {
      const result = await updateSettingAction({ key, value: draft, expectedVersion: setting.version, reason });
      if (result.ok) {
        dismissDiscardToast();
        setSetting(result.data);
        setDraft(policyInForce(result.data));
        setReason('');
        stopEditing();
        successToast(updatedToast(key));
        router.refresh();
        closeFocus.current = 'heading';
        return;
      }
      if ('formError' in result) {
        setFormError(result.formError);
        return;
      }
      if (result.kind === 'conflict') {
        const rebased = rebaseDraft(base, draft, policyInForce(result.current));
        setSetting(result.current);
        setDraft(rebased.draft);
        setConflict({ by: changedByName(result.current) ?? NAME_NOT_AVAILABLE, at: result.current.changedAt, fields: rebased.conflicts });
        setServed400(new Map());
        closeFocus.current = 'conflict';
        setConfirming(false);
        return;
      }
      const reasonProblem = result.problems.find((problem) => problem.path === 'reason');
      const fields = fieldProblems(key, result.problems);
      if (fields.size === 0) {
        setFormError(reasonProblem ? problemMessage(key, reasonProblem) : null);
        return;
      }
      setServed400(fields);
      closeFocus.current = 'invalid';
      setConfirming(false);
    } finally {
      setApplying(false);
    }
  }

  const rows = confirming ? confirmationRows(key, base, draft) : [];
  const neverWarning = key === 'review-policy' && (draft as ReviewPolicyValue).peerApproval === 'off'
    ? <Alert variant="warning"><TriangleAlert aria-hidden="true" /><AlertDescription>{PEER_APPROVAL_NEVER_WARNING}</AlertDescription></Alert>
    : null;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="text-heading-lg font-display outline-none" ref={headingRef} tabIndex={-1}>{name}</h1>
          <p>{SETTING_DESCRIPTIONS[key]}</p>
          <MetaLine setting={setting} />
        </div>
        <div className="page-header-actions contents" data-print="hidden">
          {editing ? null : <Button onClick={startEditing} type="button">{EDIT_LABELS[key]}</Button>}
          <ChangeHistorySheet subjectRef={key} subjectType="setting" title={name} />
        </div>
      </div>
      <div className="grid gap-6">
        {editing && conflict ? (
          <Alert variant="warning">
            <GitMerge aria-hidden="true" />
            <AlertTitle className="outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={conflictAlertRef} tabIndex={-1}>{conflictTitle(key)}</AlertTitle>
            <AlertDescription>
              <p>{`${conflict.by} changed it`}{conflict.at ? <>{' at '}<LocalInstant style="date-time" value={conflict.at} /></> : null}. Your edits are kept.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => settleAll(false)} size="sm" type="button" variant="outline">Keep all mine</Button>
                <Button onClick={() => settleAll(true)} size="sm" type="button" variant="outline">Take all theirs</Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}
        {editing && served400.size > 0 ? (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle className="outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={invalidAlertRef} tabIndex={-1}>{invalidTitle(served400.size)}</AlertTitle>
            <AlertDescription>
              <ul className="grid gap-1">
                {[...served400.keys()].map((path) => (
                  <li key={path}><a className="record-link" href={`#${fieldId(path)}`}>{fieldLabel(key, path)}</a></li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        <div ref={valuesRef}>
          {Editor ? (
            <Editor
              field={field}
              mode={editing ? 'edit' : 'read'}
              onChange={onFieldChange}
              setting={setting}
              value={editing ? draft : base}
            />
          ) : null}
        </div>
        <section aria-labelledby="recent-changes-heading" className="grid gap-3">
          <h2 className="text-heading-sm text-foreground" id="recent-changes-heading">{RECENT_CHANGES_HEADING}</h2>
          {setting.recentChanges.length
            ? <ul className="grid" role="list">{setting.recentChanges.map((item, index) => <RecentChange item={item} key={item.id ?? `unreadable-${index}`} />)}</ul>
            : <EmptyState density="compact" description={NO_CHANGES_DESCRIPTION} headingLevel="h3" title={NO_CHANGES_TITLE} />}
          <GuardedLink className="record-link w-fit text-sm" href={settingChangeLogHref(key)}>Open in the change log</GuardedLink>
        </section>
        {editing ? (
          <div
            aria-label="Unsaved changes"
            className="sticky bottom-0 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-button"
            data-slot="unsaved-changes-bar"
            role="region"
          >
            <p className="flex items-center gap-2 text-sm text-foreground tabular-nums">
              <PenLine aria-hidden="true" className="size-4 shrink-0 text-foreground-secondary" />
              {unsavedLine(changes.length)}
            </p>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <Button onClick={discard} size="sm" type="button" variant="ghost">Discard changes</Button>
              <Button aria-disabled={changes.length === 0 || undefined} className="aria-disabled:opacity-50" onClick={review} size="sm" type="button">Review changes</Button>
            </div>
          </div>
        ) : null}
      </div>
      <ChangeConfirmation
        applying={applying}
        error={formError}
        onApply={() => void apply()}
        onCloseAutoFocus={(event) => {
          const target = closeFocus.current === 'heading' ? headingRef.current
            : closeFocus.current === 'conflict' ? conflictAlertRef.current
              : closeFocus.current === 'invalid' ? invalidAlertRef.current : null;
          closeFocus.current = null;
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
        onKeepEditing={() => setConfirming(false)}
        onReasonChange={setReason}
        open={confirming}
        reason={reason}
        rows={rows}
        settingKey={key}
        warning={neverWarning}
      />
    </>
  );
}
