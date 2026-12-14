import Link from 'next/link';
import { NativeSelect } from '@/components/ui/native-select';
import { Button } from '@/components/ui/button';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { centreDateText } from '@/lib/format';
import { UnavailableSection } from '@/features/shell/states';
import { ClassReadRecovery } from '../classes/read-recovery';
import { canAssignPlacement, canCompletePlacement, placementResultText, rowControls, SELF_REFUSAL } from './model';
import { CompletionForm } from './completion-form';
import { PlacementForm } from './assignment-form';
import { attemptLabels, placementHref, type AssignmentQuery } from './schema';
import type { PlacementPageModel } from './page-data';
export function PlacementView({ model, query, testPage }: { model: PlacementPageModel; query: AssignmentQuery; testPage: number }) {
  const { assignments, enrolment, tests, can, self } = model;
  if (assignments.status === 'refused') return <UnavailableSection message="Your account does not have access to this page. If you expected access, contact your learning centre." action={<Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link>} />;
  if (assignments.status !== 'available') return <ClassReadRecovery label="placement assignments" retry="Retry placement" rateLimited={assignments.status === 'rate-limited'} retryAt={assignments.status === 'rate-limited' ? assignments.retryAt : undefined} />;
  return <div className="grid min-w-0 gap-6">
    <div className="flex flex-wrap gap-3">{can.enrolments && <Link className="lms-inline-link" href="/admin/enrolments?lifecycleStatus=WAITLIST">Find enrolment</Link>}
      {(query.enrolmentId || query.testId) && <Link className="lms-inline-link" href="/admin/placement">Clear filters</Link>}</div>
    <form action="/admin/placement" className="flex flex-wrap items-end gap-3" aria-label="Filter placement assignments">
      {query.enrolmentId && <input type="hidden" name="enrolmentId" value={query.enrolmentId} />}
      {query.pageSize !== 25 && <input type="hidden" name="pageSize" value={query.pageSize} />}
      <label className="grid gap-2"><span className="lms-label">Test</span><NativeSelect name="testId" defaultValue={query.testId ?? ''}>
        <option value="">All tests</option>{[...new Map(assignments.data.data.map(row => [row.test.documentId, row.test])).values()].map(test => <option key={test.documentId} value={test.documentId}>{test.title}</option>)}
        {query.testId && !assignments.data.data.some(row => row.test.documentId === query.testId) && <option value={query.testId}>Selected test</option>}</NativeSelect></label>
      <Button type="submit">Apply filters</Button>
    </form>
    {enrolment?.status === 'available' && <section aria-label="Selected enrolment" className="grid gap-3">
      <h2 className="lms-section-title">{enrolment.data.firstName} {enrolment.data.lastName}</h2>
      <p>{[enrolment.data.campus?.name, enrolment.data.academicPeriod?.name, enrolment.data.subjectLevel?.name].filter(Boolean).join(' · ')}</p>
      {can.detail && <Link className="lms-inline-link" href={`/admin/enrolments/${enrolment.data.documentId}`}>Review enrolment</Link>}
      {self ? <p>{SELF_REFUSAL}</p> : can.assign && <div className="grid gap-3">
        {canAssignPlacement(enrolment.data) && <h3 className="lms-section-title">Assign placement test</h3>}
        <PlacementForm key={enrolment.data.documentId} kind="assign" available={canAssignPlacement(enrolment.data) && tests?.status === 'available' && tests.data.data.length > 0}
          enrolment={{ documentId: enrolment.data.documentId, updatedAt: enrolment.data.updatedAt, displayName: `${enrolment.data.firstName} ${enrolment.data.lastName}` }} tests={tests?.status === 'available' ? tests.data : undefined} />
        {canAssignPlacement(enrolment.data) && (tests?.status === 'available' ? tests.data.data.length ? <nav aria-label="Placement test pages" className="flex flex-wrap gap-3">
          {testPage > 1 && <Link className="lms-inline-link" href={placementHref(query, testPage - 1)}>Previous tests</Link>}{tests.data.pagination.hasMore && <Link className="lms-inline-link" href={placementHref(query, testPage + 1)}>Next tests</Link>}</nav>
          : <p>No eligible placement tests are available. Ask the centre to check the setup.</p>
          : <ClassReadRecovery label="eligible placement tests" retry="Retry placement tests" rateLimited={tests?.status === 'rate-limited'} retryAt={tests?.status === 'rate-limited' ? tests.retryAt : undefined} />)}
      </div>}

    </section>}
    {enrolment && enrolment.status !== 'available' && <UnavailableSection message="The enrolment context is unavailable. Assignment needs an enrolment you can review. Existing assignments remain available." />}
    {assignments.data.data.length === 0 ? <div className="grid gap-3"><p>No placement tests assigned yet.</p>{can.enrolments && <Link className="lms-inline-link" href="/admin/enrolments?lifecycleStatus=WAITLIST">Review waitlisted enrolments</Link>}</div>
      : <ScrollableTable label="Placement assignments"><Table><caption className="sr-only">Placement assignments</caption><TableHeader><TableRow>{['Learner', 'Test', 'Subject level', 'Assigned', 'Sent', 'Send count', 'Attempt', 'Result', 'Actions'].map(label => <TableHead scope="col" className="whitespace-nowrap p-3" key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{assignments.data.data.map(row => <TableRow key={row.documentId} className="border-t border-border"><TableCell className="p-3">{row.student.displayName}{row.enrolmentId && can.detail && <p><Link className="lms-inline-link" href={`/admin/enrolments/${row.enrolmentId}`}>Review enrolment</Link></p>}</TableCell>
          <TableCell className="p-3">{row.test.title}</TableCell><TableCell className="p-3">{row.test.subjectLevel.name}</TableCell><TableCell className="whitespace-nowrap p-3">{centreDateText(row.assignedAt)}</TableCell><TableCell className="whitespace-nowrap p-3">{row.sentAt ? centreDateText(row.sentAt) : 'Not sent'}</TableCell>
          <TableCell className="p-3">{row.sendCount}</TableCell><TableCell className="p-3">{attemptLabels[row.attempt]}{row.revokedAt && <Badge>Revoked</Badge>}</TableCell>
          <TableCell className="p-3">{placementResultText(row)}</TableCell>
          <TableCell className="min-w-64 p-3"><div className="grid gap-4">
            {model.canComplete && row.attempt === 'SUBMITTED' && enrolment?.status === 'available' && row.enrolmentId === enrolment.data.documentId && <CompletionForm available={canCompletePlacement(row, enrolment)} assignment={row} enrolment={{ documentId: enrolment.data.documentId, updatedAt: enrolment.data.updatedAt, displayName: `${enrolment.data.firstName} ${enrolment.data.lastName}` }} self={!!rowControls(row, can, self, enrolment).self} />}
            {can.detail && row.enrolmentId && row.attempt === 'SUBMITTED' && <Link className="lms-inline-link" href={`/admin/enrolments/${row.enrolmentId}`}>Review enrolment and class decision</Link>}
            {can.send && <PlacementForm kind="send" available={rowControls(row, can, self, enrolment).send} assignment={row} self={rowControls(row, can, self, enrolment).self} />}
            {can.revoke && <PlacementForm kind="revoke" available={rowControls(row, can, self, enrolment).revoke} assignment={row} self={rowControls(row, can, self, enrolment).self} />}
          </div></TableCell></TableRow>)}</TableBody></Table></ScrollableTable>}
    <nav aria-label="Placement assignment pages" className="flex flex-wrap gap-3"><span>Page {assignments.data.pagination.page}</span>
      {query.page > 1 && <Link className="lms-inline-link" href={placementHref({ ...query, page: query.page - 1 }, testPage)}>Previous assignments</Link>}
      {assignments.data.pagination.hasMore && <Link className="lms-inline-link" href={placementHref({ ...query, page: query.page + 1 }, testPage)}>Next assignments</Link>}</nav>
  </div>;
}
