'use client';

import { useSyncExternalStore, type RefObject } from 'react';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/*
 * The risk table's `Keyboard shortcuts` dialog (18-UI-SPEC §2.5; D-17; X-7), 480px wide, loaded on demand by the toolbar's
 * `Keyboard shortcuts` and `?` in the grid (E-1, E-6). It lists §2.5's keymap as a table with a row header per key, in
 * the contract's words; on Apple devices `⌘` replaces `Ctrl`. The keys work whatever the dialog says: it only tells.
 */

/** §2.5's rows: the keys, what they do while not editing, and while editing (`—` where they do nothing). */
export const KEYMAP_ROWS: readonly (readonly [keys: string, notEditing: string, editing: string])[] = [
  ['Arrows', 'Move one cell', 'Move the caret, or the editor’s list'],
  ['Home, End', 'First or last cell of the row', 'Caret to start or end'],
  ['Ctrl+Home, Ctrl+End', 'First or last cell of the grid', '—'],
  ['Page Up, Page Down', 'Up or down by the visible rows', '—'],
  ['Enter, F2', 'Edit; on Risk number, open the detail sheet; on a header, sort', 'Enter commits and moves down (in long text, Shift+Enter is a line break)'],
  ['Any printable character', 'Edit, replacing the value with what is typed', '—'],
  ['Escape', 'Clear the range to the active cell', 'Cancel the edit, keeping the old value'],
  ['Tab, Shift+Tab', 'Leave the grid (APG)', 'Commit and move right or left'],
  ['Ctrl+Enter', '—', 'Commit and fill every selected editable cell of that column'],
  ['Shift+Arrow, Shift+click', 'Extend the range', '—'],
  ['Shift+Space, Ctrl+Space, Ctrl+A', 'Select the row, the column, everything', '—'],
  ['Ctrl+C, Ctrl+X, Ctrl+V', 'Copy, cut, paste', 'Native text editing'],
  ['Delete, Backspace', 'Clear the editable cells in the range', 'Native'],
  ['Ctrl+Z, Ctrl+Y (and Ctrl+Shift+Z)', 'Undo, redo', 'Native inside the editor'],
  ['Ctrl+S', 'Save changes (in the grid and the bar only)', 'Commit, then save'],
  ['Shift+F10, the context-menu key, right-click', 'The cell menu', '—'],
  ['Alt+ArrowDown on a header', 'The column menu', '—'],
  ['?', 'The Keyboard shortcuts dialog', '—'],
];

const appleQuery = /Mac|iPhone|iPad|iPod/i;
const subscribe = () => () => undefined;
/** X-7: `⌘` on Apple devices, `Ctrl` everywhere else; the server and the first render read `Ctrl`. */
function useModifier(): '⌘' | 'Ctrl' {
  return useSyncExternalStore(subscribe, () => (appleQuery.test(navigator.userAgent) ? '⌘' : 'Ctrl'), () => 'Ctrl');
}

/** A row's keys with the platform's modifier. */
export function keysFor(keys: string, modifier: '⌘' | 'Ctrl'): string {
  return modifier === 'Ctrl' ? keys : keys.replace(/\bCtrl\b/g, modifier);
}

export function KeyboardShortcutsDialog({ open, onOpenChange, returnFocusTo }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The control that opened it (the toolbar's pill, or the grid's active cell), which takes focus back on close. */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  const modifier = useModifier();
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        // The table is the dialog's whole content, named by its title, so it takes no separate description.
        aria-describedby={undefined}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-[480px]"
        data-slot="keyboard-shortcuts-dialog"
        onCloseAutoFocus={(event) => {
          if (!returnFocusTo.current) return;
          event.preventDefault();
          returnFocusTo.current.focus();
        }}
      >
        <DialogTitle className="text-heading-sm text-foreground">Keyboard shortcuts</DialogTitle>
        <div className="min-h-0 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Keys</TableHead>
                <TableHead scope="col">Not editing</TableHead>
                <TableHead scope="col">Editing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {KEYMAP_ROWS.map(([keys, notEditing, editing]) => (
                <TableRow key={keys}>
                  <TableHead className="whitespace-normal align-top font-mono text-xs" scope="row">{keysFor(keys, modifier)}</TableHead>
                  <TableCell className="whitespace-normal align-top text-sm">{notEditing}</TableCell>
                  <TableCell className="whitespace-normal align-top text-sm">{editing}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
