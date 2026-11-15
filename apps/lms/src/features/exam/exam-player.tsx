'use client';
import type { ReactNode } from 'react';
import { SharedTestPlayer, type PlayerTransport } from '@/features/tests/test-player';
import type { PlayerAdmission } from '@/features/tests/test-schema';
import { examScope } from './exam-schema';
export function ExamConfirmation() {
  return <section aria-label="Submission confirmation" className="space-y-4"><h1 className="lms-page-title">Test submitted</h1><p role="status">Your answers have been submitted. You can close this page.</p></section>;
}
export function ExamPlayer({ admission, content, optionContent, saveAction, submitAction }: { admission: PlayerAdmission; content: ReactNode[]; optionContent: ReactNode[][]; saveAction: PlayerTransport['save']; submitAction: NonNullable<PlayerTransport['submit']> }) {
  const transport: PlayerTransport = {
    save: saveAction, submit: submitAction,
    confirmation: () => <ExamConfirmation />,
    boundary: children => children,
    // The approved exam contract grants no private-file operation. Required media fail closed.
    image: fileId => <p key={fileId} role="alert">Required question images are unavailable. Contact your test organiser.</p>,
  };
  return <SharedTestPlayer scope={examScope} admission={admission} content={content} optionContent={optionContent} transport={transport} />;
}
