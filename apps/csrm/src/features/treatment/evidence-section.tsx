'use client';

import { LockIcon } from 'lucide-react';
import { useState, useTransition } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toastAction } from '@/components/ui/toast-action';
import { AttachmentStatusBadge } from '@/features/attachments/attachment-status-badge';
import { fileFieldHint, fileStateLine } from '@/features/attachments/attachments-domain';
import { treatmentRefusal } from '@/lib/api/treatment-refusal-copy';
import { FileField } from '@/features/attachments/file-field';
import { formatFileSize } from '@/lib/files/format-file-size';
import { saveFile } from '@/lib/files/save-file';

import { downloadEvidenceAction, setEvidenceRemovalAction } from './evidence-actions';
import type { TreatmentEvidence } from './evidence-service';
import { sendEvidenceFiles } from './evidence-uploads';
import { NotAddedFiles, type NotAddedFile } from './not-added-files';
import { evidenceFileState } from './treatment-domain';
import { partLabel } from './treatment-status-presentation';

/*
 * Phase 20 (20-17; D-18; X-19 to X-21, X-23; 20-UI-SPEC §3.5): the treatment's evidence on Phase 14's file field. The list
 * shows each file's name, size, who added it in which part, when, and the note it came with; it has no AI column, because
 * evidence never reaches the AI. Removing a file applies at once with Undo; the remover restores it. After the risk
 * closes the list is read-only. Strapi scans every file and decides every act.
 */
