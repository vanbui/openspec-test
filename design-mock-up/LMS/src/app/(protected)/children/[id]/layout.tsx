'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { ChevronDown, Repeat2 } from 'lucide-react';
import { Dot, Page, PageHeader } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { ChildContext } from '@/components/family/child-context';
import { ChildTabs, tabOf } from '@/components/family/child-tabs';
import { childrenOf, classesOfStudent, isPast, workFor } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

/*
  The frame around every /children/[id] page: only a parent linked to the
  child gets in (anyone else sees the same "isn't available" page as for a
  missing record). Crumbs, the child's name as the page's h1, their year,
  school and classes as plain text, and the tab strip. Pages inside render
  their content only, starting at h2.
*/
export default function ChildLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleOnly roles={['parent']}>
      <ChildFrame>{children}</ChildFrame>
    </RoleOnly>
  );
}

function ChildFrame({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const db = useDB();
  const { me } = useSession();
  const kids = childrenOf(db, me.id);
  const entry = kids.find((k) => k.child.id === id);
  const base = `/children/${id}`;
  const tab = tabOf(pathname, base);
  usePageTitle(entry ? (tab.seg ? `${entry.child.firstName}: ${tab.label}` : entry.child.name) : 'My children');

  if (!entry) return <RecordNotFound noun="page" back="/children" backLabel="My children" />;

  const { child } = entry;
  const classes = classesOfStudent(db, child.id).filter((c) => !isPast(c));
  const open = workFor(db, child.id).filter((w) => w.open).length;
  const others = kids.filter((k) => k.child.id !== child.id);
  const sameTab = (otherId: string) => (tab.seg ? `/children/${otherId}/${tab.seg}` : `/children/${otherId}`);

  return (
    <ChildContext.Provider value={entry}>
      <Page>
        <PageHeader
          crumbs={[{ label: 'My children', href: '/children' }, { label: child.firstName }]}
          title={child.name}
          meta={
            <>
              <span>Year {child.yearLevel}</span>
              {child.school ? (
                <>
                  <Dot />
                  <span>{child.school}</span>
                </>
              ) : null}
              <Dot />
              <span>{classes.length ? classes.map((c) => c.name).join(', ') : 'No classes yet'}</span>
            </>
          }
          actions={
            others.length === 1 ? (
              <Button asChild size="sm">
                <Link href={sameTab(others[0].child.id)}>
                  <Repeat2 aria-hidden="true" />
                  Switch to {others[0].child.firstName}
                </Link>
              </Button>
            ) : others.length > 1 ? (
              <Menu>
                <MenuTrigger asChild>
                  <Button size="sm">
                    <Repeat2 aria-hidden="true" />
                    Switch child
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </MenuTrigger>
                <MenuContent>
                  {others.map((k) => (
                    <MenuItem key={k.child.id} asChild>
                      <Link href={sameTab(k.child.id)}>{k.child.firstName}</Link>
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            ) : null
          }
        />
        <ChildTabs base={base} label={`${child.firstName}’s pages`} counts={{ work: open }} />
        <div className="mt-8 min-w-0">{children}</div>
      </Page>
    </ChildContext.Provider>
  );
}
