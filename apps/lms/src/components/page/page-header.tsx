import type { ReactNode, Ref } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export type PageHeaderProps = {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  /** A Breadcrumb node; takes precedence over `back`. */
  breadcrumb?: ReactNode;
  back?: { href: string; label: string };
  headingId?: string;
  /** Keyboard focus target for client-side state changes that replace the page body. */
  headingTabIndex?: -1;
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
};

/** The one owner of a page's h1 (P11-04): breadcrumb or back link, title, lead and actions. */
export function PageHeader({ title, lead, actions, breadcrumb, back, headingId, headingTabIndex, headingRef, className }: PageHeaderProps) {
  return <header data-slot="page-header" className={className ? `lms-page-header ${className}` : 'lms-page-header'}>
    {breadcrumb ?? (back && <Link className="lms-inline-link lms-page-back" href={back.href}>
      <ArrowLeft className="lms-state-icon" aria-hidden="true" />{back.label}</Link>)}
    <div className="lms-page-header-row">
      <div className="lms-page-header-text">
        <h1 ref={headingRef} id={headingId} tabIndex={headingTabIndex} className="lms-page-title">{title}</h1>
        {lead && <p className="lms-lead">{lead}</p>}
      </div>
      {actions && <div className="lms-page-actions">{actions}</div>}
    </div>
  </header>;
}
