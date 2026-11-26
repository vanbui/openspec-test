import Link from 'next/link';
import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';

export type Crumb = { href: string; label: string };

/** Class-scoped content: My Classes › Class. These reads do not return the class name (P14-02). */
export const classTrail = (classId: string): Crumb[] => [{ href: '/classes', label: 'My Classes' }, { href: `/classes/${classId}`, label: 'Class' }];

/**
 * The detail-route trail (P14-02): linked ancestors, then the current page as text with aria-current.
 * Without a trail it keeps its original shape, My Classes › current. `fullNavigation` renders plain anchors,
 * so a page's own departure guard (the marking workspace, C-12) sees a full navigation.
 */
export function Breadcrumb({ current, trail = [{ href: '/classes', label: 'My Classes' }], fullNavigation = false }: { current: string; trail?: readonly Crumb[]; fullNavigation?: boolean }) {
  return <nav aria-label="Breadcrumb" className="lms-metadata"><ol className="lms-breadcrumb flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
    {trail.map(crumb => <Fragment key={crumb.href}>
      <li>{fullNavigation ? <a className="lms-inline-link" href={crumb.href}>{crumb.label}</a> : <Link className="lms-inline-link" href={crumb.href}>{crumb.label}</Link>}</li>
      <li aria-hidden="true"><ChevronRight className="lms-icon" /></li>
    </Fragment>)}
    <li><span aria-current="page">{current}</span></li>
  </ol></nav>;
}
