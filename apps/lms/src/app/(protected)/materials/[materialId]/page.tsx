import { validatedReturnTo } from '@/lib/auth/return-to';
import { MaterialRefresh } from '@/features/media/material-refresh';
import { Suspense } from 'react';
import Link from 'next/link';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { createMaterialService, materialQuerySchema } from '@/features/media/material-service';
import { PdfViewer } from '@/features/media/pdf-viewer';
import { StatePanel } from '@/features/shell/state-panel';
import type { RouteQuery } from '@/features/classes/classes-service';
async function Content({ materialId, query }: { materialId: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content materialId={materialId} query={query} />; }
  const context = materialQuerySchema.safeParse(query);
  const result = context.success ? await createMaterialService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(materialId) : { status: 'refused' as const };
  const returnTo = context.success ? validatedReturnTo(`/materials/${materialId}?classId=${context.data.classId}${context.data.moduleId ? `&moduleId=${context.data.moduleId}` : ''}`) : '/classes';
  if (result.status !== 'available') return <StatePanel title="Material unavailable" message={result.status === 'expired' ? 'Your session has ended. Sign in again to continue.' : 'This material is not available to you.'} retry={retry} retryLabel="Retry material" retryAt={result.status === 'rate-limited' ? result.retryAt : undefined}><Link href="/classes" className="lms-inline-link">View my classes</Link>{result.status === 'expired' && <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`} className="lms-inline-link">Sign in again</Link>}</StatePanel>;
  const { material, scope } = result.data;
  return <AnnouncementContent key={`${scope}:${materialId}`} title="Material unavailable" message="This material is not available to you. Reload to check your session and class access."><article aria-label="Material content" className="min-w-0 space-y-6 wrap-anywhere">
    <Link href={`/classes/${context.success ? context.data.classId : ''}`} className="lms-inline-link">Return to class</Link>
    <h1 className="lms-page-title">{material.title?.trim() || 'Material'}</h1>
    {material.description && <p className="whitespace-pre-wrap">{material.description}</p>}
    {material.pdf?.name && <p>{material.pdf.name}</p>}
    {material.pdf ? <PdfViewer fileId={material.pdf.documentId} scope={scope} /> : <p>This material has no PDF available.</p>}
    <MaterialRefresh />
  </article></AnnouncementContent>;
}
export default async function MaterialPage({ params, searchParams }: { params: Promise<{ materialId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Suspense fallback={<p role="status">Loading material…</p>}><Content materialId={(await params).materialId} query={await searchParams} /></Suspense>;
}
