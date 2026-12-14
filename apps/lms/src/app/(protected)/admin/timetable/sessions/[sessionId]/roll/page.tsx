import { notFound } from 'next/navigation';
import { personIdSchema } from '@/features/admin/people/schema';
import { AdminRollPageData } from '@/features/admin/timetable/roll-page-data';
export const dynamic = 'force-dynamic';
export default async function AdminRollPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!personIdSchema.safeParse(sessionId).success) notFound();
  return <AdminRollPageData sessionId={sessionId} />;
}
