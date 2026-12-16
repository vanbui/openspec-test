'use client';

import { useRouter } from 'next/navigation';
import { Page, PageHeader } from '@/components/csrm/page';
import { RequestForm, emptyRequest } from '@/components/request/request-form';
import { useToast } from '@/components/ui/toast';
import { createRequest } from '@/lib/actions';
import { mutate, useDB, useSession } from '@/lib/store';

export default function NewRequestPage() {
  const db = useDB();
  const { me } = useSession();
  const router = useRouter();
  const toast = useToast();
  const save = (submit: boolean) => (f: Parameters<typeof createRequest>[2]) => {
    let id = '';
    mutate((d) => {
      id = createRequest(d, me.id, f, submit);
    });
    toast(
      submit
        ? { tone: 'success', title: 'Request submitted', body: 'Security will pick it up and let you know what comes next.' }
        : { tone: 'success', title: 'Draft saved', body: 'Find it under Requests whenever you are ready.' },
    );
    router.push(`/app/requests/${id}`);
  };
  return (
    <Page width="read">
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/app/requests' }, { label: 'New' }]}
        eyebrow="New request"
        title="Ask security to assess a change"
        description="Four short steps. Save a draft at any point and come back to it."
      />
      <RequestForm db={db} initial={emptyRequest()} onSaveDraft={save(false)} onSubmit={save(true)} />
    </Page>
  );
}
