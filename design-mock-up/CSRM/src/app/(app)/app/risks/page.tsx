'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ListChecks, SearchX } from 'lucide-react';
import { EmptyState, Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { ratingOrder } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { RiskMap } from '@/components/risk/risk-map';
import { RegisterFilters, type RegisterFilter } from '@/components/risk/risk-map-filters';
import { cellWords, cols, drop, keyOf, levels, posOf, type Cell, type Mode } from '@/components/risk/risk-map-layout';
import { RiskMapList, dueOf, type RegisterRow } from '@/components/risk/risk-map-list';
import { personName, residual, treatmentLabel, treatmentState } from '@/lib/domain';
import { useDB } from '@/lib/store';
import type { Level } from '@/lib/types';

export default function RegisterPage() {
  return (
    <AnalystOnly>
      <React.Suspense fallback={null}>
        <Register />
      </React.Suspense>
    </AnalystOnly>
  );
}

const views: { value: string; label: string; test: (x: RegisterRow) => boolean }[] = [
  { value: 'open', label: 'Open', test: (x) => !x.k.closureDate },
  { value: 'treating', label: 'Treating', test: (x) => x.k.decision?.action === 'TREAT' && !x.k.closureDate },
  { value: 'accepted', label: 'Accepted', test: (x) => x.k.decision?.action === 'ACCEPT' && !x.k.closureDate },
  { value: 'round', label: 'Deciding', test: (x) => x.a.stage === 'ACCEPTANCE_ROUND' },
  { value: 'closed', label: 'Closed', test: (x) => !!x.k.closureDate },
  { value: 'all', label: 'All', test: () => true },
];

const cellOptions = levels.flatMap((l) => cols.map((c) => ({ value: `${l}-${c}`, label: cellWords({ l, c }) })));

type SortKey = 'rating' | 'move' | 'due' | 'owner' | 'number';
const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'rating', label: 'Highest rating' },
  { value: 'move', label: 'Biggest move' },
  { value: 'due', label: 'Due soonest' },
  { value: 'owner', label: 'Owner' },
  { value: 'number', label: 'Number' },
];

const level = (s: string | null): Level | null => {
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? (n as Level) : null;
};

