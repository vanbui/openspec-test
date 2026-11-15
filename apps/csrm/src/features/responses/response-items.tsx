'use client';

import { CheckIcon, CircleMinusIcon, MessageSquareTextIcon, PlusIcon, UserRoundCheckIcon, UserRoundPenIcon, XIcon, type LucideIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ControlImplementationEditorOptions } from '@/features/assessments/control-implementation-editor';

import {
  attributionPrefix,
  changedLine,
  controlLine,
  decisionNoteTitle,
  isUndecided,
  itemEyebrow,
  itemSubject,
  quotedReason,
  type AppliedDecision,
  type DecisionStore,
} from './response-decision-domain';
import type { ResponseItem, ResponseItemDecision, RiskResponseEntry } from './response-domain';
import { useResponsesDensity, type ResponsesDensity } from './use-response-layout';

/*
 * A Risk's `Responses` (17-UI-SPEC §8; D-36; X-38): what the first line submitted on it, newest round first, each item a
 * card with its eyebrow, subject, content, attribution and either `Awaiting decision` or the decision's note. Loaded on
 * demand from the editor's Risk card once a response on it is submitted (D-72), so a page without responses carries none
 * of it. The decision form (§9) loads on demand from here, only for an analyst the page lets decide. Participant-written
 * text renders as typed, never as HTML or Markdown (D-33; T-17-46). The page's next read wins (D-41): decisions applied
 * here stand until it arrives. Strapi decides every act (17-13); withholding a control is a courtesy.
 */
const DecisionForm = dynamic(() => import('./decision-form').then((module) => module.DecisionForm), {
  /* A Suspense boundary of the form's own, so its first load never suspends the editor (16-15). */
  loading: () => <div aria-label="Loading the decision actions" className="flex gap-2" role="status"><Skeleton className="h-8 w-32" /><Skeleton className="h-8 w-20" /></div>,
});

export type ResponseItemsProps = {
  assessmentId: string;
  requestId: string;
  riskId: string;
  riskNumber: string;
  /** The Risk's submitted items, as `responseEntriesByRisk` orders them. */
  entries: readonly RiskResponseEntry[];
  /** §9: the page lets this analyst decide (a closed round, an editable assessment, not a named owner). */
  decide: boolean;
  ownerKey: string | null;
  /** The signed-in analyst, named on a decision until the page's next read does. */
  viewer?: { readonly documentId: string; readonly displayName: string } | null;
  /** §9.1: the Control picker's search and suggested group, and the control owner search (10 §13.1). */
  controlOptions: ControlImplementationEditorOptions;
  /** The Risk's mitigation controls, by library control and label, so a control already on it is named (§9.1). */
  controlsOnRisk: readonly { readonly controlId: string; readonly label: string }[];
  /** The Risk's owner now, whom `Make {name} risk owner` replaces and its toast's Undo names. */
  currentOwner: { readonly documentId: string; readonly displayName: string } | null;
  /** Reads the rounds again after a decision. */
  onChanged?: () => void;
  /** `Responses`' level: h3 on an active Risk card, h4 inside a withdrawn Risk's details. */
  headingLevel?: 3 | 4;
};

const eyebrowIcons: Readonly<Record<ResponseItem['kind'], LucideIcon>> = {
  'proposed-control': PlusIcon,
  'proposed-owner': UserRoundPenIcon,
  comment: MessageSquareTextIcon,
};

function noteIcon(item: ResponseItem, decision: ResponseItemDecision): LucideIcon {
  if (decision.decision === 'lapsed') return CircleMinusIcon;
  if (decision.decision === 'rejected') return XIcon;
  return item.kind === 'proposed-owner' ? UserRoundCheckIcon : CheckIcon;
}

export const responsesHeadingId = (riskId: string): string => `risk-${riskId}-responses`;

