'use client';

import { SlidersHorizontal } from 'lucide-react';
import dynamic from 'next/dynamic';
import { type FormEvent, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  riskRegisterRatingFilterLabel,
  riskRegisterRatingFilterValues,
  riskRegisterTreatmentStatusFilterValues,
} from './risk-domain';
import type { RiskRegisterQuery } from './risk-schema';
import type { RiskRegisterMoreFilterOptions } from './risk-register-more-filters';
import type { RelationSearch } from './risk-relation-combobox';
import { treatmentStatusFilterLabel } from './risk-register-chips';

export type RiskRegisterPickerOptions = RiskRegisterMoreFilterOptions;

const selectClassName = 'block h-11 w-full rounded-md border border-input bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9';

type RiskRegisterFiltersProps = {
  activeCount: number;
  disabled: boolean;
  onChange: (changes: Partial<RiskRegisterQuery>) => void;
  pickerOptions: RiskRegisterPickerOptions;
  query: RiskRegisterQuery;
  searchRelations?: RelationSearch;
};

/*
 * 20-21 (F-B19; E-1): the further fields load on demand, when More filters or the phone sheet first opens, so the
 * register's first load carries only the core selects and the chips. A skeleton holds their place while the code loads.
 */
const MoreFilterFields = dynamic(() => import('./risk-register-more-filters').then((module) => module.MoreFilterFields), {
  ssr: false,
  loading: () => <div aria-busy="true" className="grid gap-3"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>,
});

function CoreFilterFields({ disabled, labelClassName, onChange, query }: Pick<RiskRegisterFiltersProps, 'disabled' | 'onChange' | 'query'> & {
  /** Extra label classes: the desktop row keeps each label on one line. */
  labelClassName?: string;
}) {
  const labelClass = cn('grid gap-1.5 text-sm font-medium text-foreground', labelClassName);
  return (
    <>
      <label className={labelClass}>
        Treatment status
        <select aria-label="Treatment status" className={selectClassName} disabled={disabled} value={query.treatmentStatus ?? ''} onChange={(event) => onChange({ treatmentStatus: event.target.value ? event.target.value as RiskRegisterQuery['treatmentStatus'] : undefined })}>
          <option value="">All</option>
          {riskRegisterTreatmentStatusFilterValues.map((status) => <option key={status} value={status}>{treatmentStatusFilterLabel(status)}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        Inherent rating
        <select aria-label="Inherent rating" className={selectClassName} disabled={disabled} value={query.inherentRating ?? ''} onChange={(event) => onChange({ inherentRating: event.target.value ? event.target.value as RiskRegisterQuery['inherentRating'] : undefined })}>
          <option value="">All</option>
          {riskRegisterRatingFilterValues.map((rating) => <option key={rating} value={rating}>{riskRegisterRatingFilterLabel(rating)}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        Residual rating
        <select aria-label="Residual rating" className={selectClassName} disabled={disabled} value={query.residualRating ?? ''} onChange={(event) => onChange({ residualRating: event.target.value ? event.target.value as RiskRegisterQuery['residualRating'] : undefined })}>
          <option value="">All</option>
          {riskRegisterRatingFilterValues.map((rating) => <option key={rating} value={rating}>{riskRegisterRatingFilterLabel(rating)}</option>)}
        </select>
      </label>
    </>
  );
}

export function RiskRegisterFilters({ activeCount, disabled, onChange, pickerOptions, query, searchRelations }: RiskRegisterFiltersProps) {
  const moreFiltersTitleId = useId();
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    onChange({ q: typeof value === 'string' ? value.trim() : '' });
  };

  return (
    // The filter controls do not print; the table's chips and result count carry the active filters (X-4).
    <div className="space-y-3" data-print="hidden">
      {/*
        The sidebar makes the content narrower at lg than at md, so from md to lg the search form
        takes the whole first row and the three selects share the next; from xl the four sit in one
        row with the search in the widest track (UI-SPEC section 4.1). Labels never wrap.
      */}
      <div className="hidden gap-3 md:grid md:grid-cols-3 xl:grid-cols-[2fr_1fr_1fr_1fr]">
        <form className="flex gap-2 md:col-span-3 xl:col-span-1" role="search" onSubmit={submitSearch}>
          <label className="grid flex-1 gap-1.5 whitespace-nowrap text-sm font-medium text-foreground">
            Search Risks
            {/* Block, so the nowrap label text cannot pull the input onto its line and under the button. */}
            <Input aria-label="Search Risks" className="block h-9" defaultValue={query.q} disabled={disabled} key={query.q} name="q" type="search" />
          </label>
          <Button className="self-end" disabled={disabled} type="submit">Search Risks</Button>
        </form>
        <CoreFilterFields disabled={disabled} labelClassName="whitespace-nowrap" onChange={onChange} query={query} />
      </div>

      <div className="flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild><Button className="hidden md:inline-flex" disabled={disabled} type="button" variant="outline"><SlidersHorizontal aria-hidden="true" />More filters</Button></PopoverTrigger>
          {/* More filters takes focus into its fields, so it is a dialog, named by its title. */}
          <PopoverContent align="start" aria-labelledby={moreFiltersTitleId} className="max-h-[var(--radix-popover-content-available-height)] w-80 overflow-y-auto">
            <PopoverTitle className="mb-3" id={moreFiltersTitleId}>More filters</PopoverTitle>
            <MoreFilterFields disabled={disabled} onChange={onChange} pickerOptions={pickerOptions} query={query} searchRelations={searchRelations} />
          </PopoverContent>
        </Popover>
        <Sheet>
          <SheetTrigger asChild><Button className="md:hidden" disabled={disabled} type="button" variant="outline"><SlidersHorizontal aria-hidden="true" />Filters ({activeCount})</Button></SheetTrigger>
          <SheetContent className="w-full overflow-y-auto sm:max-w-md" side="right">
            <SheetHeader><SheetTitle>Risk register filters</SheetTitle><SheetDescription>Search and filter Risks.</SheetDescription></SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <form className="grid gap-2" role="search" onSubmit={submitSearch}>
                <label className="grid gap-1.5 text-sm font-medium text-foreground">Search Risks<Input aria-label="Search Risks" defaultValue={query.q} disabled={disabled} key={query.q} name="q" type="search" /></label>
                <Button className="w-full" disabled={disabled} type="submit">Search Risks</Button>
              </form>
              <CoreFilterFields disabled={disabled} onChange={onChange} query={query} />
              <MoreFilterFields disabled={disabled} onChange={onChange} pickerOptions={pickerOptions} query={query} searchRelations={searchRelations} />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
