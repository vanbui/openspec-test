'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound } from 'lucide-react';
import { DotField, HeroWord, Magnetic } from '@/components/kit/dot-field';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { Wordmark } from '@/components/shell/app-shell';
import { personas, people } from '@/lib/seed-reference';
import { signIn } from '@/lib/store';
import { useToast } from '@/components/ui/toast';
import type { PersonaKey } from '@/lib/types';

/*
  Sign-in is the one place the portfolio's showpieces live: the interactive
  dot field, the cursor-weighted heading, magnetic choices and the circular
  theme reveal. Everything past this page is a working tool.
*/
export default function SignInPage() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<PersonaKey | null>(null);

  const go = (key: PersonaKey) => {
    setBusy(key);
    signIn(key);
    router.push('/dashboard');
  };

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <DotField variant="hero" />
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Wordmark />
        <ThemeToggle reveal />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.1fr_minmax(0,26rem)] lg:gap-16">
        <div className="max-w-xl">
          <p className="rise mb-4 font-mono text-xs text-muted" style={{ ['--i' as string]: 0 }}>
            01 · Learning centre
          </p>
          <HeroWord
            text="Learning, in plain sight."
            className="rise font-serif text-5xl font-medium leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl"
          />
          <p className="rise mt-6 max-w-md text-base leading-relaxed text-ink-2" style={{ ['--i' as string]: 1 }}>
            What is due, what came back and when class starts, for students, families and tutors. One place, no hunting.
          </p>
          <p className="rise mt-8 flex items-center gap-2 text-xs text-muted" style={{ ['--i' as string]: 2 }}>
            <span className="pulse-dot" aria-hidden="true" />
            Design mock-up · invented data · nothing leaves this browser
          </p>
        </div>

        <section
          aria-labelledby="sign-in-title"
          className="rise rounded-2xl border border-line bg-card/90 p-5 shadow-pop backdrop-blur-sm sm:p-6"
          style={{ ['--i' as string]: 2 }}
        >
          <p className="font-mono text-xs text-muted">02</p>
          <h2 id="sign-in-title" className="mt-1 font-serif text-2xl font-medium tracking-tight text-ink">
            Sign in
          </h2>
          <p className="mt-1 text-sm text-muted">Pick a role to see the learning centre as that person.</p>

          <ul className="mt-5 flex flex-col gap-2">
            {personas.map((p) => {
              const who = people.find((x) => x.id === p.personId)!;
              return (
                <li key={p.key}>
                  <Magnetic strength={0.05}>
                    <button
                      type="button"
                      onClick={() => go(p.key)}
                      disabled={busy !== null}
                      className="group flex w-full items-center gap-3 rounded-xl border border-line-strong bg-card px-3.5 py-3 text-left transition-[border-color,background-color,scale] duration-150 hover:border-accent hover:bg-accent-soft active:scale-[0.98] disabled:opacity-60"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.6875rem] text-ink-2">
                        {who.initials}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{p.label}</span>
                        <span className="block truncate text-xs text-muted">
                          {who.name} · {who.title}
                        </span>
                      </span>
                      <ArrowRight
                        className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                        aria-hidden="true"
                      />
                    </button>
                  </Magnetic>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            or
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={() =>
              toast({
                tone: 'info',
                title: 'Single sign-on is not part of the mock-up',
                body: 'In the product this goes to the IdamBox sign-in page. Pick a role above instead.',
              })
            }
            className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-card text-sm font-medium text-ink-2 transition-[border-color,color,scale] duration-150 hover:border-accent hover:text-accent active:scale-95"
          >
            <KeyRound className="size-4" aria-hidden="true" />
            Single sign-on
          </button>
        </section>
      </main>
    </div>
  );
}
