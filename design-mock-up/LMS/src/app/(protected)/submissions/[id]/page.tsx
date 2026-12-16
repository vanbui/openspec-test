'use client';

import { useParams } from 'next/navigation';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { Redirect } from '@/components/work/redirect';
import { classesOfTutor } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

/*
  An old link to a piece of writing. No screen of its own: the student goes
  to the homework page, the tutor to marking. Missing and not-yours look the
  same.
*/
export default function SubmissionPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me, isTutor } = useSession();
  usePageTitle('Your writing');
  const sub = db.submissions.find((s) => s.id === id);

  if (isTutor) {
    const hw = sub ? db.homework.find((h) => h.id === sub.homeworkId) : undefined;
    const mine = hw && classesOfTutor(db, me.id).some((c) => c.id === hw.classId);
    if (!sub || !mine || sub.status !== 'SUBMITTED') return <RecordNotFound noun="writing" back="/marking" backLabel="Go to marking" />;
    return <Redirect to={`/marking/${sub.id}`} />;
  }
  return (
    <RoleOnly roles={['student']} enrolled>
      {sub && sub.studentId === me.id ? (
        <Redirect to={`/homework/${sub.homeworkId}`} />
      ) : (
        <RecordNotFound noun="writing" back="/homework" backLabel="Back to writing homework" />
      )}
    </RoleOnly>
  );
}
