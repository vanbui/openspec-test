'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, KeyRound, MessageSquareText, Send } from 'lucide-react';
import { Card, EmptyState, Facts, Page, PageHeader, Section } from '@/components/kit/page';
import { ClassDot, placeText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { relationshipLabel } from '@/components/family/child-context';
import { requestProfileChange } from '@/lib/actions';
import { childrenOf, classesOfStudent, classesOfTutor, isPast } from '@/lib/domain';
import { fmtDate, fmtLong, fmtShort, plural } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { DB, Person } from '@/lib/types';

/*
  Profile, by role: a student sees their learner details, a parent their
  contact details and family, a tutor their classes. Everyone can ask the
  centre for a change; sign-in details stay with IdamBox.
*/

const NP = 'Not provided';
const or = (v?: string | null) => (v && v.trim() ? v : <span className="text-muted">{NP}</span>);

export default function ProfilePage() {
  usePageTitle('Profile');
  const db = useDB();
  const { me, isTutor, isParent } = useSession();
  const [asking, setAsking] = React.useState(false);
  const request = [...db.changeRequests].filter((r) => r.personId === me.id).sort((a, b) => b.at.localeCompare(a.at))[0];

  const askButton = (
    <Button size="sm" onClick={() => setAsking(true)}>
      <MessageSquareText aria-hidden="true" />
      Ask for a change
    </Button>
  );

  return (
    <Page>
      <PageHeader
        eyebrow={me.title}
        title="Profile"
        description={
          isTutor
            ? 'Your details and the classes you teach.'
            : isParent
              ? 'Your contact details and the children linked to your account.'
              : 'The details the centre keeps about you as a learner.'
        }
      />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
          {request ? (
            <p className="flex items-start gap-2.5 rounded-2xl border border-info-line bg-info-bg px-4 py-3 text-sm text-info-fg" role="status">
              <Send className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-medium">Requested {fmtShort(request.at)}:</span> “{request.message}” The centre updates your
                details and lets you know.
              </span>
            </p>
          ) : null}

          {isTutor ? (
            <TutorProfile db={db} me={me} action={askButton} />
          ) : isParent ? (
            <ParentProfile db={db} me={me} action={askButton} />
          ) : (
            <StudentProfile db={db} me={me} action={askButton} />
          )}
        </div>

        <aside aria-label="Sign-in" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <KeyRound className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Sign-in</h2>
                <dl className="mt-2">
                  <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Email</dt>
                  <dd className="mt-1 text-sm text-ink [overflow-wrap:anywhere]">{me.email}</dd>
                </dl>
                <p className="mt-3 text-sm text-ink-2">
                  Your email and password are managed by IdamBox, the sign-in your centre uses. Change them there, or ask the
                  centre if you can’t sign in.
                </p>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <ChangeDialog open={asking} onOpenChange={setAsking} me={me} />
    </Page>
  );
}

function StudentProfile({ db, me, action }: { db: DB; me: Person; action: React.ReactNode }) {
  const classes = classesOfStudent(db, me.id).filter((c) => !isPast(c));
  const campus = db.campuses.find((c) => c.id === me.campusId)?.name;
  return (
    <>
      <Section index="01" title="Learner details" actions={action}>
        <Card className="p-5">
          <Facts
            items={[
              { label: 'Name', value: me.name },
              { label: 'Year', value: me.yearLevel ? `Year ${me.yearLevel}` : or(null) },
              { label: 'School', value: or(me.school) },
              { label: 'Date of birth', value: me.dob ? fmtLong(`${me.dob}T12:00:00+10:00`) : or(null) },
              { label: 'Phone', value: or(me.phone) },
              { label: 'Campus', value: or(campus) },
            ]}
          />
        </Card>
      </Section>
      <Section index="02" title="Classes">
        {classes.length ? (
          <ClassList classes={classes} />
        ) : (
          <EmptyState
            title="You’re not in a class yet"
            body="The centre adds you to classes once your enrolment is approved. They show up here and on Home."
          />
        )}
      </Section>
    </>
  );
}

function ParentProfile({ db, me, action }: { db: DB; me: Person; action: React.ReactNode }) {
  const kids = childrenOf(db, me.id);
  return (
    <>
      <Section index="01" title="Contact details" actions={action}>
        <Card className="p-5">
          <Facts
            items={[
              { label: 'Name', value: me.name },
              { label: 'Email', value: me.email },
              { label: 'Phone', value: or(me.phone) },
              { label: 'Children linked', value: kids.length ? plural(kids.length, 'child', 'children') : NP },
            ]}
          />
        </Card>
      </Section>
      <Section index="02" title="Family">
        {kids.length ? (
          <Card>
            <ul>
              {kids.map(({ child, link }) => (
                <li key={child.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/children/${child.id}`}
                    className="group flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-hover sm:px-5"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.6875rem] text-ink-2">
                      {child.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink group-hover:text-accent">{child.name}</span>
                      <span className="block text-xs text-muted">
                        Year {child.yearLevel} · {relationshipLabel[link.relationship]} · linked {fmtDate(link.since)}
                      </span>
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <EmptyState
            title="No children are linked to your account"
            body="The centre links children once an enrolment is approved. Contact the centre if this looks wrong."
          />
        )}
      </Section>
    </>
  );
}

function TutorProfile({ db, me, action }: { db: DB; me: Person; action: React.ReactNode }) {
  const classes = classesOfTutor(db, me.id);
  const current = classes.filter((c) => !isPast(c));
  const campus = db.campuses.find((c) => c.id === me.campusId)?.name;
  return (
    <>
      <Section index="01" title="Your details" actions={action}>
        <Card className="p-5">
          <Facts
            items={[
              { label: 'Name', value: me.name },
              { label: 'Email', value: me.email },
              { label: 'Phone', value: or(me.phone) },
              { label: 'Campus', value: or(campus) },
            ]}
          />
        </Card>
      </Section>
      <Section index="02" title="Classes you teach">
        {current.length ? (
          <ClassList classes={current} showStudents />
        ) : (
          <EmptyState title="No classes this term" body="The centre links tutors to classes. Contact the centre if this looks wrong." />
        )}
      </Section>
    </>
  );
}

function ClassList({ classes, showStudents }: { classes: ReturnType<typeof classesOfTutor>; showStudents?: boolean }) {
  return (
    <Card>
      <ul>
        {classes.map((c) => (
          <li key={c.id} className="border-b border-line last:border-0">
            <Link
              href={`/classes/${c.id}`}
              className="group flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-hover sm:px-5"
            >
              <ClassDot hue={c.hue} className="size-2.5" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink group-hover:text-accent">{c.name}</span>
                <span className="block text-xs text-muted">
                  {c.schedule} · {placeText(c)}
                  {showStudents ? ` · ${plural(c.studentIds.length, 'student')}` : ''}
                </span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ChangeDialog({ open, onOpenChange, me }: { open: boolean; onOpenChange: (v: boolean) => void; me: Person }) {
  const toast = useToast();
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setText('');
      setError(null);
    }
  }, [open]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError('Write what should change.');
      document.getElementById('change-text')?.focus();
      return;
    }
    mutate((d) => requestProfileChange(d, me.id, text.trim()));
    toast({ tone: 'success', title: 'Request sent', body: 'The centre updates your details and lets you know.' });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Ask for a change"
      description="Tell the centre what is wrong or what has changed. Someone there updates your details."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="change-form">
            <Send aria-hidden="true" />
            Send request
          </Button>
        </>
      }
    >
      <form id="change-form" onSubmit={send} noValidate>
        <Field label="What should change?" id="change-text" hint="For example: “New mobile number: 0412 000 000”." error={error}>
          {(f) => (
            <Textarea
              {...f}
              value={text}
              maxLength={500}
              rows={4}
              onChange={(e) => {
                setText(e.target.value);
                if (error && e.target.value.trim()) setError(null);
              }}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
