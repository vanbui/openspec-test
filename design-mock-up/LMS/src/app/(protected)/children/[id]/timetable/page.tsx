'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useChild } from '@/components/family/child-context';
import { WeekTimetable } from '@/components/schedule/week-timetable';
import { parseWeek, THIS_WEEK } from '@/components/schedule/time';
import { classesOfStudent } from '@/lib/domain';
import { useDB } from '@/lib/store';

/* The child's week, read-only: same grid as the student's, no Join, no roll */
export default function ChildTimetablePage() {
  return (
    <React.Suspense fallback={null}>
      <ChildTimetable />
    </React.Suspense>
  );
}

function ChildTimetable() {
  const db = useDB();
  const { child } = useChild();
  const week = parseWeek(useSearchParams().get('week'));
  const base = `/children/${child.id}/timetable`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-2">
        {child.firstName}’s classes for the week, with any cancelled or moved sessions marked. Times are Sydney time.
      </p>
      <WeekTimetable
        db={db}
        classIds={classesOfStudent(db, child.id).map((c) => c.id)}
        week={week}
        hrefFor={(m) => (m === THIS_WEEK ? base : `${base}?week=${m}`)}
        mode="parent"
        personId={child.id}
      />
    </div>
  );
}
