'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Dot, Page, PageHeader } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { BadgeOf, Prose } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { fmtDate, fmtDuration } from '@/lib/format';
import type { Video } from '@/lib/types';
import { classForViewer, videoBadge, videoKindLabel } from './shared';
import { VideoPlayer } from './video-player';

/* The page behind /recordings/[id] and /homework-videos/[id]: same screen, two kinds. */

export function VideoRecordPage({ kind }: { kind: Video['kind'] }) {
  return (
    <RoleOnly roles={['student', 'tutor']}>
      <VideoRecord kind={kind} />
    </RoleOnly>
  );
}

function VideoRecord({ kind }: { kind: Video['kind'] }) {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const v = db.videos.find((x) => x.id === id && x.kind === kind);
  const c = v ? classForViewer(db, me, v.classId) : null;
  usePageTitle(v && c ? v.title : videoKindLabel[kind]);
  const noun = kind === 'RECORDING' ? 'recording' : 'video';
  if (!v || !c) return <RecordNotFound noun={noun} back="/classes" backLabel="All classes" />;
  const mod = db.modules.find((m) => m.id === v.moduleId);
  const b = videoBadge(v);

  return (
    <Page width="read">
      <PageHeader
        crumbs={[
          { label: 'Classes', href: '/classes' },
          { label: c.name, href: `/classes/${c.id}` },
          { label: v.title },
        ]}
        eyebrow={mod ? `${videoKindLabel[kind]} · Module ${mod.order}: ${mod.title}` : videoKindLabel[kind]}
        title={v.title}
        meta={
          <>
            {b ? <BadgeOf b={b} /> : null}
            <span>Uploaded {fmtDate(v.uploaded)}</span>
            <Dot />
            <span>{fmtDuration(v.durationSec)}</span>
          </>
        }
      />
      <div className="mx-auto max-w-4xl">
        <VideoPlayer video={v} hue={c.hue} />
        {v.description ? (
          <div className="mt-6">
            <h2 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">About this {noun}</h2>
            <Prose text={v.description} />
          </div>
        ) : null}
        <div className="mt-8">
          <Button asChild variant="ghost">
            <Link href={`/classes/${c.id}`}>
              <ArrowLeft aria-hidden="true" />
              Back to {c.name}
            </Link>
          </Button>
        </div>
      </div>
    </Page>
  );
}
