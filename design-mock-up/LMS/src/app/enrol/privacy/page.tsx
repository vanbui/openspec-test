'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/kit/page';
import { PRIVACY_UPDATED, PRIVACY_VERSION, PrivacyNotice } from '@/components/family/privacy-notice';
import { usePageTitle } from '@/lib/use-title';

export default function PrivacyPage() {
  usePageTitle('Privacy notice');
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-8 sm:px-6 lg:pt-12">
      <Link href="/enrol" className="link mb-6 inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to enrolment
      </Link>
      <PageHeader
        eyebrow={`Privacy notice · version ${PRIVACY_VERSION} · updated ${PRIVACY_UPDATED}`}
        title="How we use and keep your family’s information"
        description="What the learning centre collects when you enrol, who can see it and how long it is kept."
      />
      <PrivacyNotice />
      <div className="mt-10 border-t border-line pt-6">
        <Link href="/enrol" className="link inline-flex items-center gap-1.5 text-sm">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to enrolment
        </Link>
      </div>
    </div>
  );
}