function Register() {
  const db = useDB();
  const pathname = usePathname();
  const params = useSearchParams();

  const [view, setView] = React.useState('open');
  const [query, setQuery] = React.useState('');
  const [picked, setPicked] = React.useState<Record<string, string>>({});
  const [sort, setSort] = React.useState<SortKey>('rating');
  const [mode, setMode] = React.useState<Mode>('after');
  const [every, setEvery] = React.useState(false);
  const [lit, setLit] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [mapOpen, setMapOpen] = React.useState(true);

  const rows: RegisterRow[] = React.useMemo(
    () =>
      db.risks
        .filter((k) => !k.withdrawn)
        .map((k) => ({ k, a: db.assessments.find((x) => x.id === k.assessmentId)! }))
        .filter((x) => x.a.stage !== 'DRAFTING'),
    [db],
  );

  /*
    The matrix cell and the rating live in the URL, so Home's heat map and
    rating counts can link straight to a filtered register (?l=3&c=4, ?rating=High).
    A cell chosen while looking before controls adds pos=before.
  */
  const l = level(params.get('l'));
  const c = level(params.get('c'));
  const cell = l && c ? { l, c, basis: (params.get('pos') === 'before' ? 'before' : 'after') as Mode } : null;
  const urlRating = params.get('rating') ?? '';
  const setParams = (change: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(window.location.search);
    change(p);
    const s = p.toString();
    window.history.replaceState(null, '', s ? `${pathname}?${s}` : pathname);
  };
  const setCell = (next: Cell | null, basis: Mode = mode) =>
    setParams((p) => {
      ['l', 'c', 'pos'].forEach((k) => p.delete(k));
      if (!next) return;
      p.set('l', String(next.l));
      p.set('c', String(next.c));
      if (basis === 'before') p.set('pos', 'before');
    });

  const filters: (RegisterFilter & { test: (x: RegisterRow, v: string) => boolean })[] = [
    { key: 'rating', label: 'Rating', inline: true, options: ratingOrder.map((v) => ({ value: v, label: v })), test: (x, v) => residual(x.k) === v },
    { key: 'type', label: 'Risk type', inline: true, options: db.riskTypes.map((t) => ({ value: t.id, label: t.name })), test: (x, v) => x.k.riskTypeId === v },
    { key: 'owner', label: 'Owner', inline: true, options: db.people.filter((p) => p.role === 'requestor').map((p) => ({ value: p.id, label: p.name })), test: (x, v) => x.k.ownerId === v },
    { key: 'treatment', label: 'Treatment', options: Object.entries(treatmentLabel).map(([value, label]) => ({ value, label })), test: (x, v) => treatmentState(x.k) === v },
    { key: 'system', label: 'System', options: db.systems.map((s) => ({ value: s.id, label: s.name })), test: (x, v) => x.k.systemId === v },
    {
      key: 'cell',
      label: 'Matrix cell',
      options: cellOptions,
      chip: (v) => `Cell: ${cellOptions.find((o) => o.value === v)?.label ?? v}, ${cell?.basis === 'before' ? 'before' : 'after'} controls`,
      /* Applied to the list only (below), so the map keeps every mark in view */
      test: () => true,
    },
  ];
  const values: Record<string, string> = { ...picked, rating: ratingOrder.some((r) => r === urlRating) ? urlRating : '', cell: cell ? keyOf(cell) : '' };
  const setValue = (key: string, v: string) => {
    if (key === 'rating') setParams((p) => (v ? p.set('rating', v) : p.delete('rating')));
    else if (key === 'cell') setCell(v ? { l: Number(v[0]) as Level, c: Number(v[2]) as Level } : null);
    else setPicked((s) => ({ ...s, [key]: v }));
  };
  const clear = () => {
    setPicked({});
    setQuery('');
    setParams((p) => ['l', 'c', 'pos', 'rating'].forEach((k) => p.delete(k)));
  };

  /* View, search and filters narrow the map and the list together */
  const inView = rows.filter(views.find((v) => v.value === view)!.test);
  const q = query.trim().toLowerCase();
  const scope = inView.filter(
    (x) =>
      (!q || `${x.k.title} ${x.k.number} ${x.a.number} ${personName(db, x.k.ownerId)}`.toLowerCase().includes(q)) &&
      filters.every((f) => !values[f.key] || f.test(x, values[f.key])),
  );
  /* The chosen cell narrows the list only; on the map its marks stay bright */
  const inCell = cell ? new Set(scope.filter((x) => keyOf(posOf(x.k, cell.basis)) === keyOf(cell)).map((x) => x.k.id)) : null;
  const order = (x: RegisterRow) => ratingOrder.indexOf(residual(x.k)) * 100 + x.k.residualL * x.k.residualC;
  const byNumber = (a: RegisterRow, b: RegisterRow) => a.k.number.localeCompare(b.k.number);
  const sorters: Record<SortKey, (a: RegisterRow, b: RegisterRow) => number> = {
    rating: (a, b) => order(b) - order(a) || byNumber(a, b),
    move: (a, b) => drop(b.k) - drop(a.k) || order(b) - order(a) || byNumber(a, b),
    due: (a, b) => (dueOf(a.k) ?? '9').localeCompare(dueOf(b.k) ?? '9') || byNumber(a, b),
    owner: (a, b) => personName(db, a.k.ownerId).localeCompare(personName(db, b.k.ownerId)) || byNumber(a, b),
    number: byNumber,
  };
  const listed = (inCell ? scope.filter((x) => inCell.has(x.k.id)) : scope).sort(sorters[sort]);

  const anyActive = q !== '' || filters.some((f) => values[f.key]);
  const sel = selected && scope.some((x) => x.k.id === selected) ? selected : null;
  const select = (id: string | null) => {
    setSelected(id);
    /* Choosing a mark outside the filtered cell lets go of the cell */
    if (id && inCell && !inCell.has(id)) setCell(null);
  };
  const selRow = sel ? scope.find((x) => x.k.id === sel) : undefined;

  return (
    <Page>
      <PageHeader eyebrow="Oversight" title="Risk register" description="Every risk past drafting, placed by likelihood and consequence before and after controls." />

      <RegisterFilters
        views={views.map((v) => ({ value: v.value, label: v.label, count: rows.filter(v.test).length }))}
        view={view}
        onView={setView}
        query={query}
        onQuery={setQuery}
        filters={filters}
        values={values}
        onValue={setValue}
        onClear={clear}
        matches={listed.length}
      />

      <p className="sr-only" aria-live="polite">
        {selRow ? `${selRow.k.number} selected. Its preview is open in the list.` : ''}
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[clamp(22rem,44%,34rem)_minmax(0,1fr)] lg:items-start lg:gap-6 xl:gap-8">
        <RiskMap
          risks={scope.map((x) => x.k)}
          mode={mode}
          onModeChange={setMode}
          every={every}
          onEveryChange={setEvery}
          lit={lit}
          onLit={setLit}
          selected={sel}
          onSelect={select}
          cell={cell}
          onCell={setCell}
          inCell={inCell}
          open={mapOpen}
          onOpenChange={setMapOpen}
          className="lg:sticky lg:top-[4.5rem]"
        />

        <section id="risk-list" aria-labelledby="risk-list-title" tabIndex={-1} className="min-w-0 scroll-mt-20 focus:outline-none">
          <h2 id="risk-list-title" className="sr-only">
            Risks
          </h2>
          <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-xs text-muted" aria-live="polite">
              <span className="tabular">{listed.length.toLocaleString('en-AU')}</span> {listed.length === 1 ? 'risk' : 'risks'}
              {anyActive ? ` of ${inView.length.toLocaleString('en-AU')}` : ''}
            </p>
            {listed.length > 1 ? (
              <div className="flex items-center gap-2 text-xs text-muted">
                <span aria-hidden="true">Sort</span>
                <span className="w-40">
                  <Select size="sm" aria-label="Sort risks by" value={sort} onValueChange={setSort} options={sortOptions} className="rounded-full" />
                </span>
              </div>
            ) : null}
          </div>
          {listed.length ? (
            <RiskMapList db={db} rows={listed} lit={lit} onLit={setLit} selected={sel} onSelect={select} />
          ) : anyActive ? (
            <EmptyState icon={SearchX} title="No risks match these filters" body="Change or clear the filters to see more." action={<Button onClick={clear}>Clear filters</Button>} />
          ) : (
            <EmptyState icon={ListChecks} title="No risks in this view" body="Try another view." />
          )}
        </section>
      </div>
    </Page>
  );
}
