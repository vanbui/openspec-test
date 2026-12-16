'use client';

import { Section } from '@/components/kit/page';
import { useChild } from '@/components/family/child-context';
import { WorkList } from '@/components/work/work-list';
import { workRows } from '@/components/work/rows';
import { useDB } from '@/lib/store';

/*
  The child's work, read-only: the same list and the same labels the child
  sees, without links or actions (a parent can't open the child's work).
*/
export default function ChildWorkPage() {
  const db = useDB();
  const { child } = useChild();
  const rows = workRows(db, child.id);
  return (
    <Section
      index="01"
      title="Work"
      description={`Homework and tests from ${child.firstName}’s classes, most urgent first, with the labels ${child.firstName} sees.`}
    >
      <WorkList rows={rows} readOnly who={child.firstName} caption={`${child.firstName}’s work`} />
    </Section>
  );
}
