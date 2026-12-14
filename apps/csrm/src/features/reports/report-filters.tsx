'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { FormEvent } from 'react';

import { nativeSelectClassName } from '@/components/csrm/native-select';
import { SuggestionField, useFilterDraft } from '@/components/csrm/suggestion-field';
import { Button } from '@/components/ui/button';
import { loadRequestListsAction, suggestRequestFieldValuesAction } from '@/features/requests/request-actions';
import { cn } from '@/lib/utils';

import { REPORT_SCOPE_TYPES, reportAssessmentTypeLabels, reportScopeChips, type ReportScopeFilters } from './report-presentation';

/*
 * Phase 20 (20-20; D-22; 20-UI-SPEC §10; X-67): the risk-exposure and throughput reports' filter row under the
 * description: `Assessment type`, and `Division` and `Business unit` as suggestion fields, with chips and `Clear
 * filters`. Each choice writes the address (keeping the period), and the page reads the report again with it; every
 * figure link then carries the active filters. Strapi narrows the report; this only writes the URL.
 */
// Phase 20 review WA-13: the shared native select (its focus ring), with the phone's 44px target.
const selectClassName = cn(nativeSelectClassName, 'block h-11 min-w-40 md:h-9');

export function ReportFilters({ filters }: { filters: ReportScopeFilters }) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();
  // Phase 20 review WA-08: the drafts follow the URL (the back button, a chip) and otherwise keep what is typed.
  const [division, setDivision] = useFilterDraft(filters.division);
  const [businessUnit, setBusinessUnit] = useFilterDraft(filters.businessUnit);

  const write = (next: ReportScopeFilters) => {
    const params = new URLSearchParams(search?.toString() ?? '');
    for (const key of ['assessmentType', 'division', 'businessUnit'] as const) {
      const value = next[key]?.trim();
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  // Phase 20 review WA-12: a value chosen from the list applies at once, as Enter or leaving the field does.
  const commitText = (chosen: { division?: string; businessUnit?: string } = {}) => {
    const next = { division: chosen.division ?? division, businessUnit: chosen.businessUnit ?? businessUnit };
    if (next.division.trim() !== (filters.division ?? '') || next.businessUnit.trim() !== (filters.businessUnit ?? '')) {
      write({ ...filters, ...next });
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); commitText(); };
  const chips = reportScopeChips(filters);

  return (
    <section aria-label="Report filters" className="space-y-3" data-print="hidden">
      <form className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Assessment type
          <select
            aria-label="Assessment type"
            className={selectClassName}
            onChange={(event) => write({ ...filters, division, businessUnit, assessmentType: (event.target.value || undefined) as ReportScopeFilters['assessmentType'] })}
            value={filters.assessmentType ?? ''}
          >
            <option value="">All</option>
            {REPORT_SCOPE_TYPES.map((type) => <option key={type} value={type}>{reportAssessmentTypeLabels[type]}</option>)}
          </select>
        </label>
        {/* 22-30 (D-19; §7.4): the Admin's lists, then values not on them; Business unit follows the committed division. */}
        <SuggestionField className="md:w-56" field="division" id="report-filter-division" label="Division" lists={{ load: loadRequestListsAction }} onBlur={() => commitText()} onChange={setDivision} onChoose={(value) => commitText({ division: value })} suggest={suggestRequestFieldValuesAction} value={division} />
        <SuggestionField className="md:w-56" field="businessUnit" id="report-filter-business-unit" label="Business unit" lists={{ load: loadRequestListsAction, division: filters.division }} onBlur={() => commitText()} onChange={setBusinessUnit} onChoose={(value) => commitText({ businessUnit: value })} suggest={suggestRequestFieldValuesAction} value={businessUnit} />
        <button className="sr-only" type="submit">Apply filters</button>
      </form>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs text-foreground" key={chip.id}>{`${chip.label}: ${chip.value}`}</span>
          ))}
          <Button
            className="max-md:min-h-11"
            onClick={() => { setDivision(''); setBusinessUnit(''); write({}); }}
            size="sm"
            type="button"
            variant="ghost"
          >
            Clear filters
          </Button>
        </div>
      ) : null}
    </section>
  );
}
