'use client';
import { useCallback, useState, type ReactNode } from 'react';
import { SharedTestPlayer, type PlayerTransport } from '@/features/tests/test-player';
import type { PlayerAdmission } from '@/features/tests/test-schema';
import { ExamImage, examImageError, type ExamImageAction } from './exam-image';
import { examScope } from './exam-schema';
import { examMessages } from './exam-messages';
import { PageHeader } from '@/components/page/page-header';
import { LiveMessage } from '@/features/shell/states';
export const examUnsavedNotice = 'Some of your last selections were not saved before time ended; only saved answers were submitted.';
export function ExamConfirmation({ unsaved = false }: { unsaved?: boolean }) {
  return <section aria-label="Submission confirmation" className="space-y-4"><PageHeader title="Test submitted" /><LiveMessage>Your answers have been submitted. You can close this page.{unsaved && <> {examUnsavedNotice}</>}</LiveMessage></section>;
}
export function ExamPlayer({ admission, content, optionContent, saveAction, submitAction, imageAction }: { admission: PlayerAdmission; content: ReactNode[]; optionContent: ReactNode[][]; imageAction: ExamImageAction; saveAction: PlayerTransport['save']; submitAction: NonNullable<PlayerTransport['submit']> }) {
  const [expired, setExpired] = useState(false);
  const onControls = useCallback((controls: { expired: boolean }) => setExpired(controls.expired), []);
  const transport: PlayerTransport = {
    save: saveAction, submit: submitAction,
    confirmation: unsaved => <ExamConfirmation unsaved={unsaved} />,
    messages: examMessages,
    boundary: children => children,
    image: (fileId, alt, report) => expired ? <p key={fileId} className="text-muted-foreground">{examImageError}</p> : <ExamImage key={fileId} fileId={fileId} alt={alt} onReady={report} load={imageAction} expiresAt={admission.linkExpiresAt} />,
  };
  return <SharedTestPlayer onControls={onControls} scope={examScope} admission={admission} content={content} optionContent={optionContent} transport={transport} />;
}
