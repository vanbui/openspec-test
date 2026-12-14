'use client';

import { Info, ShieldBan, TriangleAlert } from 'lucide-react';
import { useId } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

import {
  AI_POLICY_PATHS,
  CEILING_HINT,
  CEILING_LABEL,
  CLASSIFICATIONS,
  NAME_NOT_AVAILABLE,
  PEER_APPROVALS,
  PEER_APPROVAL_LABEL,
  PEER_APPROVAL_LABELS,
  PEER_APPROVAL_NEVER_WARNING,
  RETENTION_CAPTION,
  RETENTION_HINT,
  RETENTION_LABEL,
  UNCLASSIFIED_DEFAULTS,
  UNCLASSIFIED_HINT,
  UNCLASSIFIED_LABEL,
  aiSourceLine,
  changedByName,
  retentionLine,
  type AiDataPolicyValue,
  type PeerApproval,
  type RecordRetentionValue,
  type ReviewPolicyValue,
  type SettingSummary,
} from './configuration-domain';
import type { EditorProps, FieldState } from './setting-page';

/*
 * The policy settings' editors (22-UI-SPEC §6.4 to §6.6; D-15 to D-17), each a read layout and the same layout with
 * fields in place. Loaded on demand by the setting page; zod-free. The AI data policy's source line is shared with the
 * configuration index's card.
 */

const [CEILING_PATH, UNCLASSIFIED_PATH] = AI_POLICY_PATHS;

const RADIO_LABEL = 'text-sm text-foreground max-md:flex max-md:min-h-11 max-md:items-center';

function describedBy(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}

/** A labelled radio group whose id the invalid summary links to, with its hint, error and any conflict line. */
function ChoiceGroup<T extends string>({ label, hint, state, choices, value, labelOf, onChange }: {
  label: string;
  hint?: string;
  state: FieldState;
  choices: readonly T[];
  value: T | null;
  labelOf: (choice: T) => string;
  onChange: (choice: T) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  const itemId = (choice: T) => `${state.id}-${choice.replace(/\s+/g, '-')}`;
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium text-foreground" id={labelId}>{label}</p>
      {hint ? <p className="text-xs text-foreground-secondary" id={hintId}>{hint}</p> : null}
      <RadioGroup
        aria-describedby={describedBy(hint ? hintId : undefined, state.describedBy)}
        aria-invalid={state.error ? true : undefined}
        aria-labelledby={labelId}
        className="grid gap-3"
        id={state.id}
        onBlur={state.onBlur}
        onValueChange={(next) => onChange(next as T)}
        value={value ?? ''}
      >
        {choices.map((choice) => (
          <div className="flex items-center gap-2" key={choice}>
            <RadioGroupItem id={itemId(choice)} value={choice} />
            <label className={RADIO_LABEL} htmlFor={itemId(choice)}>{labelOf(choice)}</label>
          </div>
        ))}
      </RadioGroup>
      {state.help}
    </div>
  );
}

/** Peer review (§6.4): who needs a second Security Analyst's approval, warning when nobody does. */
export function PeerReviewEditor({ mode, value, onChange, field }: EditorProps<ReviewPolicyValue>) {
  if (mode === 'read') {
    return (
      <dl className="grid gap-1">
        <dt className="text-sm text-foreground-secondary">{PEER_APPROVAL_LABEL}</dt>
        <dd className="text-sm font-medium text-foreground">{PEER_APPROVAL_LABELS[value.peerApproval]}</dd>
      </dl>
    );
  }
  return (
    <div className="grid gap-3">
      <ChoiceGroup<PeerApproval>
        choices={PEER_APPROVALS}
        label={PEER_APPROVAL_LABEL}
        labelOf={(choice) => PEER_APPROVAL_LABELS[choice]}
        onChange={(choice) => onChange('peerApproval', choice)}
        state={field('peerApproval')}
        value={value.peerApproval}
      />
      {value.peerApproval === 'off' ? <Alert variant="warning"><TriangleAlert aria-hidden="true" /><AlertDescription>{PEER_APPROVAL_NEVER_WARNING}</AlertDescription></Alert> : null}
    </div>
  );
}

/**
 * The AI data policy's source line (§6.5) from the served source: an info alert, or a warning with ShieldBan when no
 * ceiling is set outside development. `compact` is the index card's form: its title alone, inside the card's link.
 */
