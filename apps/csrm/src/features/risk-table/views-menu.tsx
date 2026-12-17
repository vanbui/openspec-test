'use client';

/*
 * The views menu (18-UI-SPEC §5.2; D-09; X-59): `View: {name}`, an outline pill with `ChevronDown`, then the neutral tag
 * `Modified` while the working columns, sort or filters differ from the view. Its menu groups `Built-in`, `Your views`
 * (`Share2` after shared ones) and `Shared by analysts` (each owner's name in the caption size), then the actions where
 * they apply: `Update view`, `Save as new view`, `Reset view`, `Rename view`, `Share with analysts` or `Stop sharing` and
 * `Delete view`, the owner's own only. A shared view of someone else's offers `Save as new view` only (T-18-30).
 *
 * It loads on demand (next/dynamic, E-1, E-6): the grid's first load carries only the pill's placeholder. Every write goes
 * through the saved views' Server Actions and the typed API layer; Strapi decides who may change a view, and a refusal
 * reads X4 (`lib/api/risk-table-refusal-copy.ts`). Deleting applies at once with an Undo that saves the view again (§13).
 */

import { BookmarkPlus, ChevronDown, Share2 } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { successToast } from '@/components/ui/success-toast';
import { Switch } from '@/components/ui/switch';
import { toastAction } from '@/components/ui/toast-action';
import { savedViewRefusal } from '@/lib/api/risk-table-refusal-copy';
import { createSavedViewAction, deleteSavedViewAction, updateSavedViewAction, type SavedViewActionFailure } from '@/features/saved-views/saved-views-actions';
import {
  BUILT_IN_VIEWS,
  canonicalRiskTableViewDefinition,
  parseRiskTableViewDefinition,
  RISK_TABLE_VIEW_KEY,
  savedViewSummary,
  STANDARD_VIEW_ID,
  type ResolvedView,
  type RiskTableViewDefinition,
  type SavedViewSummary,
} from './risk-table-view';

/** 18-10's bound: a person keeps at most 50 views of a table, so `Save as new view` is not offered past it. */
const OWN_VIEW_LIMIT = 50;

export type ViewsMenuProps = {
  views: readonly SavedViewSummary[];
  onViewsChange: (update: (views: readonly SavedViewSummary[]) => readonly SavedViewSummary[]) => void;
  /** The view the table shows and the working definition over it. */
  current: ResolvedView;
  definition: RiskTableViewDefinition;
  modified: boolean;
  offeredKeys: readonly string[];
  /** Shows a view: its own definition, or with `keep` the working one (after `Update view`, `Rename view`, sharing). */
  onSelect: (view: ResolvedView, options?: { keep?: boolean }) => void;
  onReset: () => void;
  /** Opens the menu on mount: the analyst pressed the pill before its code had loaded (on demand, E-1, E-6). */
  defaultOpen?: boolean;
  /** Phase 20 (20-21; D-23): the saved views' key and built-in views, Standard first; the risk table's by default. */
  viewKey?: typeof RISK_TABLE_VIEW_KEY | 'risk-register';
  builtIns?: readonly { readonly id: string; readonly name: string; readonly definition: RiskTableViewDefinition }[];
};

function resolvedOf(view: SavedViewSummary, definition: RiskTableViewDefinition): ResolvedView {
  return { id: view.id, name: view.name, builtIn: false, definition, saved: view };
}

const foldName = (name: string) => name.trim().normalize('NFC').toLowerCase();

type Dialogue = { kind: 'save-as' | 'rename'; name: string; share: boolean; error: string | null; pending: boolean };

