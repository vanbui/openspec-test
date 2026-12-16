'use client';

import { useParams } from 'next/navigation';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { RollEditor } from '@/components/schedule/roll-editor';
import { classById } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

/* Take the roll: tutors of the session's class only */
export default function RollPage() {
  usePageTitle('Roll');
  return (
    <RoleOnly roles={['tutor']}>
      <RollRoute />
    </RoleOnly>
  );
}

function RollRoute() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const s = db.sessions.find((x) => x.id === id);
  const c = s ? classById(db, s.classId) : undefined;
  if (!s || !c || !c.tutorIds.includes(me.id)) {
    return <RecordNotFound noun="roll" back="/timetable" backLabel="Timetable" />;
  }
  return <RollEditor key={s.id} db={db} s={s} c={c} me={me} />;
}