export function EvidenceSection({ accepting, closedLine = true, evidence: initial, remaining, riskId }: {
  evidence: readonly TreatmentEvidence[];
  riskId: string;
  /** Whether the viewer may add evidence now (the server's add-evidence act, on an open risk). */
  accepting: boolean;
  /** Whether a field the viewer may not use gives way to the lock line (default); 20-22: false for a withheld analyst (§7.5). */
  closedLine?: boolean;
  /** How many more files the risk may hold (the list's limits). */
  remaining: number;
}) {
  const [evidence, setEvidence] = useState<readonly TreatmentEvidence[]>(initial);
  const [message, setMessage] = useState<string | null>(null);
  /* WT-10 (X-20): every chosen file is sent, one at a time; each one refused is named with its reason. */
  const [refused, setRefused] = useState<readonly NotAddedFile[]>([]);
  /* WT-10: the room left follows each file added, removed or restored here. */
  const [room, setRoom] = useState(remaining);
  /*
   * WT-11: files added with a progress note or a completion reach the list when the page reads it again (each evidence
   * act revalidates the page), so a list the server serves anew replaces the one held here.
   */
  const [served, setServed] = useState(initial);
  if (served !== initial) {
    setServed(initial);
    setEvidence(initial);
    setRoom(remaining);
  }
  const [pending, startTransition] = useTransition();
  const shown = evidence.filter((file) => file.removedAt === null || file.canRestore);

  function replace(next: TreatmentEvidence) {
    setEvidence((current) => current.map((file) => (file.id === next.id ? next : file)));
  }

  function add(files: File[]) {
    setMessage(null);
    setRefused([]);
    startTransition(async () => {
      const notAdded = await sendEvidenceFiles(riskId, files, {
        onAdded: (added) => {
          setEvidence((current) => (current.some((item) => item.id === added.id) ? current : [...current, added]));
          setRoom((left) => Math.max(0, left - 1));
        },
      });
      setRefused(notAdded);
    });
  }

  function setRemoved(file: TreatmentEvidence, removed: boolean, announce: boolean) {
    setMessage(null);
    replace({ ...file, removedAt: removed ? new Date().toISOString() : null });
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof setEvidenceRemovalAction>>;
      try {
        result = await setEvidenceRemovalAction({ riskId, evidenceId: file.id, removed });
      } catch {
        /* WT-07 (§15 Y1): a removal or restore that fails on the way rolls back with the retryable sentence. */
        replace(file);
        setMessage(treatmentRefusal({}).body);
        return;
      }
      if (!result.ok) {
        replace(file);
        setMessage(result.message);
        return;
      }
      replace(result.data);
      setRoom((left) => Math.max(0, left + (removed ? 1 : -1)));
      if (removed && announce) successToast(`Removed ${file.fileName} from the evidence.`, { action: toastAction('Undo', () => setRemoved(result.data, false, false)) });
    });
  }

  function download(file: TreatmentEvidence) {
    setMessage(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof downloadEvidenceAction>>;
      try {
        result = await downloadEvidenceAction({ riskId, evidenceId: file.id });
      } catch {
        return setMessage(treatmentRefusal({}).body);
      }
      if (!result.ok) return setMessage(result.message);
      saveFile({ bytes: result.bytes, contentType: result.contentType, fileName: result.fileName });
    });
  }

  return (
    <div className="grid gap-4">
      <p className="text-body text-foreground-secondary">Files that show the treatment’s progress or completion. Each file is checked for malware before anyone can download it.</p>
      {message ? <Alert role="alert" variant="destructive"><AlertDescription>{message}</AlertDescription></Alert> : null}
      <NotAddedFiles files={refused} />
      {shown.length === 0 ? (
        accepting
          ? <div className="grid gap-1"><p className="text-body font-medium text-foreground">No evidence yet</p><p className="text-body text-foreground-secondary">Add files such as test results, change records or screenshots.</p></div>
          : <p className="text-body font-medium text-foreground">No evidence</p>
      ) : (
        <Table data-slot="evidence-list">
          <TableHeader>
            <TableRow><TableHead>Name</TableHead><TableHead>Size</TableHead><TableHead>Added by</TableHead><TableHead>Added</TableHead><TableHead>Note</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((file) => {
              const state = evidenceFileState(file);
              const line = state === 'pending' || state === 'blocked' ? fileStateLine({ state, detection: null }) : null;
              return (
                <TableRow key={file.id}>
                  <TableCell className="break-words">
                    {/* WT-10 (14 §3.4; D-18): only an active, clean file is downloaded; any other shows its state instead. */}
                    {state === 'available'
                      ? <Button className="h-auto p-0" onClick={() => download(file)} type="button" variant="link">{file.fileName}</Button>
                      : (
                        <div className="grid justify-items-start gap-1">
                          <span className="text-body text-foreground">{file.fileName}</span>
                          <AttachmentStatusBadge value={state} />
                          {line ? <p className="text-xs text-foreground-secondary">{line}</p> : null}
                        </div>
                      )}
                  </TableCell>
                  <TableCell className="tabular-nums">{formatFileSize(file.byteSize)}</TableCell>
                  <TableCell>{[file.uploadedBy?.displayName?.trim(), partLabel(file.uploaderPart)].filter(Boolean).join(' · ')}</TableCell>
                  <TableCell><LocalInstant style="date-time" value={file.uploadedAt} /></TableCell>
                  <TableCell>{file.progressNoteId ? <a className="underline" href={`#note-${file.progressNoteId}`}>Progress note</a> : 'Added directly'}</TableCell>
                  <TableCell>
                    {file.removedAt === null && file.canRemove && accepting ? <Button disabled={pending} onClick={() => setRemoved(file, true, true)} size="sm" type="button" variant="outline">Remove</Button> : null}
                    {file.removedAt !== null && file.canRestore && accepting ? <Button disabled={pending} onClick={() => setRemoved(file, false, false)} size="sm" type="button" variant="outline">Restore</Button> : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {accepting ? (
        <FileField disabled={pending} hint={fileFieldHint(room)} label="Add evidence" onFiles={add} />
      ) : closedLine ? (
        <p className="flex items-center gap-2 text-caption text-foreground-secondary"><LockIcon aria-hidden="true" className="size-4" />Evidence closed when this risk was closed. It stays here as part of the record.</p>
      ) : null}
    </div>
  );
}
