'use client';

import * as React from 'react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystHome } from '@/components/home/analyst-home';
import { Tracker } from '@/components/home/tracker';
import { useDB, useSession } from '@/lib/store';
import { workFor } from '@/lib/work';
import { TODAY } from '@/lib/format';

/*
  Home takes its shape from the pipeline.
  - Security analyst: the Flow board (components/home/flow-board.tsx).
  - Requestor, risk owner, executive approver: the Tracker (components/home/tracker.tsx).
*/

function greeting() {
  const h = TODAY.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomePage() {
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const work = React.useMemo(() => workFor(db, me), [db, me]);
  const dateLine = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }).format(TODAY);

  return (
    <Page width={isAnalyst ? 'wide' : 'read'}>
      <PageHeader eyebrow={dateLine} title={`${greeting()}, ${me.name.split(' ')[0]}`} />
      {isAnalyst ? <AnalystHome work={work} /> : <Tracker work={work} />}
    </Page>
  );
}