export function AiPolicySourceLine({ setting, compact = false }: { setting: SettingSummary; compact?: boolean }) {
  if (!setting.source) return null;
  // Strapi's own runtime fact (22 review F MD-01): the web words it and never reads its own environment.
  const line = aiSourceLine(setting.source, setting.developmentRuntime === true);
  const Icon = line.tone === 'warning' ? ShieldBan : Info;
  if (compact) {
    return (
      <p className={line.tone === 'warning' ? 'flex items-center gap-1.5 text-sm font-medium text-foreground' : 'flex items-center gap-1.5 text-sm text-foreground-secondary'}>
        <Icon aria-hidden="true" className={line.tone === 'warning' ? 'size-4 shrink-0 text-warning' : 'size-4 shrink-0'} />
        {line.title}
      </p>
    );
  }
  return (
    <Alert variant={line.tone === 'warning' ? 'warning' : 'info'}>
      <Icon aria-hidden="true" />
      <AlertTitle>{line.title}</AlertTitle>
      <AlertDescription>
        {setting.source === 'setting' && setting.changedAt
          ? <p>Changed <LocalInstant style="date-time" value={setting.changedAt} /> by {changedByName(setting) ?? NAME_NOT_AVAILABLE}. {line.description}</p>
          : <p>{line.description}</p>}
      </AlertDescription>
    </Alert>
  );
}

/** The AI data policy (§6.5): the approved ceiling and how unclassified requests are treated, never Public. */
export function AiDataPolicyEditor({ mode, value, onChange, field, setting }: EditorProps<AiDataPolicyValue>) {
  return (
    <div className="grid gap-4">
      <AiPolicySourceLine setting={setting} />
      {mode === 'read' ? (
        <dl className="grid gap-3">
          <div className="grid gap-1">
            <dt className="text-sm text-foreground-secondary">{CEILING_LABEL}</dt>
            <dd className="text-sm font-medium text-foreground">{value.ceiling ?? 'Not set'}</dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-sm text-foreground-secondary">{UNCLASSIFIED_LABEL}</dt>
            <dd className="text-sm font-medium text-foreground">{value.unclassifiedDefault}</dd>
          </div>
        </dl>
      ) : (
        <div className="grid gap-6">
          <ChoiceGroup
            choices={CLASSIFICATIONS}
            hint={CEILING_HINT}
            label={CEILING_LABEL}
            labelOf={(choice) => choice}
            onChange={(choice) => onChange(CEILING_PATH, choice)}
            state={field(CEILING_PATH)}
            value={value.ceiling}
          />
          <ChoiceGroup
            choices={UNCLASSIFIED_DEFAULTS}
            hint={UNCLASSIFIED_HINT}
            label={UNCLASSIFIED_LABEL}
            labelOf={(choice) => choice}
            onChange={(choice) => onChange(UNCLASSIFIED_PATH, choice)}
            state={field(UNCLASSIFIED_PATH)}
            value={value.unclassifiedDefault}
          />
        </div>
      )}
    </div>
  );
}

/** Records retention (§6.6): whole years, and the caption that CSRM deletes nothing itself. */
export function RetentionEditor({ mode, value, onChange, field }: EditorProps<RecordRetentionValue>) {
  const hintId = useId();
  const state = field('years');
  const caption = <p className="text-xs text-foreground-secondary">{RETENTION_CAPTION}</p>;
  if (mode === 'read') {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-foreground">{retentionLine(value.years)}</p>
        {caption}
      </div>
    );
  }
  const years = value.years as number | null;
  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium text-foreground" htmlFor={state.id}>{RETENTION_LABEL}</label>
      <div className="flex items-center gap-2">
        <input
          aria-describedby={describedBy(hintId, state.describedBy)}
          aria-invalid={state.error ? true : undefined}
          className="h-9 w-24 rounded-md border border-input bg-surface px-3 text-sm text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
          id={state.id}
          inputMode="numeric"
          onBlur={state.onBlur}
          onChange={(event) => onChange('years', event.target.value === '' ? null : Number(event.target.value))}
          step={1}
          type="number"
          value={years === null || Number.isNaN(years) ? '' : years}
        />
        <span className="text-sm text-foreground-secondary">years</span>
      </div>
      <p className="text-xs text-foreground-secondary" id={hintId}>{RETENTION_HINT}</p>
      {state.help}
      {caption}
    </div>
  );
}