export function ResponseItems(props: ResponseItemsProps) {
  const { decide, entries, riskId } = props;
  const container = useRef<HTMLElement>(null);
  /* §8.3: the AI proposals' `Density` setting, one per person (16 §2.1, UI-D29); comfortable below 768px. */
  const density = useResponsesDensity(props.ownerKey);
  /*
   * Decisions applied ahead of the next read, with the entries they were applied over: once other entries arrive, the
   * read says where each item stands, so an applied decision stands down unless it is still on its way.
   */
  const [applied, setApplied] = useState<{ base: readonly RiskResponseEntry[]; changes: Readonly<Record<string, AppliedDecision>> }>({ base: entries, changes: {} });
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const [undoRefusals, setUndoRefusals] = useState<Readonly<Record<string, string>>>({});
  const [focusRequest, setFocusRequest] = useState<{ ids: readonly string[]; order: readonly string[] } | null>(null);

  const decisionOf = (entry: RiskResponseEntry): ResponseItemDecision | null => {
    const id = entry.item.documentId;
    const holds = Object.hasOwn(applied.changes, id) && (applied.base === entries || pending.has(id));
    return holds ? applied.changes[id] ?? null : entry.item.decision;
  };
  const shown = entries.map((entry) => ({ ...entry, item: { ...entry.item, decision: decisionOf(entry) } }));

  function change(itemIds: readonly string[], decision: AppliedDecision) {
    setApplied((current) => {
      const changes = current.base === entries ? { ...current.changes } : Object.fromEntries(Object.entries(current.changes).filter(([id]) => pending.has(id)));
      for (const id of itemIds) changes[id] = decision;
      return { base: entries, changes };
    });
  }
  const setPendingFor = (itemIds: readonly string[], on: boolean) => setPending((current) => {
    const next = new Set(current);
    for (const id of itemIds) {
      if (on) next.add(id);
      else next.delete(id);
    }
    return next;
  });

  /*
   * UR-10: what each item showed before a decision was applied over it (an earlier applied decision, or none, so the read
   * stands), so a refusal restores exactly that, never the last read's decision.
   */
  const priors = useRef<Record<string, { readonly held: boolean; readonly decision: AppliedDecision }>>({});
  /* A toast's Undo runs a store made by an earlier render, so the priors are read from the latest render's state. */
  const latest = useRef({ applied, entries, pending });
  latest.current = { applied, entries, pending };

  const store: DecisionStore = {
    apply: (itemIds, decision) => {
      const now = latest.current;
      const holding = now.applied.base === now.entries;
      for (const id of itemIds) {
        const held = Object.hasOwn(now.applied.changes, id) && (holding || now.pending.has(id));
        priors.current[id] = { held, decision: held ? now.applied.changes[id] ?? null : null };
      }
      change(itemIds, decision);
      setPendingFor(itemIds, true);
    },
    settle: (itemIds, decision) => {
      change(itemIds, decision);
      setPendingFor(itemIds, false);
    },
    rollback: (itemIds) => {
      const restore = Object.fromEntries(itemIds.map((id) => [id, priors.current[id]] as const));
      for (const id of itemIds) delete priors.current[id];
      setApplied((current) => {
        const changes = Object.fromEntries(Object.entries(current.changes).filter(([id]) => !itemIds.includes(id)));
        for (const id of itemIds) {
          const prior = restore[id];
          if (prior?.held) changes[id] = prior.decision;
        }
        return { base: current.base, changes };
      });
      setPendingFor(itemIds, false);
    },
    focusAfter: (itemIds) => setFocusRequest({ ids: itemIds, order: shown.map((entry) => entry.item.documentId) }),
    changed: () => props.onChanged?.(),
    refuseUndo: (itemId, message) => setUndoRefusals((current) => {
      if (message === null) return Object.fromEntries(Object.entries(current).filter(([id]) => id !== itemId));
      return { ...current, [itemId]: message };
    }),
  };

  /* 16 §5.5: focus moves to the next undecided item's first action, else to the `Responses` heading. */
  useEffect(() => {
    if (!focusRequest) return;
    const root = container.current;
    const { ids, order } = focusRequest;
    const start = Math.max(...order.map((id, index) => (ids.includes(id) ? index : -1)));
    const after = [...order.slice(start + 1), ...order.slice(0, Math.max(start, 0))].filter((id) => !ids.includes(id));
    const target = after
      .map((id) => root?.querySelector<HTMLElement>(`[data-response-primary="${CSS.escape(id)}"]`) ?? null)
      .find((element) => element !== null && !(element instanceof HTMLButtonElement && element.disabled))
      ?? document.getElementById(responsesHeadingId(riskId));
    target?.focus();
    setFocusRequest(null);
  }, [focusRequest, riskId]);

  return (
    <section aria-labelledby={responsesHeadingId(riskId)} className="grid min-w-0 gap-3" ref={container}>
      {props.headingLevel === 4
        ? <h4 className="text-heading-sm text-foreground focus-visible:outline-none" id={responsesHeadingId(riskId)} tabIndex={-1}>Responses</h4>
        : <h3 className="text-heading-sm text-foreground focus-visible:outline-none" id={responsesHeadingId(riskId)} tabIndex={-1}>Responses</h3>}
      {/* §9: `Reject remaining ({k})` for two or more undecided proposals of closed rounds; never an add-all. */}
      {decide && shown.filter((entry) => entry.roundClosed && isUndecided(entry.item)).length >= 2 ? (
        <DecisionForm
          assessmentId={props.assessmentId}
          entries={shown}
          ownerKey={props.ownerKey}
          requestId={props.requestId}
          riskId={riskId}
          riskNumber={props.riskNumber}
          store={store}
          target="group"
          viewer={props.viewer ?? null}
        />
      ) : null}
      <ul className="grid min-w-0 gap-3">
        {shown.map((entry) => (
          <li className="min-w-0" key={entry.item.documentId}>
            <ItemCard
              decisionArea={decide && entry.roundClosed && entry.item.kind !== 'comment' && entry.item.decision?.decision !== 'lapsed' ? (
                <DecisionForm
                  assessmentId={props.assessmentId}
                  controlOptions={props.controlOptions}
                  controlsOnRisk={props.controlsOnRisk}
                  currentOwner={props.currentOwner}
                  entry={entry}
                  ownerKey={props.ownerKey}
                  pending={pending.has(entry.item.documentId)}
                  requestId={props.requestId}
                  riskNumber={props.riskNumber}
                  store={store}
                  undoRefusal={undoRefusals[entry.item.documentId] ?? null}
                  viewer={props.viewer ?? null}
                />
              ) : null}
              density={density}
              entry={entry}
              pending={pending.has(entry.item.documentId)}
              riskNumber={props.riskNumber}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ItemCard({ decisionArea, density, entry, pending, riskNumber }: { entry: RiskResponseEntry; density: ResponsesDensity; pending: boolean; riskNumber: string; decisionArea: ReactNode }) {
  const { item } = entry;
  const subject = itemSubject(item);
  const Eyebrow = eyebrowIcons[item.kind];
  return (
    <article
      aria-label={subject ?? itemEyebrow(item.kind)}
      className={`grid min-w-0 gap-2 rounded-lg border border-border bg-surface ${density === 'compact' ? 'p-3' : 'p-4'} transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none`}
      data-pending={pending}
      data-response-item={item.documentId}
    >
      <p className="micro-label flex items-center gap-1.5 text-foreground-secondary"><Eyebrow aria-hidden="true" className="size-3 shrink-0" />{itemEyebrow(item.kind)}</p>
      {subject ? <p className="min-w-0 text-sm font-medium break-words whitespace-pre-wrap text-foreground">{subject}</p> : null}
      <ItemContent compact={density === 'compact'} item={item} />
      <p className="text-xs text-foreground-secondary">{attributionPrefix(entry)}<LocalInstant style="date-time" value={entry.submittedAt} /></p>
      {item.kind === 'comment' ? null : item.decision ? <DecisionNote decision={item.decision} item={item} riskNumber={riskNumber} /> : <div><ParticipationStatusBadge family="proposal" value="undecided" /></div>}
      {decisionArea}
    </article>
  );
}

const plainText = 'min-w-0 text-sm break-words whitespace-pre-wrap text-foreground';

function ItemContent({ compact, item }: { compact: boolean; item: ResponseItem }) {
  const [details, setDetails] = useState(false);
  if (item.kind === 'comment') return item.text ? <p className={plainText}>{item.text}</p> : null;
  if (item.kind === 'proposed-owner') return item.reason ? <p className={plainText}>{quotedReason(item.reason)}</p> : null;
  const line = controlLine(item);
  const hasDetails = Boolean(item.description || item.evidence);
  /* §8.3: compact density collapses the description and the evidence behind `Show details`. */
  const showDetails = !compact || details;
  return (
    <div className="grid min-w-0 gap-2">
      {line ? <p className="text-sm text-foreground">{line}</p> : null}
      {showDetails && item.description ? <p className={plainText}>{item.description}</p> : null}
      {showDetails && item.evidence ? (
        <div className="grid min-w-0 gap-1">
          <p className="micro-label text-muted-foreground">Evidence</p>
          <p className={plainText}>{item.evidence}</p>
        </div>
      ) : null}
      {compact && hasDetails ? (
        <Button aria-expanded={details} className="justify-self-start max-md:min-h-11" onClick={() => setDetails(!details)} size="sm" type="button" variant="ghost">
          {details ? 'Hide details' : 'Show details'}
        </Button>
      ) : null}
    </div>
  );
}

/* §8.2 (X-11 note style): who decided what and when, the reason, and what an analyst changed. */
function DecisionNote({ decision, item, riskNumber }: { decision: ResponseItemDecision; item: ResponseItem; riskNumber: string }) {
  const Icon = noteIcon(item, decision);
  const changed = changedLine(decision);
  return (
    <div className="grid min-w-0 gap-1 border-l-2 border-border pl-3 text-sm" data-decision-note={decision.decision}>
      {/* F2 (§8.3 at 375): the text wraps in its own box, so the 16px icon stays on its first 20px line. */}
      <p className="flex min-w-0 items-start gap-x-1.5 text-foreground">
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-secondary" />
        <span className="min-w-0 break-words">
          {decisionNoteTitle(item, decision)}
          {decision.decision !== 'lapsed' && decision.decidedBy ? ` · ${decision.decidedBy.displayName}` : null}
          {decision.decision !== 'lapsed' && decision.decidedAt ? <> · <LocalInstant style="date-time" value={decision.decidedAt} /></> : null}
        </span>
      </p>
      {decision.decision === 'lapsed' ? <p className="text-sm text-foreground">{riskNumber} was withdrawn.</p> : null}
      {decision.decision === 'rejected' && decision.reason ? <p className={plainText}>{quotedReason(decision.reason)}</p> : null}
      {changed ? <p className={plainText}>{changed}</p> : null}
    </div>
  );
}
