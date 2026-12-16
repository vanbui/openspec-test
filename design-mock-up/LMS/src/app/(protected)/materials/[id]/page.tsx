'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import { Dot, Page, PageHeader } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { PdfViewer } from '@/components/learn/pdf-viewer';
import { classForViewer, sizeText } from '@/components/learn/shared';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { plural } from '@/lib/format';

export default function MaterialPage() {
  return (
    <RoleOnly roles={['student', 'tutor']}>
      <Material />
    </RoleOnly>
  );
}

function Material() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const m = db.materials.find((x) => x.id === id);
  const c = m ? classForViewer(db, me, m.classId) : null;
  usePageTitle(m && c ? m.title : 'Material');
  if (!m || !c) return <RecordNotFound noun="material" back="/classes" backLabel="All classes" />;
  const mod = db.modules.find((x) => x.id === m.moduleId);

  const download = () =>
    toast({
      tone: 'info',
      title: `Downloading ${m.fileName}`,
      body: 'In the product this saves the PDF to your device.',
    });

  return (
    <Page width="read">
      <PageHeader
        crumbs={[
          { label: 'Classes', href: '/classes' },
          { label: c.name, href: `/classes/${c.id}` },
          { label: m.title },
        ]}
        eyebrow={mod ? `Material · Module ${mod.order}: ${mod.title}` : 'Material'}
        title={m.title}
        description={m.description}
        meta={
          <>
            <span className="font-mono text-xs [overflow-wrap:anywhere]">{m.fileName}</span>
            <Dot />
            <span>{plural(m.pages, 'page')}</span>
            <Dot />
            <span>{sizeText(m.sizeKb)}</span>
          </>
        }
        actions={
          <Button variant="outline" onClick={download}>
            <Download aria-hidden="true" />
            Download PDF
          </Button>
        }
      />
      <PdfViewer material={m} />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost">
          <Link href={`/classes/${c.id}`}>
            <ArrowLeft aria-hidden="true" />
            Back to {c.name}
          </Link>
        </Button>
      </div>
    </Page>
  );
}
