import type { ReactNode } from 'react';
import { PublicFrame } from '@/components/shell/public-frame';

/** The exam player sits in the public frame at reading width; it never reads a sign-in session (D-17). */
export default function ExamLayout({ children }: { children: ReactNode }) {
  return <PublicFrame width="reading">{children}</PublicFrame>;
}
