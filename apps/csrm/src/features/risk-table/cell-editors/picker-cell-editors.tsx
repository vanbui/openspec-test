'use client';

/*
 * The risk table's picker cell editors (18-UI-SPEC §2.4; D-11), loaded on demand through next/dynamic (D-27). The person
 * editor is 17-15's X-40 picker (OwnerCombobox) over 17-04's hardened people search, unchanged: two characters at least,
 * twenty matches a page, display names only, and every search logged by Strapi (G-17). It opens in a popover anchored
 * below the cell; choosing a person commits their id with their name as the cell's display value. Enter chooses and
 * moves down, Ctrl+Enter chooses and fills the selected cells of the column, and Escape leaves the cell unchanged; Tab
 * and Shift+Tab leave it unchanged and move right or left, and Ctrl+S saves the change set as it stands.
 * The record editor is X-2's record picker (RelationPicker, 10-UI-SPEC §13.1 unchanged) for Risk Type, the impacted
 * system and the impacted asset; the control editor is the same picker over the control library, and choosing a control
 * adds it to the risk as a planned mitigation control. Removing one is the detail sheet's (D-11).
 */

import { useRef, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react';

import { RelationPicker, type RelationPickerSearchResult } from '@/components/csrm/relation-picker';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { OwnerCombobox, type OwnerSearchResult } from '@/features/assessments/owner-combobox';
import { riskTypeChoiceLabel } from '@/features/lists/list-options';
import type { CellEditorProps } from './basic-cell-editors';

const keepInEditor = (event: SyntheticEvent) => event.stopPropagation();

/** No search is offered without the action; the picker then says the search is unavailable (its existing words). */
const noSearch = async (): Promise<OwnerSearchResult> => ({ ok: false, formError: 'Owner search is unavailable. Please try again later.' });

/** A picker in a popover anchored below the cell; Ctrl+Enter's chord is read before the picker chooses on Enter. */
function PickerPopover({ onCancel, children, filling }: { onCancel: CellEditorProps['onCancel']; children: ReactNode; filling: { current: boolean } }) {
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter') filling.current = event.ctrlKey || event.metaKey;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Ctrl+S: no value is chosen yet, so the picker closes and the change set saves as it stands (18-REVIEW WG-04).
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      event.stopPropagation();
      onCancel('save');
      return;
    }
    if (event.key !== 'Escape' && event.key !== 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
    // Tab and Shift+Tab move right or left with the cell unchanged: a picker holds no value until a choice (WG-15).
    if (event.key === 'Tab') onCancel(event.shiftKey ? 'left' : 'right');
    else onCancel();
  };

  return (
    <Popover open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="block h-8 w-full min-w-40" data-slot="risk-table-editor-anchor" />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-80 p-3"
        data-slot="risk-table-editor"
        onClick={keepInEditor}
        onKeyDown={onKeyDown}
        onKeyDownCapture={onKeyDownCapture}
        onMouseDown={keepInEditor}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function PersonCellEditor({ label = '', searchPeople = noSearch, onCommit, onCancel }: CellEditorProps) {
  /* Ctrl+Enter chooses as Enter does inside the picker; the chord decides whether the choice fills the column. */
  const filling = useRef(false);
  return (
    <PickerPopover filling={filling} onCancel={onCancel}>
      <OwnerCombobox
        clearable={false}
        label={label}
        onValueChange={(person) => {
          if (person) onCommit(person.documentId, filling.current ? 'fill' : 'down', person.displayName);
        }}
        searchOwners={searchPeople}
        value={null}
      />
    </PickerPopover>
  );
}

type RecordCopy = { noun: string; nounPlural: string; searchingText: string; noMatchText: string; otherGroupLabel: string; pageSize: number };

/*
 * Each field's picker words: 10-UI-SPEC §13.1's rows for the system, the asset and the control, unchanged, and its
 * `Searching {nouns}…` and `No matching {nouns}. …` forms for the Risk Type, a record term that keeps its capitals.
 */
const RECORD_COPY: Readonly<Record<string, RecordCopy>> = Object.freeze({
  riskType: { noun: 'Risk Type', nounPlural: 'Risk Types', searchingText: 'Searching Risk Types…', noMatchText: 'No matching Risk Types. Try another name.', otherGroupLabel: 'Other Risk Types', pageSize: 25 },
  informationSystemImpacted: { noun: 'system', nounPlural: 'information systems', searchingText: 'Searching information systems…', noMatchText: 'No matching information systems. Try another name.', otherGroupLabel: 'Other information systems', pageSize: 25 },
  informationAssetImpacted: { noun: 'asset', nounPlural: 'information assets', searchingText: 'Searching information assets…', noMatchText: 'No matching information assets. Try another name.', otherGroupLabel: 'Other information assets', pageSize: 25 },
  mitigationControls: { noun: 'control', nounPlural: 'controls', searchingText: 'Searching controls…', noMatchText: 'No matching controls. Try a control number, name or framework.', otherGroupLabel: 'Other controls', pageSize: 10 },
});

const noRecordSearch = async (): Promise<RelationPickerSearchResult> => ({ ok: false, formError: 'The selection service is unavailable. Please try again later.' });

/** X-2's record picker for a linked record (Risk Type, the impacted system, the impacted asset): it commits the id, named. */
export function RecordCellEditor({ activeRecordIds = [], field = '', label = '', recordSearch = noRecordSearch, selectedRecord = null, typed = false, onCommit, onCancel }: CellEditorProps) {
  const filling = useRef(false);
  const copy = RECORD_COPY[field] ?? RECORD_COPY.riskType!;
  /*
   * 22-22 (X-77): the Risk Type the cell holds is the picker's selected value, read `{name} (retired)` when the active
   * list lacks it; Clear empties the cell. A typed start opens on the search alone.
   */
  const selected = field === 'riskType' && selectedRecord && !typed
    ? { documentId: selectedRecord.documentId, name: riskTypeChoiceLabel(selectedRecord, activeRecordIds) }
    : null;
  return (
    <PickerPopover filling={filling} onCancel={onCancel}>
      <RelationPicker
        label={label}
        noMatchText={copy.noMatchText}
        noun={copy.noun}
        nounPlural={copy.nounPlural}
        onValueChange={(item) => {
          if (item) onCommit(item.documentId, filling.current ? 'fill' : 'down', item.name);
          else if (selected) onCommit('', 'down', null);
        }}
        otherGroupLabel={copy.otherGroupLabel}
        pageSize={copy.pageSize}
        search={recordSearch}
        searchingText={copy.searchingText}
        value={selected}
      />
    </PickerPopover>
  );
}

/** The control picker (D-11): X-2 over the control library; choosing adds a planned mitigation control, never removes one. */
export function ControlCellEditor(props: CellEditorProps) {
  return <RecordCellEditor {...props} field="mitigationControls" />;
}

/** The editors by kind, for the grid's next/dynamic loaders. */
const pickerCellEditors = { PersonCellEditor, RecordCellEditor, ControlCellEditor };
export default pickerCellEditors;
