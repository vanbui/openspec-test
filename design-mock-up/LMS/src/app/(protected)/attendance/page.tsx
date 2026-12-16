'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { UserCheck } from 'lucide-react';
import { Dot, EmptyState, Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { AttendanceView, attendanceByClass } from '@/components/schedule/attendance';
import { attendanceRate, childrenOf } from '@/lib/domain';
import { plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function AttendancePage() {
  usePageTitle('Attendance');
  const { isParent, isTutor } = useSession();
  if (isParent && !isTutor) return <ParentPointer />;
  return (
    <RoleOnly roles={['student']} enrolled>
      <React.Suspense fallback={null}>
        <MyAttendance />
      </React.Suspense>
    </RoleOnly>
  );
}

function MyAttendance() {
  const db = useDB();
  const { me } = useSession();
  const classParam = useSearchParams().get('class');
  const current = attendanceByClass(db, me.id).filter((x) => !x.past);
  const rate = attendanceRate(current.flatMap((x) => x.rows));
  const upcoming = current.reduce((n, x) => n + x.upcoming, 0);

  return (
    <Page>
      <PageHeader
        title="Attendance"
        description="How often you’ve come to class, and every session your tutors have recorded."
        meta={
          <>
            {rate != null ? (
              <span>
                <span className="tabular font-medium text-ink">{rate}%</span> this term
              </span>
            ) : null}
            {rate != null && upcoming ? <Dot /> : null}
            {upcoming ? <span>{plural(upcoming, 'session')} to go</span> : null}
          </>
        }
      />
      <AttendanceView db={db} studentId={me.id} classParam={classParam} who={{ name: me.firstName, self: true }} />
    </Page>
  );
}

/* Parents read each child's attendance on the child's page */
function ParentPointer() {
  const db = useDB();
  const { me } = useSession();
  const kids = childrenOf(db, me.id);
  return (
    <Page>
      <h1 className="sr-only">Attendance</h1>
      <EmptyState
        icon={UserCheck}
        title="Attendance is on each child’s page"
        body="Pick a child to see how often they’ve come to class."
        className="mt-10"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {kids.map(({ child }) => (
              <Button key={child.id} asChild variant="outline">
                <Link href={`/children/${child.id}/attendance`}>{child.firstName}’s attendance</Link>
              </Button>
            ))}
          </div>
        }
      />
    </Page>
  );
}
