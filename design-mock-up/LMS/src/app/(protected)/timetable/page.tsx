'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarDays } from 'lucide-react';
import { EmptyState, Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { RollsToTake, WeekTimetable } from '@/components/schedule/week-timetable';
import { parseWeek, THIS_WEEK } from '@/components/schedule/time';
import { childrenOf, classesOfStudent, classesOfTutor } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

const hrefFor = (monday: string) => (monday === THIS_WEEK ? '/timetable' : `/timetable?week=${monday}`);

export default function TimetablePage() {
  usePageTitle('Timetable');
  const { isParent, isTutor } = useSession();
  if (isParent && !isTutor) return <ParentPointer />;
  return (
    <RoleOnly roles={['student', 'tutor']} enrolled>
      <React.Suspense fallback={null}>
        <Timetable />
      </React.Suspense>
    </RoleOnly>
  );
}

function Timetable() {
  const db = useDB();
  const { me, isTutor } = useSession();
  const week = parseWeek(useSearchParams().get('week'));
  const classes = isTutor ? classesOfTutor(db, me.id) : classesOfStudent(db, me.id);

  return (
    <Page>
      <PageHeader
        title="Timetable"
        description={
          isTutor
            ? 'Your teaching week, with the roll for each session. Times are Sydney time.'
            : 'Your classes for the week, with any changes marked. Times are Sydney time.'
        }
      />
      <div className="flex flex-col gap-8">
        {isTutor ? <RollsToTake db={db} tutorId={me.id} /> : null}
        <WeekTimetable
          db={db}
          classIds={classes.map((c) => c.id)}
          week={week}
          hrefFor={hrefFor}
          mode={isTutor ? 'tutor' : 'student'}
          personId={me.id}
        />
      </div>
    </Page>
  );
}

/* Parents read each child's week on the child's page */
function ParentPointer() {
  const db = useDB();
  const { me } = useSession();
  const kids = childrenOf(db, me.id);
  return (
    <Page>
      <h1 className="sr-only">Timetable</h1>
      <EmptyState
        icon={CalendarDays}
        title="Timetables are on each child’s page"
        body="Pick a child to see their week, with any cancelled or moved sessions marked."
        className="mt-10"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {kids.map(({ child }) => (
              <Button key={child.id} asChild variant="outline">
                <Link href={`/children/${child.id}/timetable`}>{child.firstName}’s timetable</Link>
              </Button>
            ))}
          </div>
        }
      />
    </Page>
  );
}
