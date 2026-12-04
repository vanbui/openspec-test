import { revalidatePath } from 'next/cache';

/*
 * 20-REVIEW WT-19: a released risk's treatment is shown on the owner page, the register's risk detail and the register's
 * Progress and Resolve by columns, and My risks lists it, so an act on any of them revalidates all four. Strapi decides
 * the act; this only tells Next.js which cached pages now read stale. Only the Server Action modules import it.
 */
export function revalidateTreatmentSurfaces(riskId: string): void {
  const id = encodeURIComponent(riskId);
  revalidatePath('/app/my-risks');
  revalidatePath(`/app/my-risks/${id}`);
  revalidatePath('/app/risks');
  revalidatePath(`/app/risks/${id}`);
}
