'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { EmptyState, Page, PageHeader } from '@/components/csrm/page';
import { RecordNotFound } from '@/components/csrm/gates';
import { RequestForm } from '@/components/request/request-form';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { submitRequest, updateRequest, type RequestFields } from '@/lib/actions';
import { mutate, useDB, useSession } from '@/lib/store';

export default function EditRequestPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const router = useRouter();
  const toast = useToast();
  const r = db.requests.find((x) => x.id === id);
  if (!r) return <RecordNotFound noun="request" back="/app/requests" backLabel="All requests" />;

  const crumbs = [
    { label: 'Requests', href: '/app/requests' },
    { label: r.number, href: `/app/requests/${r.id}` },
    { label: 'Edit' },
  ];

  if (r.status !== 'DRAFT' || r.requestorId !== me.id) {
    return (
      <Page width="read">
        <PageHeader crumbs={crumbs} eyebrow={r.number} title={r.title} />
        <EmptyState
          icon={Lock}
          title={r.requestorId !== me.id ? 'Only the requestor can edit this' : 'Submitted requests are locked'}
          body={
            r.requestorId !== me.id
              ? 'Add a note on the request instead.'
              : 'Security is working from what you sent. Add a note if something has changed, or ask security to return it to draft.'
          }
          action={
            <Button asChild variant="outline">
              <Link href={`/app/requests/${r.id}`}>Back to request</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  const { title, description, assessmentType, division, businessUnit, businessPurpose, businessCriticality, thirdPartyInvolvement, thirdPartyDetails, regulatoryRequirements, systemIds, assetIds, dueDate } = r;
  const initial: RequestFields = { title, description, assessmentType, division, businessUnit, businessPurpose, businessCriticality, thirdPartyInvolvement, thirdPartyDetails, regulatoryRequirements, systemIds, assetIds, dueDate };

  return (
    <Page width="read">
      <PageHeader crumbs={crumbs} eyebrow={`${r.number} · Draft`} title="Edit request" description={r.infoRequested ? `Security asked: ${r.infoRequested}` : undefined} />
      <RequestForm
        db={db}
        initial={initial}
        onSaveDraft={(f) => {
          mutate((d) => updateRequest(d, r.id, f));
          toast({ tone: 'success', title: 'Draft saved' });
          router.push(`/app/requests/${r.id}`);
        }}
        onSubmit={(f) => {
          mutate((d) => {
            updateRequest(d, r.id, f);
            submitRequest(d, r.id, me.id);
          });
          toast({ tone: 'success', title: 'Request submitted', body: 'Security will pick it up and let you know what comes next.' });
          router.push(`/app/requests/${r.id}`);
        }}
      />
    </Page>
  );
}
