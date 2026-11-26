import Link from 'next/link';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { getMarkingWorkspace } from '@/features/marking/marking-service';
import { MarkingWorkspace } from '@/features/marking/marking-workspace';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { FailureNotice } from '@/features/shell/states';

export default async function MarkingDetailPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = await params;
  const result = await getMarkingWorkspace(submissionId);
  if (result.status !== 'available') return <div className="space-y-4">
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/marking', label: 'Marking' }]} current="Submission" />} title="Marking" />
    <FailureNotice announce="status" message={result.status === 'expired' ? 'Your session has ended.' : result.status === 'unavailable' ? 'Submission could not be loaded. Try again.' : 'Submission unavailable.'}>
      <div className="lms-recovery-actions">{result.status === 'expired' && <Link href="/sign-in" className="lms-inline-link">Sign in again</Link>}
        <Link href="/marking" className="lms-inline-link">Return to marking</Link></div>
    </FailureNotice>
  </div>;
  const prompt = result.data.writingHomework.promptText;
  return <MarkingWorkspace key={`${result.scope}:${result.data.documentId}`} initial={result.data} scope={result.scope} canSave={result.canSave}
    prompt={prompt?.trim() ? <SafeMath html={renderMathMarkdown(prompt)} label="Writing prompt content" /> : <p>Marking context incomplete. The prompt needed for publishing is unavailable.</p>} />;
}
