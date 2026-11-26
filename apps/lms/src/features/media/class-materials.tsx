import Link from 'next/link';
import { createMaterialService } from './material-service';
import { StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice } from '@/features/shell/states';
import { canRetryFailure } from '@/features/shell/result';
export async function ClassMaterials({ classId, page: rawPage }: { classId: string; page?: string }) {
  const page = rawPage === undefined ? 1 : Number(rawPage);
  async function retry() { 'use server'; return <ClassMaterials classId={classId} page={rawPage} />; }
  const result = await createMaterialService({ baseUrl: process.env.LMS_API_BASE_URL }).list(classId, page);
  if (result.status === 'refused') return null;
  return <section aria-label="Materials" className="min-w-0 space-y-4"><h2 className="lms-section-title">Materials</h2>
    {result.status !== 'available' ? !canRetryFailure(result) ? <FailureNotice message="We could not load materials." /> : <StatePanel message="We could not load materials." retry={retry} retryLabel="Retry materials" retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} /> : <>
      {!result.data.rows.length ? <EmptyState message="No materials are available for this class yet." /> : <ul className="space-y-3">{result.data.rows.map(row => <li key={row.documentId}><Link className="lms-inline-link" href={`/materials/${row.documentId}?classId=${classId}`}>{row.title?.trim() || 'Open material'}</Link></li>)}</ul>}
      {result.data.pageCount !== undefined && result.data.pageCount > 1 && <nav aria-label="Material pages" className="flex flex-wrap gap-4">{page > 1 && <Link className="lms-inline-link" href={`/classes/${classId}?materialPage=${page - 1}`}>Previous materials</Link>}<p>Page {page} of {result.data.pageCount}</p>{page < result.data.pageCount && <Link className="lms-inline-link" href={`/classes/${classId}?materialPage=${page + 1}`}>Next materials</Link>}</nav>}
    </>}
  </section>;
}