export function ViewsMenu({ views, onViewsChange, current, definition, modified, offeredKeys, onSelect, onReset, defaultOpen = false, viewKey = RISK_TABLE_VIEW_KEY, builtIns = Object.values(BUILT_IN_VIEWS) }: ViewsMenuProps) {
  const standard = () => standardView(offeredKeys, builtIns[0]);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const nameId = useId();
  const errorId = useId();
  const own = views.filter((view) => view.mine);
  const shared = views.filter((view) => !view.mine && view.visibility === 'analysts');
  const saved = current.saved;
  const mine = saved?.mine === true;

  /* X4's not-found: the view is gone, so it leaves the list and the table shows Standard. */
  const refused = (failure: SavedViewActionFailure, viewId: string | null) => {
    if (failure.status === 404 && viewId) {
      onViewsChange((list) => list.filter((view) => view.id !== viewId));
      if (current.id === viewId) onSelect(standard());
    }
    toast.error(failure.message);
  };

  const select = (id: string) => {
    if (id.startsWith('builtin:')) {
      const view = builtIns.find((candidate) => candidate.id === id);
      const parsed = view ? parseRiskTableViewDefinition(view.definition, offeredKeys) : null;
      if (view && parsed) onSelect({ id: view.id, name: view.name, builtIn: true, definition: parsed, saved: null });
      return;
    }
    const view = views.find((candidate) => candidate.id === id);
    if (!view) return;
    if (!view.definition) {
      refused({ ok: false, status: 404, message: savedViewRefusal({ case: 'not-found' }).body }, null);
      onSelect(standard());
      return;
    }
    onSelect(resolvedOf(view, view.definition));
  };

  const update = async (changes: { name?: string; visibility?: 'personal' | 'analysts'; definition?: RiskTableViewDefinition }) => {
    if (!saved) return null;
    const result = await updateSavedViewAction({
      viewId: saved.id,
      changes: { ...changes, ...(changes.definition ? { definition: canonicalRiskTableViewDefinition(changes.definition) } : {}) },
      context: { ownerName: saved.owner.displayName },
    });
    if (!result.ok) {
      refused(result, saved.id);
      return result;
    }
    const next = savedViewSummary(result.data, offeredKeys);
    onViewsChange((list) => list.map((view) => (view.id === next.id ? next : view)));
    if (next.definition) onSelect(resolvedOf(next, next.definition), { keep: !changes.definition });
    return result;
  };

  const openDialogue = (kind: Dialogue['kind']) => setDialogue({
    kind,
    name: kind === 'rename' ? saved?.name ?? '' : '',
    share: false,
    error: null,
    pending: false,
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialogue || dialogue.pending) return;
    const name = dialogue.name.trim();
    if (name === '') return;
    const clash = own.some((view) => view.id !== (dialogue.kind === 'rename' ? saved?.id : null) && foldName(view.name) === foldName(name));
    if (clash) {
      setDialogue({ ...dialogue, error: savedViewRefusal({ case: 'name-taken', name }).body });
      return;
    }
    setDialogue({ ...dialogue, pending: true, error: null });
    if (dialogue.kind === 'rename') {
      const result = await update({ name });
      if (result && !result.ok) setDialogue((open) => (open ? { ...open, pending: false, error: result.reason === 'SAVED_VIEW_NAME_TAKEN' ? result.message : null } : open));
      else setDialogue(null);
      return;
    }
    const result = await createSavedViewAction({
      viewKey,
      name,
      visibility: dialogue.share ? 'analysts' : 'personal',
      definition: canonicalRiskTableViewDefinition(definition),
    });
    if (!result.ok) {
      if (result.reason === 'SAVED_VIEW_NAME_TAKEN') setDialogue((open) => (open ? { ...open, pending: false, error: result.message } : open));
      else {
        setDialogue((open) => (open ? { ...open, pending: false } : open));
        toast.error(result.message);
      }
      return;
    }
    const created = savedViewSummary(result.data, offeredKeys);
    onViewsChange((list) => [...list, created]);
    setDialogue(null);
    onSelect(resolvedOf(created, created.definition ?? definition));
  };

  /* `Delete view` (§5.2): at once, with the toast `Deleted view “{name}”.` and `Undo`, which saves it again (§13). */
  const remove = async () => {
    if (!saved || !mine) return;
    const result = await deleteSavedViewAction({ viewId: saved.id, context: { ownerName: saved.owner.displayName } });
    if (!result.ok) {
      refused(result, saved.id);
      return;
    }
    const gone = saved;
    const goneDefinition = current.definition;
    onViewsChange((list) => list.filter((view) => view.id !== gone.id));
    onSelect(standard());
    successToast(`Deleted view “${gone.name}”.`, {
      action: toastAction('Undo', () => {
        void createSavedViewAction({ viewKey, name: gone.name, visibility: gone.visibility, definition: canonicalRiskTableViewDefinition(goneDefinition) }).then((again) => {
          if (!again.ok) {
            toast.error(again.message);
            return;
          }
          const restored = savedViewSummary(again.data, offeredKeys);
          onViewsChange((list) => [...list, restored]);
        }, () => {
          /* WR-19: a send that fails in transport says X4's retryable line, as a save's does. */
          toast.error(savedViewRefusal({ case: 'network' }).body);
        });
      }),
    });
  };

  const dialogueTitle = dialogue?.kind === 'rename' ? 'Rename view' : 'Save as new view';
  /* WR-10 (WCAG 2.4.3): the dialogs open from menu items, so no trigger takes focus back; the views pill does. */
  const pill = useRef<HTMLButtonElement>(null);

  return (
    <span className="inline-flex items-center gap-2 max-md:hidden" data-slot="risk-table-views">
      <DropdownMenu defaultOpen={defaultOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button className="rounded-full" ref={pill} size="sm" type="button" variant="outline">
            View: {current.name}
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" aria-label={`View: ${current.name}`} className="max-h-[70dvh] w-72 overflow-y-auto">
          <DropdownMenuRadioGroup onValueChange={select} value={current.id}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Built-in</DropdownMenuLabel>
              {builtIns.map((view) => (
                <DropdownMenuRadioItem key={view.id} value={view.id}>{view.name}</DropdownMenuRadioItem>
              ))}
            </DropdownMenuGroup>
            {own.length > 0 ? (
              <DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Your views</DropdownMenuLabel>
                {own.map((view) => (
                  <DropdownMenuRadioItem key={view.id} value={view.id}>
                    <span className="truncate">{view.name}</span>
                    {view.visibility === 'analysts' ? <Share2 aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" data-slot="risk-table-view-shared" /> : null}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
            ) : null}
            {shared.length > 0 ? (
              <DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Shared by analysts</DropdownMenuLabel>
                {shared.map((view) => (
                  <DropdownMenuRadioItem key={view.id} value={view.id}>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{view.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{view.owner.displayName}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
            ) : null}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {mine && modified ? <DropdownMenuItem onSelect={() => void update({ definition })}>Update view</DropdownMenuItem> : null}
          {own.length < OWN_VIEW_LIMIT ? (
            <DropdownMenuItem onSelect={() => openDialogue('save-as')}>
              <BookmarkPlus aria-hidden="true" />
              Save as new view
            </DropdownMenuItem>
          ) : null}
          {modified ? <DropdownMenuItem onSelect={onReset}>Reset view</DropdownMenuItem> : null}
          {mine ? <DropdownMenuItem onSelect={() => openDialogue('rename')}>Rename view</DropdownMenuItem> : null}
          {mine ? (
            <DropdownMenuItem onSelect={() => void update({ visibility: saved?.visibility === 'analysts' ? 'personal' : 'analysts' })}>
              {saved?.visibility === 'analysts' ? 'Stop sharing' : 'Share with analysts'}
            </DropdownMenuItem>
          ) : null}
          {mine ? <DropdownMenuItem onSelect={() => void remove()}>Delete view</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {modified ? <Badge data-slot="risk-table-view-modified" variant="secondary">Modified</Badge> : null}
      <Dialog onOpenChange={(open) => (open ? undefined : setDialogue(null))} open={dialogue !== null}>
        <DialogContent onCloseAutoFocus={(event) => { event.preventDefault(); pill.current?.focus(); }}>
          <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
            <DialogHeader>
              <DialogTitle>{dialogueTitle}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor={nameId}>View name</Label>
              <Input
                aria-describedby={dialogue?.error ? errorId : undefined}
                aria-invalid={dialogue?.error ? true : undefined}
                autoComplete="off"
                id={nameId}
                maxLength={80}
                onChange={(event) => setDialogue((open) => (open ? { ...open, name: event.target.value, error: null } : open))}
                required
                value={dialogue?.name ?? ''}
              />
              {dialogue?.error ? <p className="text-sm text-destructive" id={errorId}>{dialogue.error}</p> : null}
            </div>
            {dialogue?.kind === 'save-as' ? (
              <div className="flex items-center gap-3">
                <Switch
                  checked={dialogue.share}
                  id={`${nameId}-share`}
                  onCheckedChange={(share) => setDialogue((open) => (open ? { ...open, share } : open))}
                />
                <Label htmlFor={`${nameId}-share`}>Share with analysts</Label>
              </div>
            ) : null}
            <DialogFooter>
              <Button disabled={!dialogue || dialogue.pending || dialogue.name.trim() === ''} type="submit">Save view</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </span>
  );
}

/** Standard, read against the offered columns (X4's fallback). */
export function standardView(offeredKeys: readonly string[], view: { readonly id: string; readonly name: string; readonly definition: RiskTableViewDefinition } = BUILT_IN_VIEWS.standard): ResolvedView {
  return { id: view.id ?? STANDARD_VIEW_ID, name: view.name, builtIn: true, definition: parseRiskTableViewDefinition(view.definition, offeredKeys) ?? view.definition, saved: null };
}

/** The menu for next/dynamic loaders. */
const viewsMenu = { ViewsMenu };
export default viewsMenu;
