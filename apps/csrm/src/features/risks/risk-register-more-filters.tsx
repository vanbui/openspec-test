'use client';

import type { FormEvent } from 'react';
import { SuggestionField, useFilterDraft } from '@/components/csrm/suggestion-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { loadRequestListsAction, suggestRequestFieldValuesAction } from '@/features/requests/request-actions';
import {
  exceptionFilterOptions,
  positionFilterOptions,
  riskRegisterAssessmentTypeLabels,
  riskRegisterAssessmentTypes,
  riskRegisterDecisionReviewFilters,
  riskRegisterDecisionReviewLabels,
  riskRegisterEffectivenessLabels,
  riskRegisterEffectivenessValues,
  riskRegisterMitigationStatusLabels,
  riskRegisterMitigationStatuses,
  riskRegisterProgressLabels,
  riskRegisterProgressValues,
  riskRegisterStageLabels,
  riskRegisterStages,
  riskRegisterStateDefaultLabel,
  riskRegisterStateLabels,
  riskRegisterStates,
  riskTreatmentActions,
  riskTreatmentDueStateLabels,
  riskTreatmentDueStates,
  type RegisterScaleLevels,
  type RiskPickerOption,
  type RiskRegisterPositionFilterKey,
} from './risk-domain';
import type { RiskRegisterQuery } from './risk-schema';
import { RelationCombobox, relationSelectClassName as selectClassName, type RelationSearch } from './risk-relation-combobox';

/*
 * The Risk register's further filters (11-UI-SPEC §9.5; 20-UI-SPEC §6.2; 20-21, F-B19): the relation pickers, the closed
 * selects and the target date range, then Phase 20's Assessment type, Division and Business unit (X-67 suggestion fields,
 * exact match), Control and Risk Type (record pickers), Progress and Decision review, then Phase 21's position and
 * exception filters (21-13; D-03 item 5; 21-UI-SPEC §6; F-W2). The filter bar loads this module
 * through next/dynamic when More filters or the phone sheet opens, so the register's first load carries only the chips.
 * Each control writes one address parameter; Strapi applies every filter.
 */
export type RiskRegisterMoreFilterOptions = {
  owners: readonly RiskPickerOption[];
  assessments: readonly RiskPickerOption[];
  systems: readonly RiskPickerOption[];
  assets: readonly RiskPickerOption[];
  controls: readonly RiskPickerOption[];
  riskTypes: readonly RiskPickerOption[];
  /** Phase 21 (21-13; F-W2): the served scale (the register's meta.scale), whose labels the position filters offer. */
  scale?: RegisterScaleLevels;
};

export type MoreFilterFieldsProps = {
  disabled: boolean;
  onChange: (changes: Partial<RiskRegisterQuery>) => void;
  pickerOptions: RiskRegisterMoreFilterOptions;
  query: RiskRegisterQuery;
  searchRelations?: RelationSearch;
};

/* Division and Business unit commit on Enter or when focus leaves, so each typed letter does not reload the register. */
/* Phase 20 review WA-08 and WA-12: the drafts follow the URL without a remount, and a value chosen from the list applies at once. */
function ScopeFields({ disabled, onChange, query }: Pick<MoreFilterFieldsProps, 'disabled' | 'onChange' | 'query'>) {
  const [division, setDivision] = useFilterDraft(query.division);
  const [businessUnit, setBusinessUnit] = useFilterDraft(query.businessUnit);
  const commit = (chosen: { division?: string; businessUnit?: string } = {}) => {
    const next = { division: (chosen.division ?? division).trim() || undefined, businessUnit: (chosen.businessUnit ?? businessUnit).trim() || undefined };
    if (next.division !== query.division || next.businessUnit !== query.businessUnit) onChange(next);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); commit(); };
  return (
    <form className="grid gap-3" onSubmit={submit}>
      <fieldset className="contents" disabled={disabled}>
        {/* 22-30 (D-19; §7.4): the Admin's lists, then values not on them; Business unit follows the committed division. */}
        <SuggestionField field="division" id="risk-register-filter-division" label="Division" lists={{ load: loadRequestListsAction }} onBlur={() => commit()} onChange={setDivision} onChoose={(value) => commit({ division: value })} suggest={suggestRequestFieldValuesAction} value={division} />
        <SuggestionField field="businessUnit" id="risk-register-filter-business-unit" label="Business unit" lists={{ load: loadRequestListsAction, division: query.division }} onBlur={() => commit()} onChange={setBusinessUnit} onChoose={(value) => commit({ businessUnit: value })} suggest={suggestRequestFieldValuesAction} value={businessUnit} />
      </fieldset>
      <button className="sr-only" type="submit">Apply filters</button>
    </form>
  );
}

