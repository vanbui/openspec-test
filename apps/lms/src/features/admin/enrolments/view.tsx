import Link from 'next/link';
import type { LifecycleKind, LifecycleOptions } from './schema';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { calendarDateText, centreDateText } from '@/lib/format';
import { ContactControl, DecisionControls, LifecycleControls } from './forms';
import { canDecide, contactLabel, decisionLabels, enrolmentContext, learnerName, lifecycleLabel, lifecycleLabels, REVIEW_NEEDED_DETAIL } from './model';
import { enrolmentHref, PAGE_SIZES, rangeLabel } from './query';
import { ENROLMENT_DECISIONS, ENROLMENT_LIFECYCLES, type EnrolmentFilterOptions, type AdminEnrolment, type AdminEnrolmentDetail, type AdminEnrolmentPage, type ClassOption, type EnrolmentQuery, type WaitlistReferences } from './schema';

function StatusBadges({ row }: { row: Pick<AdminEnrolment, 'enrolmentStatus' | 'lifecycleStatus' | 'contactPending'> }) {
  return <div className="flex flex-wrap gap-2">
    <Badge>Application: {decisionLabels[row.enrolmentStatus]}</Badge>
    <Badge tone={row.lifecycleStatus ? 'neutral' : 'warning'}>Lifecycle: {lifecycleLabel(row)}</Badge>
    <Badge tone={row.contactPending ? 'warning' : 'neutral'}>{contactLabel(row)}</Badge>
  </div>;
}

/** Explicit Apply filters: a GET form of approved keys, so the URL is the state and Back restores it. */
function Filters({ query, options }: { query: EnrolmentQuery; options: EnrolmentFilterOptions }) {
  const field = 'grid min-w-0 gap-2';
  return <form method="get" action="/admin/enrolments" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filter enrolments">
    <label className={field}><span className="lms-label">Application decision</span>
      <NativeSelect name="status" defaultValue={query.status ?? ''}><option value="">All</option>{ENROLMENT_DECISIONS.map(value => <option key={value} value={value}>{decisionLabels[value]}</option>)}</NativeSelect></label>
    <label className={field}><span className="lms-label">Lifecycle</span>
      <NativeSelect name="lifecycleStatus" defaultValue={query.lifecycleStatus ?? ''}><option value="">All</option>{ENROLMENT_LIFECYCLES.map(value => <option key={value} value={value}>{lifecycleLabels[value]}</option>)}</NativeSelect></label>
    <label className={field}><span className="lms-label">Family contact</span>
      <NativeSelect name="contactPending" defaultValue={query.contactPending === undefined ? '' : String(query.contactPending)}>
        <option value="">All</option><option value="true">Contact needed</option><option value="false">Contact recorded or not required</option></NativeSelect></label>
    <label className={field}><span className="lms-label">Search enrolments</span><Input name="q" type="search" maxLength={120} defaultValue={query.q ?? ''} /></label>
    {([['campusId', 'Campus', options.campuses], ['classId', 'Class', options.classes], ['academicPeriodId', 'Academic period', options.academicPeriods]] as const).map(([key, label, rows]) => <label key={key} className={field}>
      <span className="lms-label">{label}</span>
      <NativeSelect aria-label={label} aria-describedby={rows === 'unavailable' ? `${key}-unavailable` : undefined} name={key} defaultValue={query[key] ?? ''} disabled={rows === 'unavailable'}>
        <option value="">All</option>
        {query[key] && (rows === 'unavailable' || !rows.some(row => row.documentId === query[key])) && <option value={query[key]}>Current filter</option>}
        {rows !== 'unavailable' && rows.map(row => <option key={row.documentId} value={row.documentId}>{row.name}</option>)}
      </NativeSelect>
      {rows === 'unavailable' && <><span id={`${key}-unavailable`} className="lms-metadata">{label} filters are unavailable.</span>{query[key] && <input type="hidden" name={key} value={query[key]} />}</>}
    </label>)}
    <label className={field}><span className="lms-label">Rows per page</span>
      <NativeSelect name="pageSize" defaultValue={String(query.pageSize ?? 25)}>{PAGE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</NativeSelect></label>
    <div className="flex flex-wrap items-end gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href="/admin/enrolments">Clear filters</Link></div>
  </form>;
}

export function EnrolmentQueueView({ query, page, options = { campuses: 'unavailable', classes: 'unavailable', academicPeriods: 'unavailable' } }: { query: EnrolmentQuery; page: AdminEnrolmentPage; options?: EnrolmentFilterOptions }) {
  const back = enrolmentHref(query);
  return <div className="grid min-w-0 gap-6">
    <Filters query={query} options={options} />
    <p className="lms-metadata">{rangeLabel(page.page, page.pageSize, page.rows.length, page.total)}</p>
    {page.rows.length === 0 ? <p>No enrolments match these filters.</p> : <ul className="grid gap-3" aria-label="Enrolments">
      {page.rows.map(row => <li key={row.documentId} className="lms-card grid min-w-0 gap-2 p-4">
        <Link className="lms-inline-link font-medium break-words" href={`/admin/enrolments/${row.documentId}?return=${encodeURIComponent(back)}`}>{learnerName(row)}</Link>
        {enrolmentContext(row) && <p className="lms-metadata break-words">{enrolmentContext(row)}</p>}
        <StatusBadges row={row} />
      </li>)}
    </ul>}
    {(page.page > 1 || page.hasMore) && <nav aria-label="Pagination"><ul className="flex flex-wrap items-center gap-4 lms-metadata">
      {page.page > 1 && <li><Link className="lms-button lms-inline-link inline-flex items-center" href={enrolmentHref(query, { page: page.page - 1 })}>Previous page</Link></li>}
      {page.hasMore && <li><Link className="lms-button lms-inline-link inline-flex items-center" href={enrolmentHref(query, { page: page.page + 1 })}>Next page</Link></li>}
    </ul></nav>}
  </div>;
}

function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
    {rows.map(([label, value]) => <div key={label} className="contents"><dt className="lms-label">{label}</dt><dd className="min-w-0 break-words">{value?.trim() || 'Not provided'}</dd></div>)}
  </dl>;
}
const yes = (value: boolean | null | undefined) => value === undefined || value === null ? 'Not provided' : value ? 'Yes' : 'No';

