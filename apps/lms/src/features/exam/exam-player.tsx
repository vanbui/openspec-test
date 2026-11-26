'use client';
import type { ReactNode } from 'react';
import { SharedTestPlayer, type PlayerTransport } from '@/features/tests/test-player';
import type { PlayerAdmission } from '@/features/tests/test-schema';
import { examScope } from './exam-schema';
import { examMessages } from './exam-messages';
import { PageHeader } from '@/components/page/page-header';
import { LiveMessage } from '@/features/shell/states';
export const examUnsavedNotice = 'Some of your last selections were not saved before time ended; only saved answers were submitted.';
export function ExamConfirmation({ unsaved = false }: { unsaved?: boolean }) {
  return <section aria-label="Submission confirmation" className="space-y-4"><PageHeader title="Test submitted" /><LiveMessage>Your answers have been submitted. You can close this page.{unsaved && <> {examUnsavedNotice}</>}</LiveMessage></section>;
}
export function ExamPlayer({ admission, content, optionContent, saveAction, submitAction }: { admission: PlayerAdmission; content: ReactNode[]; optionContent: ReactNode[][]; saveAction: PlayerTransport['save']; submitAction: NonNullable<PlayerTransport['submit']> }) {
  const transport: PlayerTransport = {
    save: saveAction, submit: submitAction,
    confirmation: unsaved => <ExamConfirmation unsaved={unsaved} />,
    messages: examMessages,
    boundary: children => children,
    // The approved exam contract grants no private-file operation. Required media fail closed.
    // 08-REVIEW C-WR-06: the player already announces the block once; repeating role="alert" per image is noise.
    image: fileId => <p key={fileId} className="text-muted-foreground">Image unavailable on this link. Contact your test organiser.</p>,
  };
  return <SharedTestPlayer scope={examScope} admission={admission} content={content} optionContent={optionContent} transport={transport} />;
}
