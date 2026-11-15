import Link from 'next/link';
import type { PaginationModel } from '@/features/classes/classes-service';

export function Pagination({ model }: { model: PaginationModel | undefined }) {
  if (!model) return null;
  return <nav aria-label="Pagination"><ul className="flex flex-wrap items-center gap-4 lms-metadata">
    {model.previous && <li><Link className="lms-button lms-inline-link inline-flex items-center" href={model.previous}>Previous page</Link></li>}
    <li>{model.label}</li>
    {model.next && <li><Link className="lms-button lms-inline-link inline-flex items-center" href={model.next}>Next page</Link></li>}
  </ul></nav>;
}