export function EnrolmentDetailView({ enrolment, classes, references = 'unavailable', options = { targets: [], sessions: [] }, can, back }: {
  enrolment: AdminEnrolmentDetail; classes: ClassOption[] | 'unavailable'; references?: WaitlistReferences | 'unavailable'; back: string;
  options?: LifecycleOptions; can: { approve: boolean; reject: boolean; contact: boolean } & Partial<Record<LifecycleKind, boolean>>;
}) {
  const name = learnerName(enrolment);
  const deciding = canDecide(enrolment) && (can.approve || can.reject);
  const consents = enrolment.requestedConsents;
  return <div className="grid min-w-0 gap-8">
    <Link className="lms-inline-link" href={back}>Return to enrolments</Link>
    <section aria-labelledby="enrolment-status" className="grid gap-3">
      <h2 id="enrolment-status" className="lms-section-title">Next action</h2>
      <StatusBadges row={enrolment} />
      {!enrolment.lifecycleStatus && <p>{REVIEW_NEEDED_DETAIL}</p>}
      {enrolment.familyEnrolmentId && enrolment.childHasOwnEmail === false && canDecide(enrolment) && <p>This learner needs their own email before approval. Ask the family to use the existing enrolment process or contact the centre for help.</p>}
      {deciding ? <DecisionControls enrolment={enrolment} learner={name} classes={classes} references={references}
        canApprove={can.approve && !(enrolment.familyEnrolmentId && enrolment.childHasOwnEmail === false)} canReject={can.reject} />
        : enrolment.enrolmentStatus === 'REJECTED' ? <p>This application was rejected.</p> : null}
      {(can.bookTrial || can.completeTrial) && <form method="get" className="grid gap-2">
        <Label htmlFor="timetable-date">Timetable date</Label>
        <Input id="timetable-date" name="timetableDate" type="date" required />
        <p className="lms-metadata">Review sessions within 15 days of this date. Start with today, or choose the booked trial date.</p>
        <div><Button type="submit" variant="outline">Review trial sessions</Button></div>
      </form>}
      <LifecycleControls enrolment={enrolment} options={options} can={can} />
      {['WAITLIST', 'PLACEMENT'].includes(enrolment.lifecycleStatus ?? '') && <Link className="lms-inline-link" href={`/admin/placement?enrolmentId=${enrolment.documentId}`}>
        {enrolment.lifecycleStatus === 'WAITLIST' ? 'Assign placement test' : enrolment.placement?.attemptStatus === 'SUBMITTED' ? 'Complete placement' : 'Review placement'}
      </Link>}
    </section>
    <section aria-labelledby="family-contact-title" id="family-contact" className="grid gap-4" tabIndex={-1}>
      <h2 id="family-contact-title" className="lms-section-title">{enrolment.pendingContacts.length ? 'Decision saved — family contact needed' : 'Family contact'}</h2>
      {enrolment.pendingContacts.length ? <>
        <p>Tell the family the decision, then record successful contact.</p>
        <ol className="grid gap-3">
          {enrolment.pendingContacts.map(contact => <li key={contact.decisionEventId} className="lms-card grid min-w-0 gap-2 p-4">
            <Badge tone="warning">Contact needed</Badge>
            <p className="font-medium break-words">{contact.summary}</p>
            <p className="lms-metadata">Decision saved {centreDateText(contact.createdAt) ?? ''}</p>
            <p className="break-words whitespace-pre-wrap">Reason: {contact.reason}</p>
            <p className="break-words">Contact: {[contact.recipient.name, contact.recipient.phone, contact.recipient.email].filter(Boolean).join(' · ')}</p>
            {can.contact && <ContactControl enrolment={enrolment} contact={contact} />}
          </li>)}
        </ol>
      </> : <p>No family contact is outstanding.</p>}
    </section>
    <section aria-labelledby="enrolment-applicant" className="grid gap-4">
      <h2 id="enrolment-applicant" className="lms-section-title">Applicant</h2>
      <Facts rows={[['Learner', name], ['Date of birth', calendarDateText(enrolment.dateOfBirth)], ['Year level', enrolment.yearLevel], ['Day school', enrolment.daySchool],
        ['Contact email', enrolment.contactEmail], ['Contact phone', enrolment.contactPhone], ['Has own email', yes(enrolment.childHasOwnEmail)]]} />
    </section>
    <section aria-labelledby="enrolment-family" className="grid gap-4">
      <h2 id="enrolment-family" className="lms-section-title">Family</h2>
      <Facts rows={[['Guardian', enrolment.guardianName], ['Guardian email', enrolment.guardianEmail], ['Guardian phone', enrolment.guardianPhone],
        ['AI marking consent requested', yes(consents?.AI_MARKING)], ['Media consent requested', yes(consents?.MEDIA)], ['Communication consent requested', yes(consents?.COMMUNICATION)]]} />
    </section>
    <section aria-labelledby="enrolment-placement" className="grid gap-4">
      <h2 id="enrolment-placement" className="lms-section-title">Placement</h2>
      <Facts rows={[['Campus', enrolment.campus?.name], ['Academic period', enrolment.academicPeriod?.name], ['Subject level', enrolment.subjectLevel?.name],
        ['Class', enrolment.lmsClass?.name], ['Learner account', enrolment.provisionedUser?.displayName], ['Last lifecycle change', centreDateText(enrolment.lifecycleChangedAt)]]} />
      {enrolment.predecessorId && <Link className="lms-inline-link" href={`/admin/enrolments/${enrolment.predecessorId}`}>Previous enrolment for {name}</Link>}
    </section>
  </div>;
}
