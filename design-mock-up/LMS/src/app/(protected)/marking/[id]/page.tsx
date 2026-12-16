'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { RoleOnly } from '@/components/kit/gates';
import { MarkingWorkspace } from '@/components/teach/workspace';

export default function MarkingWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleOnly roles={['tutor']}>
      <Suspense fallback={null}>
        <MarkingWorkspace subId={id} />
      </Suspense>
    </RoleOnly>
  );
}
