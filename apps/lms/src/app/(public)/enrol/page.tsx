import type { Metadata } from 'next';
import Link from 'next/link';
import { FamilyEnrolmentForm } from '@/features/enrolment/family-form';
import { createEnrolmentService } from '@/features/enrolment/enrolment-service';
import { requestClientAddress } from '@/lib/api/client-address';
import { submitEnrolment } from './actions';
import { PageHeader } from '@/components/page/page-header';
import { EmptyState, UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Enrol | IdamBox LMS' };

export default async function EnrolPage() {
  const choices = await createEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL, clientAddress: await requestClientAddress() }).choices();
  return <section className="lms-enrol-card" aria-labelledby="enrol-title">
      <PageHeader title="Enrol at a learning centre" headingId="enrol-title" />
      <p className="lms-sign-in-lead">Tell us about you and your children, choose a campus and your consents. The centre reviews every enrolment and sends sign-in details by email.</p>
      {choices.status === 'available'
        ? choices.data.campuses.length
          ? <FamilyEnrolmentForm action={submitEnrolment} campuses={choices.data.campuses} classes={choices.data.classes} classesTruncated={choices.data.classesTruncated} />
          : <EmptyState message="Enrolment is not open at any campus right now. Please check back later." />
        : <UnavailableSection announce="status" message={choices.status === 'rate-limited' ? 'Too many requests. Please try again later.' : 'Enrolment is unavailable right now. Please try again later.'}
          action={<Link className="lms-inline-link" href="/enrol">Try again</Link>} />}
      <p className="lms-sign-in-note">Already enrolled? <Link className="lms-inline-link" href="/sign-in">Sign in</Link></p>
    </section>;
}
