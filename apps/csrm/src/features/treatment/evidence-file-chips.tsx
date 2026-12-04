'use client';

import { Paperclip, X } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';

import { Button } from '@/components/ui/button';
import { ATTACHMENT_ACCEPT, chosenFileType, composerChips, fileFieldHint, filesCopy, type QueueRow } from '@/features/attachments/attachments-domain';
import { chipIconButtonClassName, FileChip } from '@/features/attachments/file-chip';
import { FileField } from '@/features/attachments/file-field';
import { noteFilesCopy } from '@/features/request-notes/notes-domain';

/*
 * 20-review WT-11 (20-UI-SPEC §3.4, §4.2; 20-17's recorded decisions; X-19 to X-21): evidence files chosen to go with a
 * progress note (14 §4.1's `Attach files` and chips) or with a completion (`Evidence files (optional)`, X-19 inline, sent
 * after the completion in X-20's queue). Each chosen file is checked in the browser as 14's composer checks it, against
 * the room the risk has left; a refused one stays as a chip with its reason and is never sent. Loaded on demand by the
 * progress notes and the completion form; Strapi screens and decides every file.
 */
export type EvidenceChip = QueueRow;

/* Family N's file sentences read `evidence` where they say `this request’s files`, as the evidence actions' do. */
const asEvidence = (message: string | undefined): string | undefined => message?.replaceAll('this request’s files', 'evidence');

function choose(files: readonly File[], chips: readonly EvidenceChip[], remaining: number): EvidenceChip[] {
  return [...chips, ...composerChips(files, chips, remaining).map((row) => (row.message === undefined ? row : { ...row, message: asEvidence(row.message) as string }))];
}

/** A chip's state while its file is sent after the completion (X-20's words); a chosen one offers its Remove. */
function stageLine(chip: EvidenceChip): string | null {
  if (chip.stage === 'refused' || chip.stage === 'failed') return `${noteFilesCopy.notAdded} ${chip.message ?? ''}`.trim();
  if (chip.stage === 'waiting') return filesCopy.waiting;
  if (chip.stage === 'adding') return filesCopy.adding;
  if (chip.stage === 'added') return filesCopy.added;
  return null;
}

function Chips({ chips, disabled, label, onChange }: { chips: readonly EvidenceChip[]; disabled: boolean; label: string; onChange: (chips: EvidenceChip[]) => void }) {
  if (chips.length === 0) return null;
  return (
    /* 14 §4.1 (X-21): chips wrap in rows from 768px and stack at full width below. */
    <ul aria-label={label} className="grid gap-2 md:flex md:flex-wrap">
      {chips.map((chip) => {
        const line = stageLine(chip);
        const removable = !disabled && (chip.stage === 'chosen' || chip.stage === 'refused');
        return (
          <li className="grid min-w-0 gap-1" key={chip.key}>
            <FileChip name={chip.file.name} size={chip.file.size} type={chosenFileType(chip.file.name)}>
              {removable ? (
                <Button aria-label={noteFilesCopy.removeChip(chip.file.name)} className={chipIconButtonClassName} onClick={() => onChange(chips.filter((other) => other.key !== chip.key))} size="icon-xs" type="button" variant="ghost">
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </FileChip>
            {line ? <p className="text-xs text-foreground [overflow-wrap:anywhere]">{line}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** §3.4 (14 §4.1; UI-D8): `Attach files` before `Add note`, the chips and their hint, for a note the viewer is writing. */
export function NoteFiles({ chips, disabled = false, onChange, remaining }: { chips: readonly EvidenceChip[]; disabled?: boolean; onChange: (chips: EvidenceChip[]) => void; remaining: number }) {
  const input = useRef<HTMLInputElement>(null);
  function chosen(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    /* The same file can be chosen again once it has been handled. */
    event.currentTarget.value = '';
    if (files.length > 0) onChange(choose(files, chips, remaining));
  }
  return (
    <div className="grid gap-2" data-slot="note-files">
      <Chips chips={chips} disabled={disabled} label={noteFilesCopy.chipsName} onChange={onChange} />
      {chips.length > 0 ? <p className="text-xs text-foreground-secondary">{noteFilesCopy.hint}</p> : null}
      <div>
        {/* The hidden input is reached only through the button (2.1.1). */}
        <Button className="max-md:min-h-11 max-md:w-full" disabled={disabled} onClick={() => input.current?.click()} size="sm" type="button" variant="outline">
          <Paperclip aria-hidden="true" />
          {noteFilesCopy.attachFiles}
        </Button>
        <input accept={ATTACHMENT_ACCEPT} aria-hidden="true" className="sr-only" multiple onChange={chosen} ref={input} tabIndex={-1} type="file" />
      </div>
    </div>
  );
}

/** §4.2: `Evidence files (optional)`, X-19 inline; the chosen files wait as chips and show X-20's state once sent. */
export function CompletionEvidenceFiles({ chips, disabled = false, onChange, remaining }: { chips: readonly EvidenceChip[]; disabled?: boolean; onChange: (chips: EvidenceChip[]) => void; remaining: number }) {
  return (
    <div className="grid gap-2" data-slot="completion-evidence-files">
      <FileField disabled={disabled} hint={fileFieldHint(remaining)} label="Evidence files (optional)" onFiles={(files) => onChange(choose(files, chips, remaining))} />
      <Chips chips={chips} disabled={disabled} label={filesCopy.queueName} onChange={onChange} />
    </div>
  );
}
