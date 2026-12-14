import Link from 'next/link';
import { PersonNavigation } from './person-navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import type { Reference } from '../enrolments/schema';
import { LMS_ROLES, type PersonDetail, type PeoplePage, type PeopleQuery, type PeoplePermissions } from './schema';
import { isCandidateQuery, peopleHref, personHref } from './query';
import { TutorForm } from './tutor-form';

export function PeopleView({ query, page, campuses, can, selfEmail }: { query: PeopleQuery; page: PeoplePage; campuses: Reference[] | 'unavailable'; can: PeoplePermissions; selfEmail?: string }) {
  const back = peopleHref(query), candidate = isCandidateQuery(query);
  return <div className="grid min-w-0 gap-6">
    <form method="get" action="/admin/people" aria-label="Filter people" className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="grid gap-2"><span className="lms-label">Search people</span><Input name="q" type="search" maxLength={120} defaultValue={query.q} /></label>
      <label className="grid gap-2"><span className="lms-label">Role</span><NativeSelect name="role" defaultValue={query.role ?? ''}><option value="">All</option>{LMS_ROLES.map(role => <option key={role}>{role}</option>)}</NativeSelect></label>
      <label className="grid gap-2"><span className="lms-label">Campus</span><NativeSelect name="campusId" defaultValue={query.campusId ?? ''} disabled={campuses === 'unavailable'}><option value="">All</option>
        {query.campusId && (campuses === 'unavailable' || !campuses.some(row => row.documentId === query.campusId)) && <option value={query.campusId}>Current filter</option>}
        {campuses !== 'unavailable' && campuses.map(row => <option key={row.documentId} value={row.documentId}>{row.name}</option>)}</NativeSelect>
        {campuses === 'unavailable' && <><span className="lms-metadata">Campus filters are unavailable.</span>{query.campusId && <input type="hidden" name="campusId" value={query.campusId} />}</>}</label>
      <label className="grid gap-2"><span className="lms-label">Rows per page</span><NativeSelect name="pageSize" defaultValue={String(query.pageSize)}>{[25, 50, 100].map(size => <option key={size}>{size}</option>)}</NativeSelect></label>
      <div className="flex flex-wrap gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href="/admin/people">Clear filters</Link></div>
    </form>
    {can.grant && <details><summary className="lms-inline-link">Find a Tutor candidate</summary><form method="get" action="/admin/people" className="grid gap-3" aria-label="Find a Tutor candidate">
      <p>Use an exact email to find an existing eligible account. Granting a role never creates an identity.</p>
      <label className="grid gap-2"><span className="lms-label">Tutor candidate email</span><Input name="q" type="email" required maxLength={120} /></label><input type="hidden" name="role" value="Tutor" /><Button type="submit">Find a Tutor candidate</Button>
    </form></details>}
    <p className="lms-metadata">{page.data.length === 0 ? '0' : `${(page.pagination.page - 1) * page.pagination.pageSize + 1}–${(page.pagination.page - 1) * page.pagination.pageSize + page.data.length}`} of {page.pagination.total} {page.pagination.total === 1 ? 'person' : 'people'}</p>
    {!page.data.length ? <p>{candidate ? 'No eligible account matches that email. Ask the person who manages accounts to check it.' : query.q || query.role || query.campusId ? 'No people match these filters.' : 'No LMS people yet. Approved enrolments and existing LMS roles will appear here.'}</p>
      : <ul aria-label="People" className="grid min-w-0 gap-3">{page.data.map(person => <li key={person.documentId} className="lms-card grid min-w-0 gap-3 p-4">
        {candidate && !person.lmsRoles.some(role => ['Tutor', 'Parent', 'LMS Administrator'].includes(role)) ? <p className="break-words font-medium">{person.displayName}</p> : <Link className="lms-inline-link break-words font-medium" href={personHref(person.documentId, back)}>{person.displayName}</Link>}
        <p className="break-words">{person.email}</p><p>Account status: {person.accountStatus === 'active' ? 'Active' : 'Inactive'}</p>
        <div className="flex flex-wrap gap-2">{person.lmsRoles.map(role => <Badge key={role}>{role}</Badge>)}</div>
        {candidate && <TutorForm person={person} canGrant={can.grant} canRevoke={can.revoke} self={Boolean(selfEmail && selfEmail.toLowerCase() === person.email.toLowerCase())} />}
      </li>)}</ul>}
    <nav aria-label="People pagination" className="flex flex-wrap gap-4">{query.page > 1 && <Link className="lms-inline-link" href={peopleHref({ ...query, page: query.page - 1 })}>Previous page</Link>}
      {page.pagination.hasMore && <Link className="lms-inline-link" href={peopleHref({ ...query, page: query.page + 1 })}>Next page</Link>}</nav>
  </div>;
}
export function PersonView({ person, can, back, campuses = 'unavailable', family = false, history = false }: { family?: boolean; history?: boolean; person: PersonDetail; can: PeoplePermissions; back: string; campuses?: Reference[] | 'unavailable' }) {
  return <div className="grid min-w-0 gap-6"><Link className="lms-inline-link" href={back}>Return to People</Link>
    <PersonNavigation personId={person.documentId} back={back} current="Overview" family={Boolean(person.learnerProfile) && family} history={Boolean(person.learnerProfile) && history} />
    <section aria-label="Account details" className="lms-card grid min-w-0 gap-3 p-4"><h2 className="lms-section-title">Account details</h2>
      <p>Account names, email and sign-in status are managed by the person who manages accounts.</p><dl className="grid gap-2 break-words"><dt>Name</dt><dd>{person.displayName}</dd><dt>Email</dt><dd>{person.email}</dd><dt>Account status</dt><dd>{person.accountStatus === 'active' ? 'Active' : 'Inactive'}</dd></dl>
      <div className="flex flex-wrap gap-2">{person.lmsRoles.map(role => <Badge key={role}>{role}</Badge>)}</div>
      <TutorForm person={person} canGrant={can.grant} canRevoke={can.revoke} self={can.self} hasLearnerProfile={Boolean(person.learnerProfile)} />
    </section>
    <section aria-label="Learner profile" className="lms-card grid min-w-0 gap-3 p-4"><h2 className="lms-section-title">Learner profile</h2>
      {!person.learnerProfile ? <p>This person has no learner profile.</p> : <><p>Guardian contact details do not grant access to the learner&apos;s records.</p>
        <dl className="grid gap-2 break-words">{Object.entries({ contactPhone: 'Contact phone', guardianName: 'Guardian name', guardianEmail: 'Guardian email', guardianPhone: 'Guardian phone', gender: 'Gender', dateOfBirth: 'Date of birth', homeAddress: 'Home address', daySchool: 'Day school', daySchoolLevel: 'Year level' }).map(([key, label]) => <div key={key}><dt className="lms-label">{label}</dt><dd>{profileText(key, person.learnerProfile?.[key as keyof typeof person.learnerProfile])}</dd></div>)}<div><dt className="lms-label">Campus</dt><dd>{!person.learnerProfile.campusId ? 'Not recorded' : campuses === 'unavailable' ? 'Campus details are unavailable.' : campuses.find(row => row.documentId === person.learnerProfile?.campusId)?.name ?? 'Campus details are unavailable.'}</dd></div></dl>
        {can.profile && !can.self && <Link className="lms-inline-link" href={personHref(person.documentId, back, '/edit')}>Edit learner profile</Link>}
        {can.profile && can.self && <p>You can&apos;t make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.</p>}</>}
    </section>
  </div>;
}
function profileText(key: string, value: string | undefined): string {
  if (!value) return 'Not recorded';
  if (key === 'daySchoolLevel') return `Year ${value.slice(1)}`;
  if (key === 'gender') return ({ MALE: 'Male', FEMALE: 'Female', NON_BINARY: 'Non-binary', PREFER_NOT_TO_SAY: 'Prefer not to say' } as Record<string, string>)[value] ?? 'Not recorded';
  return value;
}
