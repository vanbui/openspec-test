import 'server-only';
import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { getShellAccess } from '@/features/access/access-service';
import { dataPermissions } from '@/features/access/route-registry';
import { StatePanel } from '@/features/shell/state-panel';
import { UnavailableSection } from '@/features/shell/states';
import { SignOutControl } from '@/components/shell/account-menu';
import { IMPORT_TEMPLATES, importEffects, importLabels, templateHref, type ImportKind } from './templates';
import { PendingImportCommit } from './pending-commit';
import { UploadForm } from './upload-form';
export function DataLinks({ can }: { can: { imports: boolean; exports: boolean } }) {
  return <nav aria-label="Data jobs" className="grid gap-4">{can.imports && <Link className="lms-inline-link" href="/admin/data/import">Import CSV</Link>}{can.exports && <Link className="lms-inline-link" href="/admin/data/export">Export data</Link>}</nav>;
}
export async function DataPage({ upload = false }: { upload?: boolean }) {
  const access = await getShellAccess();
  if (access.status === 'unavailable' || access.status === 'rate-limited') return <StatePanel title={upload ? 'Import CSV' : 'Data'} message="We couldn't load data options. Please try again." retryLabel={upload ? 'Retry import options' : 'Retry data options'} rateLimited={access.status === 'rate-limited'} retryAt={access.status === 'rate-limited' ? access.retryAt : undefined} retry={async () => { 'use server'; return <DataPage upload={upload} />; }} />;
  const can = access.status === 'available' ? dataPermissions(access.access) : { imports: false, exports: false };
  if (upload ? !can.imports : !can.imports && !can.exports) // Same single-heading refusal as the other Admin pages: the page title names it, the section explains it.
    return <><PageHeader title="Access unavailable" /><UnavailableSection message="Your account does not have access to this page. If you expected access, contact your learning centre." action={<><Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link><SignOutControl /></>} /></>;
  return <><PageHeader title={upload ? 'Import CSV' : 'Data'} />{upload ? <div className="grid min-w-0 gap-6">
    <Link className="lms-inline-link" href="/admin/data">Back to Data</Link>
    <PendingImportCommit />
    <section aria-labelledby="csv-templates" className="grid min-w-0 gap-4"><h2 id="csv-templates" className="lms-section-title">CSV templates</h2>
      <p>These are the effects on commit after review. Preview alone stores a temporary review and an audit entry.</p>
      <p>Use exact headers and existing reference identifiers, not display names. Dates use YYYY-MM-DD, booleans use true/false, and multiple identifiers use semicolons. Do not include account, role or password columns. Only class descriptions allow quoted newlines.</p>
      {(Object.keys(IMPORT_TEMPLATES) as ImportKind[]).map(kind => <section key={kind} className="grid min-w-0 gap-2" aria-label={`${importLabels[kind]} template`}>
        <h3 className="lms-section-title">{importLabels[kind]}</h3><p>{importEffects[kind]}</p>
        {/* Comma-space keeps natural break points; overflow-wrap:anywhere also lowers min-content so a 320px shell never widens. */}
        <p className="wrap-anywhere">Required headers: {IMPORT_TEMPLATES[kind].required.join(', ')}</p><p className="wrap-anywhere">Optional headers: {IMPORT_TEMPLATES[kind].optional.join(', ')}</p>
        <a className="lms-inline-link" download={`${kind.toLowerCase()}-template.csv`} href={templateHref(kind)}>Download {kind === 'STUDENTS' ? 'Students' : importLabels[kind].toLowerCase()} template</a>
      </section>)}
    </section><UploadForm /></div> : <DataLinks can={can} />}</>;
}
