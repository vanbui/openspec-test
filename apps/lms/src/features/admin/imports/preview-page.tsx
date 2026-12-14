import 'server-only';
import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { UnavailableSection } from '@/features/shell/states';
import { ClassFailure, checkClassSession } from '../classes/page-data';
import { importIdSchema, previewHref, parsePreviewQuery, type PreviewQuery } from './schema';
import { createImportService } from './service';
import { PreviewView } from './preview-view';
// Request-local memoization shares the initial owner read between the document gate and page.
export const readPreview = cache((id: string, page: number, pageSize: PreviewQuery['pageSize']) => createImportService({ baseUrl: process.env.LMS_API_BASE_URL }).preview(id, { page, pageSize }));
export async function previewDocumentGate(id: string) {
  if (!importIdSchema.safeParse(id).success) notFound();
  const result = await readPreview(id, 1, 25);
  if (result.status === 'not-found') notFound();
  return result;
}
export async function PreviewPage({ id, search }: { id: string; search: Record<string, string | string[] | undefined> }) {
  const query = parsePreviewQuery(search);
  if (!query) return <><PageHeader title="Review import" /><UnavailableSection message="These page options are not valid. Return to the preview to continue." action={<Link className="lms-inline-link" href={`/admin/data/import/${id}`}>Return to preview</Link>} /></>;
  return <PreviewPageData id={id} query={query} />;
}
export async function PreviewPageData({ id, query }: { id: string; query: PreviewQuery }) {
  const result = await readPreview(id, query.page, query.pageSize);
  const path = previewHref(id, query);
  checkClassSession(result.status, path);
  // The layout admits the document before streaming; expiry/deletion between reads stays uniform.
  if (result.status === 'not-found') return <PreviewUnavailable />;
  if (result.status === 'unavailable' && result.reason === 'malformed') return <><PageHeader title="Review import" /><UnavailableSection message="We couldn't safely read this import preview. Create a fresh preview." action={<Link className="lms-inline-link" href="/admin/data/import">Create a fresh preview</Link>} /></>;
  if (result.status !== 'available') return <ClassFailure result={result} title="Review import" path={path} label="import preview" retry="Retry import preview" />;
  const commitReview = await createImportService({ baseUrl: process.env.LMS_API_BASE_URL }).commitReview(result.data);
  return <PreviewView preview={result.data} commitReview={commitReview} />;
}
export function PreviewUnavailable() {
  return <><PageHeader title="Preview unavailable" /><UnavailableSection message="This preview is no longer available. Review the import in Audit or create a new preview." action={<Link className="lms-inline-link" href="/admin/data/import">Create a fresh preview</Link>} /></>;
}
