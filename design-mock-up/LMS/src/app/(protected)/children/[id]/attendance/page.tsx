'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useChild } from '@/components/family/child-context';
import { AttendanceView } from '@/components/schedule/attendance';
import { useDB } from '@/lib/store';

/* The child's attendance: the same view the child has. Tutor notes are never shown. */
export default function ChildAttendancePage() {
  return (
    <React.Suspense fallback={null}>
      <ChildAttendance />
    </React.Suspense>
  );
}

function ChildAttendance() {
  const db = useDB();
  const { child } = useChild();
  const classParam = useSearchParams().get('class');
  return <AttendanceView db={db} studentId={child.id} classParam={classParam} who={{ name: child.firstName, self: false }} />;
}
