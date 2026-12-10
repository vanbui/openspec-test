import type { ReactNode } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { pageHeadings } from '@/config/navigation/page-headings';

/** The Reports index copy (UI-SPEC §7.1; Phase 21 21-UI-SPEC §3.1, 21-17). */
export const reportsPageTitle = pageHeadings.reports;
export const reportsPageDescription = 'Where risk and the assessment process stand, then every report. Read-only, from recorded history in your authorised scope.';

/**
 * The Reports header. The index, its loading and error boundaries, the report error boundary and
 * every refused report URL render this one header, so a refused viewer is never shown a report's
 * own title and cannot tell a real report key from an invented one. Phase 21 (21-17; X-73; pilot amendment 6): the
 * index passes `Print` as the action only after a successful, authorised read; every other use carries no action.
 */
export function ReportsPageHeader({ action }: { action?: ReactNode } = {}) {
  return <PageHeader action={action} description={reportsPageDescription} title={reportsPageTitle} />;
}
