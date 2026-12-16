'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileQuestion, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, Page } from '@/components/kit/page';
import { useDB, useSession } from '@/lib/store';
import { isEnrolled } from '@/lib/domain';
import type { Role } from '@/lib/types';

/*
  Shared guards so every screen answers the same way when the viewer's role
  can't use it, or when a record number doesn't exist.
*/

const roleName: Record<Role, string> = { student: 'students', tutor: 'tutors', parent: 'parents' };
const personaFor: Record<Role, string> = { student: 'Student', tutor: 'Tutor', parent: 'Parent' };

/** Shows the page only to the given roles (enrolled students when `enrolled`) */
export function RoleOnly({
  roles,
  enrolled,
  children,
}: {
  roles: Role[];
  enrolled?: boolean;
  children: React.ReactNode;
}) {
  const db = useDB();
  const { me } = useSession();
  const roleOk = roles.some((r) => me.roles.includes(r));
  const enrolOk = !enrolled || !me.roles.includes('student') || me.roles.includes('tutor') || isEnrolled(db, me.id);
  if (roleOk && enrolOk) return <>{children}</>;
  const who = roles.map((r) => roleName[r]).join(' and ');
  const title = roleOk ? 'This page fills up once you join a class' : `This page is for ${who}`;
  return (
    <Page>
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        icon={Lock}
        title={title}
        body={
          roleOk
            ? 'Your learning centre adds you to classes. Until then, Home shows how to get started.'
            : `Switch to the ${personaFor[roles[0]]} with Demo role, at the bottom of the navigation.`
        }
        action={
          <Button asChild variant="outline">
            <Link href="/dashboard">Go home</Link>
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}

/** Missing and not-yours look the same, as in the product */
export function RecordNotFound({ noun, back, backLabel }: { noun: string; back: string; backLabel: string }) {
  return (
    <Page>
      <h1 className="sr-only">{`This ${noun} isn’t available`}</h1>
      <EmptyState
        icon={FileQuestion}
        title={`This ${noun} isn’t available`}
        body="It may have been removed, belong to another class, or the link is incomplete. Reset demo in the account menu restores the sample data."
        action={
          <Button asChild variant="outline">
            <Link href={back}>{backLabel}</Link>
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}
