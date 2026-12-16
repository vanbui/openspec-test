'use client';

import * as React from 'react';
import Link from 'next/link';
import { Switch as RSwitch } from 'radix-ui';
import { Card, Section } from '@/components/kit/page';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useChild } from '@/components/family/child-context';
import { ConsentBadge } from '@/components/family/child-bits';
import { setConsent } from '@/lib/actions';
import { consentKinds, consentOf, consentStatus } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { mutate, useDB, useSession } from '@/lib/store';
import type { ConsentChange, ConsentKind } from '@/lib/types';

/*
  Consents as switches. Flipping one asks first, saying in plain words what
  changes, then records it straight away with the parent's name. Every
  change is listed under the consent it belongs to.
*/

type Pending = { kind: ConsentKind; to: 'GIVEN' | 'WITHDRAWN' };

const viaLabel: Record<ConsentChange['via'], string> = { PARENT: 'Parent', ENROLMENT: 'Enrolment', CENTRE: 'Centre' };

/** "AI-assisted marking" stays as is; "Photos and recordings" → "photos and recordings" */
const inSentence = (label: string) => (label.startsWith('AI') ? label : label.charAt(0).toLowerCase() + label.slice(1));

function personalise(text: string, name: string) {
  return text.replace(/your child’s/gi, `${name}’s`).replace(/your child/gi, name);
}

function consequence(kind: ConsentKind, to: Pending['to'], name: string) {
  if (kind === 'AI_MARKING') {
    return to === 'GIVEN'
      ? `${name}’s tutors can ask for AI-suggested feedback on ${name}’s writing. A tutor always reads the work and decides the mark.`
      : `Tutors can no longer ask for AI suggestions on ${name}’s writing. Marks already published don’t change.`;
  }
  if (kind === 'MEDIA') {
    return to === 'GIVEN'
      ? `${name} may appear in class photos and in recordings shared with ${name}’s class.`
      : `From now on, ${name} won’t appear in new class photos or recordings. Ask the centre if something already shared should come down.`;
  }
  return to === 'GIVEN'
    ? `The centre will send you messages about ${name}’s classes, sessions and work.`
    : `You’ll stop getting messages about ${name}’s classes, sessions and work, including timetable changes. Everything stays visible here.`;
}

