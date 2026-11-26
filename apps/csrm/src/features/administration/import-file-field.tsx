/*
 * The X-19 file field and S2's refusal lines (19-UI-SPEC §5.4), shared by both import flows: the Administration import
 * and the assessment's risk import (18-19). Presentational, with no directive and no zod, so either client flow renders
 * it without the other's rules.
 */

import { Upload } from 'lucide-react';
import { useId, useState, type DragEvent, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { IMPORT_FILE_EXTENSIONS } from './csv-client-parser';
import { IMPORT_FILE_HINT } from './import-flow-copy';
import type { ImportFileRefusalCopy } from './import-refusal-copy';

/**
 * The X-19 file field for one file (19-UI-SPEC §5.4): a labelled, visually hidden file input that `Choose file` opens, in
 * a dashed drop region whose drag line shows from 768px. Dragging is never required (2.5.7).
 */
export function ImportFileField({ disabled, describedBy, onFile, inputRef }: {
  disabled: boolean;
  describedBy?: string;
  onFile: (file: File) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const labelId = `${inputId}-label`;
  const [dragging, setDragging] = useState(false);
  const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  const described = describedBy ? `${hintId} ${describedBy}` : hintId;
  return (
    // UI-12: the control a person reaches is `Choose file`, so the field is a group its label names (WCAG 1.3.1, 2.5.3).
    <div aria-labelledby={labelId} className="grid gap-2" role="group">
      <label className="text-sm font-medium text-foreground" htmlFor={inputId} id={labelId}>File to import</label>
      <div
        className={`flex flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface p-4 text-sm transition-colors duration-(--duration-micro) ease-standard md:flex-row md:justify-center md:p-6 ${dragging ? 'border-solid border-foreground bg-surface-hover' : ''}`}
        data-drag-active={dragging ? 'true' : 'false'}
        data-file-drop=""
        onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false); }}
        onDragOver={(event) => { if (!carriesFiles(event)) return; event.preventDefault(); if (!disabled) setDragging(true); }}
        onDrop={(event) => {
          if (!carriesFiles(event)) return;
          event.preventDefault();
          setDragging(false);
          const dropped = event.dataTransfer?.files?.[0];
          if (!disabled && dropped) onFile(dropped);
        }}
      >
        <Upload aria-hidden="true" className="size-4 shrink-0 text-foreground-secondary" />
        <span className="hidden text-foreground md:inline">Drag a file here, or</span>
        <Button aria-describedby={described} className="max-md:min-h-11 max-md:w-full" disabled={disabled} onClick={() => inputRef.current?.click()} size="sm" type="button" variant="outline">
          Choose file
        </Button>
        <input
          accept={IMPORT_FILE_EXTENSIONS.join(',')}
          aria-describedby={described}
          className="sr-only"
          disabled={disabled}
          id={inputId}
          onChange={(event) => {
            const chosen = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (chosen) onFile(chosen);
          }}
          ref={inputRef}
          tabIndex={-1}
          type="file"
        />
      </div>
      <p className="text-xs text-foreground-secondary tabular-nums" id={hintId}>{IMPORT_FILE_HINT}</p>
    </div>
  );
}

/** An S2 refusal's body and numbered steps. */
export function RefusalLines({ refusal }: { refusal: ImportFileRefusalCopy }) {
  return <>
    <p>{refusal.body}</p>
    {refusal.steps.length > 0 ? <ul className="mt-1 grid gap-1">{refusal.steps.map((line) => <li key={line}>{line}</li>)}</ul> : null}
  </>;
}
