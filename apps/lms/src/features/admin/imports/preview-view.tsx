import Link from 'next/link';
import { CommitForm } from './commit-form';
import type { CommitReview } from './schema';
import { PageHeader } from '@/components/page/page-header';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell, TableCaption } from '@/components/ui/table';
import { NativeSelect } from '@/components/ui/native-select';
import { Button } from '@/components/ui/button';
import { ExpiredState, LiveMessage } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { importHref, previewHref, type ImportPreviewPage } from './schema';
import { importLabels, importEffects } from './templates';
import { previewExpired, previewRange, previewStatusLabels, previewValue, missingChildEmails } from './preview-model';
export function PreviewView({ preview, now = Date.now(), commitReview }: { preview: ImportPreviewPage; now?: number; commitReview?: CommitReview }) {
  const expired = previewExpired(preview, now);
  const query = preview.pagination;
  const diagnostics = preview.rows.filter(row => row.errors.length > 0);
  const missingEmails = missingChildEmails(preview);
  return <section aria-label="Import preview" className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="Review import" headingTabIndex={-1} />
    <Link className="lms-inline-link" href="/admin/data/import">Back to Import CSV</Link>
    {expired ? <ExpiredState message="This preview has expired. No records were created. Choose the CSV again to review it." action={<Link className="lms-inline-link" href="/admin/data/import">Create a fresh preview</Link>} /> : <CommitForm key={preview.documentId} preview={preview} review={commitReview ?? { canCommit: false, creates: 0 }}>
      <section aria-label="Preview summary" className="grid min-w-0 gap-3">
        <h2 className="lms-section-title">{importLabels[preview.kind]} · {previewStatusLabels[preview.status]}</h2>
        <p>{preview.counts.rows} rows · {preview.counts.creates} records to create · <a className="lms-inline-link" href="#preview-errors">{preview.counts.errors} errors</a></p>
        <p>Preview stores a temporary review and an audit entry. It does not create applications, accounts or classes.</p>
        <p>This preview expires at <time dateTime={preview.expiresAt}>{centreDateText(preview.expiresAt)}</time> · Australia/Sydney.</p>
        {preview.status !== 'COMMITTED' && <p>Effects on commit: {importEffects[preview.kind]}</p>}
        {preview.status === 'INVALID' && <><LiveMessage urgent>This import has {preview.counts.errors} errors. Fix the CSV and create a new preview.</LiveMessage><Link className="lms-inline-link" href="/admin/data/import">Choose corrected CSV</Link></>}
        {preview.status === 'COMMITTED' ? <p>This preview is read only. Review the import in Audit for its recorded outcome.</p> : <p>Keep this preview for review or choose a corrected CSV.</p>}
      </section>
      <section id="preview-errors" aria-labelledby="preview-errors-title" className="grid min-w-0 gap-3">
        <h2 id="preview-errors-title" className="lms-section-title">Errors on this page</h2>
        {!diagnostics.length ? <p>No errors on this page. The total above covers the whole file.</p> : <ul className="grid gap-2">{diagnostics.map(row => <li key={row.rowNumber}><a className="lms-inline-link" href={`#preview-row-${row.rowNumber}`}>Row {row.rowNumber}: {row.errors.length} {row.errors.length === 1 ? 'diagnostic' : 'diagnostics'}</a></li>)}</ul>}
        {query.hasMore && <Link className="lms-inline-link" href={previewHref(preview.documentId, { ...query, page: query.page + 1 })}>Next page of rows</Link>}
      </section>
      {missingEmails.length > 0 && <p>Children in rows {missingEmails.join(', ')} have no own email in this preview. They cannot be approved yet.</p>}
      <form method="get" autoComplete="off" action={importHref(preview.documentId)} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2"><label htmlFor="preview-page-size" className="lms-label">Rows per page</label><NativeSelect key={query.pageSize} id="preview-page-size" name="pageSize" autoComplete="off" defaultValue={String(query.pageSize)}>{[25, 50, 100].map(size => <option key={size}>{size}</option>)}</NativeSelect></div><Button type="submit" variant="outline">Apply page size</Button>
      </form>
      <p>{previewRange(preview)}</p>
      {!preview.rows.length ? <p>No rows on this page. Return to the first page to review the file.</p> : <ScrollableTable label="Preview rows">
        <Table><TableCaption>Server-normalized values and column diagnostics. Scroll within this table to read every value.</TableCaption><TableHeader><TableRow>{['Row', 'File key', 'Action', 'Normalized values', 'Column diagnostics'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{preview.rows.map(row => <TableRow id={`preview-row-${row.rowNumber}`} key={row.rowNumber} tabIndex={-1}>
            <TableHead scope="row">{row.rowNumber}</TableHead><TableCell className="wrap-anywhere">{row.key}</TableCell><TableCell>{row.action === 'CREATE' ? 'Create' : 'Needs correction'}</TableCell>
            <TableCell><dl className="grid min-w-48 gap-2 wrap-anywhere">{Object.entries(row.values).map(([key, value]) => <div key={key}><dt className="lms-label">{key}</dt><dd className="whitespace-pre-wrap">{previewValue(value)}</dd></div>)}</dl></TableCell>
            <TableCell><ul className="grid min-w-48 gap-2 wrap-anywhere">{row.errors.map((error, index) => <li key={index}><p>{error.column} · {error.code}</p><p className="whitespace-pre-wrap">{error.message}</p></li>)}</ul>{!row.errors.length && 'No errors'}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </ScrollableTable>}
      <nav aria-label="Preview pages" className="flex flex-wrap gap-4">
        {query.page > 1 && <><Link className="lms-inline-link" href={previewHref(preview.documentId, { ...query, page: 1 })}>First page</Link><Link className="lms-inline-link" href={previewHref(preview.documentId, { ...query, page: query.page - 1 })}>Previous page</Link></>}
        {query.hasMore && <Link className="lms-inline-link" href={previewHref(preview.documentId, { ...query, page: query.page + 1 })}>Next page</Link>}
      </nav>
    </CommitForm>}
  </section>;
}