export default function ChildConsentsPage() {
  const db = useDB();
  const { me } = useSession();
  const { child } = useChild();
  const toast = useToast();
  // The choice stays set while the dialog animates closed, so its text never blanks
  const [shown, setShown] = React.useState<Pending | null>(null);
  const [open, setOpen] = React.useState(false);
  const name = child.firstName;
  const shownKind = shown ? consentKinds.find((k) => k.kind === shown.kind)! : null;
  const ask = (p: Pending) => {
    setShown(p);
    setOpen(true);
  };

  const confirm = () => {
    if (!shown || !shownKind) return;
    mutate((d) => setConsent(d, child.id, shown.kind, shown.to, me.name));
    toast({
      tone: 'success',
      title: shown.to === 'GIVEN' ? 'Consent given' : 'Consent withdrawn',
      body: `${shownKind.label}, for ${name}. The change is in the history.`,
    });
    setOpen(false);
  };

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-12">
      <Section
        index="01"
        title={`Consents for ${name}`}
        description="A change takes effect straight away and is kept in the history. You can change your mind at any time."
        className="min-w-0"
      >
        <ul className="flex max-w-3xl flex-col gap-4">
          {consentKinds.map((k) => {
            const status = consentStatus(db, child.id, k.kind);
            const history = [...(consentOf(db, child.id, k.kind)?.history ?? [])].reverse();
            const id = `consent-${k.kind.toLowerCase()}`;
            return (
              <li key={k.kind}>
                <Card as="article" className="p-5" aria-labelledby={`${id}-title`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 id={`${id}-title`} className="text-[0.9375rem] font-medium text-ink">
                        {k.label}
                      </h3>
                      <p id={`${id}-desc`} className="mt-1 text-sm text-ink-2">
                        {personalise(k.body, name)}
                      </p>
                      <ConsentBadge db={db} studentId={child.id} kind={k.kind} className="mt-3" />
                    </div>
                    <ConsentSwitch
                      checked={status === 'GIVEN'}
                      labelledBy={`${id}-title`}
                      describedBy={`${id}-desc`}
                      onCheckedChange={(v) => ask({ kind: k.kind, to: v ? 'GIVEN' : 'WITHDRAWN' })}
                    />
                  </div>

                  <div className="mt-4 border-t border-line pt-3">
                    <h4 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">History</h4>
                    {history.length ? (
                      <table className="mt-2 w-full text-left text-xs">
                        <caption className="sr-only">
                          Changes to {inSentence(k.label)} for {name}, newest first
                        </caption>
                        <thead>
                          <tr className="text-muted">
                            <th scope="col" className="py-1 pr-3 font-normal">
                              Date
                            </th>
                            <th scope="col" className="py-1 pr-3 font-normal">
                              Change
                            </th>
                            <th scope="col" className="py-1 pr-3 font-normal">
                              Via
                            </th>
                            <th scope="col" className="py-1 font-normal">
                              By
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {history.map((h, i) => (
                            <tr key={`${h.at}-${i}`} className="border-t border-line align-top">
                              <td className="tabular whitespace-nowrap py-1.5 pr-3 font-mono text-ink-2">{fmtDate(h.at)}</td>
                              <td className={cn('py-1.5 pr-3 font-medium', h.status === 'GIVEN' ? 'text-success-fg' : 'text-warning-fg')}>
                                {h.status === 'GIVEN' ? 'Given' : 'Withdrawn'}
                              </td>
                              <td className="py-1.5 pr-3 text-ink-2">{viaLabel[h.via]}</td>
                              <td className="py-1.5 text-ink-2 [overflow-wrap:anywhere]">{h.by}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="mt-1.5 text-xs text-muted">No choice recorded yet. Use the switch to give consent.</p>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>

      <aside aria-label="About consents" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
        <Card className="p-5">
          <h2 className="font-serif text-lg font-medium tracking-tight text-ink">How consents work</h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-4 text-sm text-ink-2 marker:text-faint">
            <li>Each consent is recorded for {name} alone. Your other children keep their own.</li>
            <li>A change applies from the moment you confirm it.</li>
            <li>Every change is kept, with the date and who made it.</li>
            <li>Without consent for AI-assisted marking, tutors mark {name}’s writing on their own.</li>
          </ul>
          <Link href="/enrol/privacy" className="link mt-4 inline-block text-sm">
            How we use and keep your family’s information
          </Link>
        </Card>
      </aside>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title={
          shown && shownKind
            ? `${shown.to === 'GIVEN' ? 'Give' : 'Withdraw'} consent for ${inSentence(shownKind.label)}?`
            : ''
        }
        description={shown ? consequence(shown.kind, shown.to, name) : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={confirm}>
              {shown?.to === 'WITHDRAWN' ? 'Withdraw consent' : 'Give consent'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          This is recorded for {name} with your name, {me.name}, and today’s date.
        </p>
      </Dialog>
    </div>
  );
}

/* The kit's switch, with an aria description and a 44px hit area on touch screens */
function ConsentSwitch({
  checked,
  onCheckedChange,
  labelledBy,
  describedBy,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  labelledBy: string;
  describedBy: string;
}) {
  return (
    <RSwitch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full border border-field bg-inset transition-[background-color,border-color] duration-150 data-[state=checked]:border-accent data-[state=checked]:bg-accent pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-coarse:after:content-['']"
    >
      <RSwitch.Thumb className="block size-3.5 translate-x-[3px] rounded-full bg-field transition-[translate,background-color] duration-[250ms] ease-[var(--ease-out)] data-[state=checked]:translate-x-[17px] data-[state=checked]:bg-accent-ink" />
    </RSwitch.Root>
  );
}
