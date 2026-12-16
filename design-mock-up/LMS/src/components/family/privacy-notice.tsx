import * as React from 'react';
import { cn } from '@/lib/cn';

/*
  The enrolment privacy notice: one source for the sheet on /enrol and the
  reading page at /enrol/privacy. Invented wording for the mock-up.
*/

export const PRIVACY_VERSION = '3';
export const PRIVACY_UPDATED = '12 October 2026';

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: 'What we collect',
    body: (
      <>
        <p>
          Your name, email, phone and relationship to each child. For each child: their name, date of birth, year, school,
          the subjects you are interested in and, if they have one, their own email.
        </p>
        <p>
          Once a child starts, we also keep their work, marks, test answers and attendance, and the consents you give or
          withdraw.
        </p>
      </>
    ),
  },
  {
    title: 'Who sees it',
    body: (
      <ul>
        <li>Your child sees their own work, results, timetable and attendance.</li>
        <li>You see the same for each child linked to your account, and their consents.</li>
        <li>Tutors see the children in the classes they teach. Notes tutors write about attendance stay between tutors.</li>
        <li>Centre staff see what they need to run classes. Every time they open a record, it is logged.</li>
      </ul>
    ),
  },
  {
    title: 'AI-assisted marking',
    body: (
      <p>
        Only with your consent, a tutor can ask for AI-suggested feedback on a piece of writing. The suggestion goes to the
        tutor, never to your child, and the tutor always reads the work and decides the mark. Without consent, tutors mark on
        their own. You can give or withdraw consent at any time under My children.
      </p>
    ),
  },
  {
    title: 'How long we keep it',
    body: (
      <ul>
        <li>Work, marks and attendance: while your child is enrolled, then 2 years.</li>
        <li>Consents and family links: for as long as the records they apply to.</li>
        <li>Records of who opened what: 24 months.</li>
        <li>An enrolment that is not approved: 6 months, then deleted.</li>
      </ul>
    ),
  },
  {
    title: 'Your choices',
    body: (
      <p>
        You can ask to see, correct or delete what we hold about you or your children. Ask at the front desk or reply to
        any email from the centre. We answer within 30 days.
      </p>
    ),
  },
];

export function PrivacyNotice({ headingLevel = 2, className }: { headingLevel?: 2 | 3; className?: string }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={cn('flex flex-col gap-7', className)}>
      {sections.map((s, i) => (
        <section key={s.title} aria-labelledby={`privacy-${i}`}>
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-xs text-muted" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <H id={`privacy-${i}`} className="font-serif text-lg font-medium tracking-tight text-ink">
              {s.title}
            </H>
          </div>
          <div className="mt-2 space-y-2 text-[0.9375rem] leading-relaxed text-ink-2 [&_li]:ml-4 [&_li]:list-disc [&_li]:pl-1 [&_li]:marker:text-faint [&_ul]:space-y-1.5">
            {s.body}
          </div>
        </section>
      ))}
    </div>
  );
}
