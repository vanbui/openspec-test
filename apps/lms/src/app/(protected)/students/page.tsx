import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState, FailureNotice, LiveMessage } from '@/features/shell/states';
import { getTutorRosters } from '@/features/tutor/roster-service';
import { needsFollowUp, reasonText, studentDirectory } from '@/features/tutor/roster-model';

const queryText = (value: string | string[] | undefined) => typeof value === 'string' ? value.trim().slice(0, 100) : '';

/** Students (P18-21, UI18-17): every Student in the Tutor's current classes, once each; a GET form filters without JS. */
export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const rosters = await getTutorRosters('/students');
  if (!rosters.applicable) notFound();
  const name = queryText(query.q), followUp = query.followUp === '1';
  const everyone = studentDirectory(rosters.rosters, new Date());
  const rows = everyone.filter(row => (!name || row.name.toLocaleLowerCase('en-AU').includes(name.toLocaleLowerCase('en-AU'))) && (!followUp || needsFollowUp(row.reasons)));
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="Students" lead="Everyone in your classes this term." headingTabIndex={-1} />
    <form method="get" action="/students" role="search" aria-label="Find a Student" className="flex min-w-0 flex-wrap items-end gap-4">
      <div className="grid min-w-0 flex-1 basis-60 gap-2"><Label htmlFor="student-name">Find a Student</Label><Input id="student-name" name="q" defaultValue={name} autoComplete="off" /></div>
      <label className="lms-choice-row" htmlFor="follow-up-only"><input id="follow-up-only" type="checkbox" name="followUp" value="1" defaultChecked={followUp} className="lms-native-choice" /><span>Needs follow-up only</span></label>
      <Button type="submit" variant="outline">Show Students</Button>
    </form>
    {rosters.failedClasses > 0 && <FailureNotice message={`We couldn’t load ${rosters.failedClasses} of your classes. Please try again.`}><Link className="lms-inline-link" href="/students" prefetch={false}>Retry Students</Link></FailureNotice>}
    {rosters.truncated && <p className="lms-metadata">Showing Students in 25 of your classes.</p>}
    <LiveMessage className="lms-metadata">{rows.length} {rows.length === 1 ? 'Student' : 'Students'} shown</LiveMessage>
    {rows.length > 0 ? <ul aria-label="Students" className="grid min-w-0 gap-3">{rows.map(row => <li key={row.studentId} className="min-w-0">
      <Card className="grid gap-2">
        <h2 className="lms-section-title"><Link className="lms-inline-link" href={row.classes.length === 1 ? `/students/${row.studentId}?classId=${row.classes[0].classId}` : `/students/${row.studentId}`}>{row.name}</Link></h2>
        <p className="lms-metadata">{row.classes.map(item => item.className).join(' · ')}</p>
        {needsFollowUp(row.reasons) && <p><Badge tone="warning">{reasonText(row.reasons)}</Badge></p>}
      </Card>
    </li>)}</ul> : everyone.length === 0 ? rosters.failedClasses === 0 && !rosters.truncated && <EmptyState title="No Students yet" message="No Students in your classes yet." />
      : <EmptyState title="No Students match" message="No Students match. Change the name or clear the filter." action={<Link className="lms-inline-link" href="/students">Clear filters</Link>} />}
  </div>;
}
