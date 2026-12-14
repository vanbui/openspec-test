import { getClassContext } from '@/features/classes/class-context';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { MaterialRefresh } from '@/features/media/material-refresh';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { createMaterialService, materialQuerySchema } from '@/features/media/material-service';
import { PdfViewer } from '@/features/media/pdf-viewer';
import { ContentRecovery } from '@/features/shell/content-recovery';
import type { RouteQuery } from '@/features/classes/classes-service';
import { PageHeader } from '@/components/page/page-header';
async function Content({ materialId, query }: { materialId: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content materialId={materialId} query={query} />; }
  const context = materialQuerySchema.safeParse(query);
  // P10-05: without its class the material cannot be read; no request is made and Retry is never offered.
  if (!context.success) return <ContentRecovery noun="material" outcome={{ kind: 'missing-context' }} retry={retry} retryLabel="Retry material" signInHref="/sign-in" />;
  const returnTo = validatedReturnTo(`/materials/${materialId}?classId=${context.data.classId}${context.data.moduleId ? `&moduleId=${context.data.moduleId}` : ''}`);
  const signInHref = `/sign-in?returnTo=${encodeURIComponent(returnTo)}`;
  const result = await createMaterialService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(materialId);
  // QA-06: refused and missing read the same, as a 404, decided before anything streams.
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status !== 'available') return <ContentRecovery noun="material" outcome={{ kind: 'failure', failure: result }} retry={retry} retryLabel="Retry material" signInHref={signInHref} />;
  const { material, scope } = result.data;
  const trail = await getClassContext({ ...context.data, resourceId: materialId, resource: 'materials' });
  return <AnnouncementContent key={`${scope}:${materialId}`} title="Material unavailable" message="This material is not available to you. Reload to check your session and class access."><article aria-label="Material content" className="min-w-0 space-y-6 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={trail} current={material.title?.trim() || 'Material'} />} title={material.title?.trim() || 'Material'} />
    {material.description?.trim() && <p className="whitespace-pre-wrap">{material.description.trim()}</p>}
    {material.pdf?.name && <p>{material.pdf.name}</p>}
    {/* With a PDF, the viewer's Reload material is the one refresh action (P14-03). */}
    {material.pdf ? <PdfViewer fileId={material.pdf.documentId} scope={scope} /> : <><p>This material has no PDF available.</p><MaterialRefresh /></>}
  </article></AnnouncementContent>;
}
export default async function MaterialPage({ params, searchParams }: { params: Promise<{ materialId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Content materialId={(await params).materialId} query={await searchParams} />;
}