/*
 * Phase 21 (21-13; D-03 item 5; F-W2): a position filter offers All, the served scale's labels lowest score first, and
 * Not on the scale, which means a missing or off-scale value alike. No scale label is spelled here (17.1 D-58).
 */
function PositionFilter({ axis, disabled, filter, label, onChange, query, scale }: Pick<MoreFilterFieldsProps, 'disabled' | 'onChange' | 'query'> & {
  axis: 'likelihood' | 'consequence';
  filter: RiskRegisterPositionFilterKey;
  label: string;
  scale: RegisterScaleLevels | undefined;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-foreground">
      {label}
      <select aria-label={label} className={selectClassName} disabled={disabled} value={query[filter] ?? ''} onChange={(event) => onChange({ [filter]: event.target.value || undefined })}>
        <option value="">All</option>
        {positionFilterOptions(scale, axis).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function MoreFilterFields({ disabled, onChange, pickerOptions, query, searchRelations }: MoreFilterFieldsProps) {
  return (
    <div className="grid gap-3">
      <RelationCombobox kind="owners" label="Risk owner" value={query.riskOwner} options={pickerOptions.owners} disabled={disabled} searchRelations={searchRelations} onChange={(riskOwner) => onChange({ riskOwner })} />
      <RelationCombobox kind="owners" label="Treatment owner" value={query.treatmentOwner} options={pickerOptions.owners} disabled={disabled} searchRelations={searchRelations} onChange={(treatmentOwner) => onChange({ treatmentOwner })} />
      <RelationCombobox kind="assessments" label="Related assessment" value={query.assessment} options={pickerOptions.assessments} disabled={disabled} searchRelations={searchRelations} onChange={(assessment) => onChange({ assessment })} />
      <div className="grid gap-1">
        {/* Choosing a system clears No impacted system, and the reverse: the two never travel together (D-35). */}
        <RelationCombobox kind="systems" label="Impacted system" value={query.system} options={pickerOptions.systems} disabled={disabled} searchRelations={searchRelations} onChange={(system) => onChange({ system, impactedSystem: undefined })} />
        <label className="flex min-h-11 items-center gap-2 text-sm text-foreground md:min-h-9">
          <Checkbox checked={query.impactedSystem === 'none'} disabled={disabled} onCheckedChange={(checked) => onChange(checked === true ? { impactedSystem: 'none', system: undefined } : { impactedSystem: undefined })} />
          No impacted system
        </label>
      </div>
      <RelationCombobox kind="assets" label="Impacted asset" value={query.asset} options={pickerOptions.assets} disabled={disabled} searchRelations={searchRelations} onChange={(asset) => onChange({ asset })} />
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Mitigation-control status
        <select aria-label="Mitigation-control status" className={selectClassName} disabled={disabled} value={query.mitigationStatus ?? ''} onChange={(event) => onChange({ mitigationStatus: event.target.value ? event.target.value as RiskRegisterQuery['mitigationStatus'] : undefined })}>
          <option value="">All</option>
          {riskRegisterMitigationStatuses.map((status) => <option key={status} value={status}>{riskRegisterMitigationStatusLabels[status]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Risk state
        <select aria-label="Risk state" className={selectClassName} disabled={disabled} value={query.state ?? ''} onChange={(event) => onChange({ state: event.target.value ? event.target.value as RiskRegisterQuery['state'] : undefined })}>
          <option value="">{riskRegisterStateDefaultLabel}</option>
          {riskRegisterStates.map((state) => <option key={state} value={state}>{riskRegisterStateLabels[state]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Stage
        <select aria-label="Stage" className={selectClassName} disabled={disabled} value={query.stage ?? ''} onChange={(event) => onChange({ stage: event.target.value ? event.target.value as RiskRegisterQuery['stage'] : undefined })}>
          <option value="">All</option>
          {riskRegisterStages.map((stage) => <option key={stage} value={stage}>{riskRegisterStageLabels[stage]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Treatment action
        <select aria-label="Treatment action" className={selectClassName} disabled={disabled} value={query.treatmentAction ?? ''} onChange={(event) => onChange({ treatmentAction: event.target.value ? event.target.value as RiskRegisterQuery['treatmentAction'] : undefined })}>
          <option value="">All</option>
          {riskTreatmentActions.map((action) => <option key={action} value={action}>{action}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Due state
        <select aria-label="Due state" className={selectClassName} disabled={disabled} value={query.dueState ?? ''} onChange={(event) => onChange({ dueState: event.target.value ? event.target.value as RiskRegisterQuery['dueState'] : undefined })}>
          <option value="">All</option>
          {riskTreatmentDueStates.map((dueState) => <option key={dueState} value={dueState}>{riskTreatmentDueStateLabels[dueState]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Mitigation-control effectiveness
        <select aria-label="Mitigation-control effectiveness" className={selectClassName} disabled={disabled} value={query.mitigationEffectiveness ?? ''} onChange={(event) => onChange({ mitigationEffectiveness: event.target.value ? event.target.value as RiskRegisterQuery['mitigationEffectiveness'] : undefined })}>
          <option value="">All</option>
          {riskRegisterEffectivenessValues.map((rating) => <option key={rating} value={rating}>{riskRegisterEffectivenessLabels[rating]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Assessment type
        <select aria-label="Assessment type" className={selectClassName} disabled={disabled} value={query.assessmentType ?? ''} onChange={(event) => onChange({ assessmentType: event.target.value ? event.target.value as RiskRegisterQuery['assessmentType'] : undefined })}>
          <option value="">All</option>
          {riskRegisterAssessmentTypes.map((type) => <option key={type} value={type}>{riskRegisterAssessmentTypeLabels[type]}</option>)}
        </select>
      </label>
      <ScopeFields disabled={disabled} onChange={onChange} query={query} />
      <RelationCombobox kind="controls" label="Control" value={query.control} options={pickerOptions.controls} disabled={disabled} searchRelations={searchRelations} onChange={(control) => onChange({ control })} />
      <RelationCombobox kind="riskTypes" label="Risk Type" value={query.riskType} options={pickerOptions.riskTypes} disabled={disabled} searchRelations={searchRelations} onChange={(riskType) => onChange({ riskType })} />
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Progress
        <select aria-label="Progress" className={selectClassName} disabled={disabled} value={query.progress ?? ''} onChange={(event) => onChange({ progress: event.target.value ? event.target.value as RiskRegisterQuery['progress'] : undefined })}>
          <option value="">All</option>
          {riskRegisterProgressValues.map((progress) => <option key={progress} value={progress}>{riskRegisterProgressLabels[progress]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Decision review
        <select aria-label="Decision review" className={selectClassName} disabled={disabled} value={query.decisionReview ?? ''} onChange={(event) => onChange({ decisionReview: event.target.value ? event.target.value as RiskRegisterQuery['decisionReview'] : undefined })}>
          <option value="">All</option>
          {riskRegisterDecisionReviewFilters.map((review) => <option key={review} value={review}>{riskRegisterDecisionReviewLabels[review]}</option>)}
        </select>
      </label>
      <PositionFilter axis="likelihood" disabled={disabled} filter="inherentLikelihood" label="Inherent likelihood" onChange={onChange} query={query} scale={pickerOptions.scale} />
      <PositionFilter axis="consequence" disabled={disabled} filter="inherentConsequence" label="Inherent consequence" onChange={onChange} query={query} scale={pickerOptions.scale} />
      <PositionFilter axis="likelihood" disabled={disabled} filter="residualLikelihood" label="Residual likelihood" onChange={onChange} query={query} scale={pickerOptions.scale} />
      <PositionFilter axis="consequence" disabled={disabled} filter="residualConsequence" label="Residual consequence" onChange={onChange} query={query} scale={pickerOptions.scale} />
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Exception
        <select aria-label="Exception" className={selectClassName} disabled={disabled} value={query.exception ?? ''} onChange={(event) => onChange({ exception: event.target.value ? event.target.value as RiskRegisterQuery['exception'] : undefined })}>
          <option value="">All</option>
          {exceptionFilterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <fieldset className="grid gap-2 border-0 p-0">
        <legend className="text-sm font-medium text-foreground">Target date range</legend>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Target date from
          <Input className="h-11 tabular-nums" disabled={disabled} type="date" value={query.targetDateFrom ?? ''} onChange={(event) => onChange({ targetDateFrom: event.target.value || undefined })} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Target date to
          <Input className="h-11 tabular-nums" disabled={disabled} type="date" value={query.targetDateTo ?? ''} onChange={(event) => onChange({ targetDateTo: event.target.value || undefined })} />
        </label>
        <Button className="min-h-11 justify-start px-0" disabled={disabled || (!query.targetDateFrom && !query.targetDateTo)} type="button" variant="link" onClick={() => onChange({ targetDateFrom: undefined, targetDateTo: undefined })}>
          Clear target dates
        </Button>
      </fieldset>
    </div>
  );
}

/** The fields for next/dynamic loaders. */
const moreFilters = { MoreFilterFields };
export default moreFilters;
