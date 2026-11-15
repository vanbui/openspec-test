import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export function Breadcrumb({ current }: { current: string }) {
  return <nav aria-label="Breadcrumb" className="lms-metadata"><ol className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
    <li><Link className="lms-inline-link" href="/classes">My Classes</Link></li>
    <li aria-hidden="true"><ChevronRight className="lms-icon" /></li>
    <li><span aria-current="page">{current}</span></li>
  </ol></nav>;
}
