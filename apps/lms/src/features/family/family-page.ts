import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { documentIdSchema } from '@/features/classes/classes-schema';
import type { ChildRow } from './family-schema';
import { getChildren } from './family-service';

export type ChildContext = { status: 'available'; child: ChildRow; children: ChildRow[] } | { status: 'unavailable' };

/**
 * The child a Parent page shows, from the Parent's own linked children (lms-phase-20-families-consent item 7). An
 * unknown, unlinked or malformed id is the uniform 404 (QA-06); the page's own read is refused by Strapi as well.
 */
export async function childContext(studentId: string, returnTo: string): Promise<ChildContext> {
  if (!documentIdSchema.safeParse(studentId).success) notFound();
  const result = await getChildren();
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(returnTo)}`);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status !== 'available') return { status: 'unavailable' };
  const child = result.data.find(row => row.documentId === studentId);
  if (!child) notFound();
  return { status: 'available', child, children: result.data };
}
