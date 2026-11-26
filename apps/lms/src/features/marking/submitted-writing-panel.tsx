import { MarkingPanel } from './marking-workspace-layout';
import type { ReactNode } from 'react';
import { PrivateImage } from '@/features/media/private-image';
import type { TutorMarking } from './marking-schema';

type SubmittedWritingPanelProps = {
  base: TutorMarking;
  useInitialPrompt: boolean;
  prompt: ReactNode;
  activeScope: string;
};

export function SubmittedWritingPanel({
  base,
  useInitialPrompt,
  prompt,
  activeScope,
}: SubmittedWritingPanelProps) {
  return (
    <MarkingPanel value="essay">
      <section
        aria-label="Submitted writing"
        tabIndex={0}
        className="lms-marking-essay min-w-0 space-y-4 rounded-lg border border-border p-4 md:p-6"
      >
        <details open>
          <summary className="cursor-pointer">Writing prompt</summary>
          {useInitialPrompt ? (
            prompt
          ) : (
            <p className="whitespace-pre-wrap">
              {base.writingHomework.promptText ||
                'Marking context incomplete. The prompt needed for publishing is unavailable.'}
            </p>
          )}
          {base.writingHomework.promptImage && (
            <PrivateImage
              fileId={base.writingHomework.promptImage.documentId || ''}
              scope={activeScope}
              alt="Writing prompt image"
            />
          )}
        </details>
        <h2 tabIndex={-1} id="essay" className="scroll-mt-24 lms-section-title">
          Submitted essay
        </h2>
        <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
          {base.submissionText}
        </div>
      </section>
    </MarkingPanel>
  );
}
