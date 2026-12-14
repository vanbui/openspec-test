import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { PRIVACY_NOTICE_VERSION } from '@/features/enrolment/enrolment-schema';

export const metadata: Metadata = { title: 'Privacy notice | IdamBox LMS' };

/** UI20-12: the notice the family form accepts, from docs/privacy/lms-retention.md (lms-phase-20-families-consent item 11). */
export default function PrivacyNoticePage() {
  return <section className="lms-enrol-card grid gap-6" aria-labelledby="privacy-title">
    <PageHeader title="How we use and keep your family's information" headingId="privacy-title" lead={`Privacy notice, version ${PRIVACY_NOTICE_VERSION}`} />
    <section className="grid gap-2"><h2 className="lms-section-title">What we collect</h2>
      <p>Your name, email and phone; each child&apos;s name, date of birth, year level, school, campus and email if they have one; and the consents you choose.</p></section>
    <section className="grid gap-2"><h2 className="lms-section-title">Who sees it</h2>
      <ul className="grid list-disc gap-1 pl-6">
        <li>Your child sees their own classes, work and published marks.</li>
        <li>You see only your own children: their sessions, due work, published marks and feedback, attendance and progress.</li>
        <li>Tutors see the learners in the classes they teach.</li>
        <li>Centre staff see learner records in the administration panel, and every opening is recorded.</li>
      </ul></section>
    <section className="grid gap-2"><h2 className="lms-section-title">AI-assisted marking</h2>
      <p>With your consent, a Tutor can ask the AI marking assistant for suggested feedback on your child&apos;s writing. The Tutor always reviews and decides the mark, and nothing from the assistant reaches your child unless the Tutor publishes it. Without your consent, the assistant is never used for your child. You can give or withdraw consent at any time.</p></section>
    <section className="grid gap-2"><h2 className="lms-section-title">How long we keep it</h2>
      <ul className="grid list-disc gap-1 pl-6">
        <li>Records of who opened your child&apos;s records: 24 months, then deleted automatically.</li>
        <li>Consents and their history, and links between you and your children: while your child&apos;s records exist.</li>
        <li>Enrolment details, work, marks and attendance: while your child is enrolled with the centre, or until you ask the centre to remove them.</li>
      </ul></section>
    <p><Link className="lms-inline-link inline-flex min-h-11 items-center" href="/enrol">Back to enrolment</Link></p>
  </section>;
}
