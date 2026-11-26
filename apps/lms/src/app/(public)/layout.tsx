import type { ReactNode } from 'react';
import { PublicFrame } from '@/components/shell/public-frame';

/** Public pages: no shell, no session reads. Enrolment uses the form width (UIX-08). */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicFrame width="form">{children}</PublicFrame>;
}
