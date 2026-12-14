import { PreviewPage } from '@/features/admin/imports/preview-page';
export const dynamic = 'force-dynamic';
export default async function Page({ params, searchParams }: { params: Promise<{ previewId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { previewId } = await params;
  return <PreviewPage id={previewId} search={await searchParams} />;
}
