import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { EnrolmentForm } from '@/features/enrolment/enrolment-form';
import { createEnrolmentService } from '@/features/enrolment/enrolment-service';
import { submitEnrolment } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Enrol | IdamBox LMS' };

export default async function EnrolPage() {
  const choices = await createEnrolmentService({ baseUrl: process.env.LMS_API_BASE_URL }).choices();
  return <main className="lms-enrol">
    <section className="lms-enrol-card" aria-labelledby="enrol-title">
      <h1 id="enrol-title">Enrol at a learning centre</h1>
      <p className="lms-sign-in-lead">Tell us about the learner and choose a campus. The centre reviews every enrolment and sends sign-in details by email.</p>
      {choices.status === 'available'
        ? choices.data.campuses.length
          ? <EnrolmentForm action={submitEnrolment} campuses={choices.data.campuses} classes={choices.data.classes} />
          : <p role="status">Enrolment is not open at any campus right now. Please check back later.</p>
        : <Alert>
          <CircleAlert className="lms-state-icon" aria-hidden="true" />
          <p>{choices.status === 'rate-limited' ? 'Too many requests. Please try again later.' : 'Enrolment is unavailable right now. Please try again later.'}</p>
          <Link className="lms-inline-link" href="/enrol">Try again</Link>
        </Alert>}
      <p className="lms-sign-in-note">Already enrolled? <Link className="lms-inline-link" href="/sign-in">Sign in</Link></p>
    </section>
  </main>;
}
