'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Dialog as RDialog } from 'radix-ui';
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Ellipsis,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  UserRound,
  Video,
  ClipboardCheck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { navFor, tabsFor, type NavGroup, type NavItem } from '@/lib/nav';
import { resetDemo, signOut, switchPersona, useDB, useSession } from '@/lib/store';
import { personas } from '@/lib/seed-reference';
import { classById, classesFor, liveOrNext } from '@/lib/domain';
import { fmtRange, fmtTime } from '@/lib/format';
import { ThemeToggle } from './theme-toggle';
import { useActiveShellMode } from './mode';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Tooltip,
} from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import type { PersonaKey } from '@/lib/types';

/* ---------- Wordmark ---------- */

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 grid-cols-3 place-content-center gap-[3px] rounded-lg border border-line-strong bg-card"
      >
        {Array.from({ length: 9 }).map((_, i) => (
          <span
            key={i}
            className={cn('size-[3px] rounded-full', [0, 4, 8].includes(i) ? 'bg-accent' : 'bg-faint')}
          />
        ))}
      </span>
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-serif text-[1.15rem] font-medium tracking-tight text-ink">LMS</span>
          <span className="mt-0.5 font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-muted">Learning centre</span>
        </span>
      ) : null}
    </span>
  );
}

/* ---------- Navigation list with a sliding marker ---------- */

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  const prefixes = item.match ?? [item.href];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function NavList({
  groups,
  collapsed,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const listRef = React.useRef<HTMLDivElement>(null);
  const [marker, setMarker] = React.useState<{ top: number; height: number } | null>(null);
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({});

  // A link can appear twice for analysts (own work); the first match wins.
  const activeHref = React.useMemo(() => {
    for (const g of groups) for (const it of g.items) if (isActive(pathname, it)) return `${g.label ?? ''}|${it.href}`;
    return null;
  }, [groups, pathname]);

  React.useLayoutEffect(() => {
    const root = listRef.current;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>('[data-active="true"]');
      setMarker(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [activeHref, collapsed, openGroups]);

  return (
    <div ref={listRef} className="relative">
      {marker ? (
        <span
          aria-hidden="true"
          className="slide-marker absolute inset-x-0 top-0 rounded-xl bg-accent-soft"
          style={{ height: marker.height, transform: `translateY(${marker.top}px)` }}
        />
      ) : null}
      {groups.map((g, gi) => {
        const containsActive = g.items.some((it) => activeHref === `${g.label ?? ''}|${it.href}`);
        const open = !g.collapsible || openGroups[g.label!] || containsActive;
        const listId = `nav-group-${gi}`;
        return (
          <div key={gi} className={cn(gi > 0 && 'mt-5')}>
            {g.label && !collapsed ? (
              g.collapsible ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => setOpenGroups((s) => ({ ...s, [g.label!]: !open }))}
                  className="relative z-10 mb-1 flex h-7 w-full items-center gap-1 rounded-lg px-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted transition-colors hover:text-ink"
                >
                  <ChevronRight
                    className={cn('size-3 transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', open && 'rotate-90')}
                    aria-hidden="true"
                  />
                  {g.label}
                </button>
              ) : (
                <p className="mb-1 px-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{g.label}</p>
              )
            ) : g.label && collapsed ? (
              <span aria-hidden="true" className="mx-auto mb-2 block h-px w-6 bg-line" />
            ) : null}
            {open ? (
              <ul id={listId} className="flex flex-col gap-0.5">
                {g.items.map((it) => {
                  const active = activeHref === `${g.label ?? ''}|${it.href}`;
                  const Icon = it.icon;
                  const link = (
                    <Link
                      href={it.href}
                      onClick={onNavigate}
                      data-active={active ? 'true' : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative z-10 flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[0.8125rem] transition-colors duration-150',
                        active ? 'font-medium text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink',
                        collapsed && 'justify-center px-0',
                        !marker && active && 'bg-accent-soft',
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? <span className="min-w-0 flex-1 truncate">{it.label}</span> : <span className="sr-only">{it.label}</span>}
                      {it.count ? (
                        collapsed ? (
                          <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent">
                            <span className="sr-only">
                              {' '}
                              {it.count} {it.countLabel ?? 'new'}
                            </span>
                          </span>
                        ) : (
                          <span
                            className={cn(
                              'tabular min-w-5 rounded-full px-1.5 text-center font-mono text-[0.6875rem] leading-5',
                              active ? 'bg-card text-accent' : 'bg-inset text-ink-2',
                            )}
                          >
                            {it.count}
                            <span className="sr-only"> {it.countLabel ?? 'new'}</span>
                          </span>
                        )
                      ) : null}
                    </Link>
                  );
                  return (
                    <li key={it.href}>
                      {collapsed ? (
                        <Tooltip content={it.label} side="right">
                          {link}
                        </Tooltip>
                      ) : (
                        link
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Demo role switcher ---------- */

function RoleSwitcher({ collapsed }: { collapsed: boolean }) {
  const { persona } = useSession();
  const router = useRouter();
  const toast = useToast();
  const choose = (key: string) => {
    if (key === persona.key) return;
    switchPersona(key as PersonaKey);
    const p = personas.find((x) => x.key === key)!;
    toast({ tone: 'info', title: `Viewing as ${p.label.toLowerCase()}`, body: p.summary });
    router.push('/dashboard');
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Demo role: ${persona.label}. Change role`}
          className={cn(
            'group flex w-full items-center gap-2 rounded-xl border border-line bg-card text-left transition-[border-color] duration-150 hover:border-field',
            collapsed ? 'size-9 justify-center' : 'px-3 py-2',
          )}
        >
          {collapsed ? (
            <span className="font-mono text-[0.6875rem] text-muted">{persona.label.slice(0, 2)}</span>
          ) : (
            <>
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-muted">Demo role</span>
                <span className="block truncate text-[0.8125rem] font-medium text-ink">{persona.label}</span>
              </span>
              <ChevronDown className="size-4 text-muted transition-[rotate] duration-[250ms] group-data-[state=open]:rotate-180" aria-hidden="true" />
            </>
          )}
        </button>
      </MenuTrigger>
      <MenuContent align="start" className="w-72">
        <MenuLabel>View the mock-up as</MenuLabel>
        <MenuRadioGroup value={persona.key} onValueChange={choose}>
          {personas.map((p) => (
            <MenuRadioItem key={p.key} value={p.key}>
              <span>
                <span className="block font-medium">{p.label}</span>
                <span className="block text-xs text-muted">{p.summary}</span>
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

/* ---------- Live class: a quiet pulse in the rail while a class is on ---------- */

function LiveNow({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const db = useDB();
  const { me, isTutor, isParent } = useSession();
  if (isParent) return null;
  const ids = classesFor(db, me).map((c) => c.id);
  const now = liveOrNext(db, ids);
  if (!now?.live) return null;
  const c = classById(db, now.session.classId)!;
  const href = isTutor ? `/timetable/sessions/${now.session.id}/roll` : `/classes/${c.id}`;
  const label = isTutor ? 'Take the roll' : c.online ? 'Join class' : 'In class now';
  const Icon = isTutor ? ClipboardCheck : Video;
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-label={collapsed ? `${c.name} is on now. ${label}` : undefined}
      className={cn(
        'group flex items-center gap-2.5 rounded-xl border border-success-line bg-success-bg text-success-fg transition-[border-color,scale] duration-150 hover:border-success-fg active:scale-[0.98]',
        collapsed ? 'size-9 justify-center' : 'px-3 py-2',
      )}
    >
      <span className="pulse-dot shrink-0" data-tone="success" aria-hidden="true" />
      {!collapsed ? (
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[0.6875rem] uppercase tracking-[0.08em]">On now · {fmtRange(now.session.start, now.session.end)}</span>
          <span className="flex items-center gap-1.5 truncate text-[0.8125rem] font-medium">
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            {c.name}
          </span>
        </span>
      ) : null}
    </Link>
  );
  return collapsed ? (
    <Tooltip content={`${c.name} · on now until ${fmtTime(now.session.end)}`} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

/* ---------- Account menu ---------- */

function AccountMenu() {
  const { me, persona } = useSession();
  const router = useRouter();
  const toast = useToast();
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account: ${me.name}`}
          className="grid size-9 place-items-center rounded-full border border-line-strong bg-card font-mono text-[0.6875rem] font-medium text-ink-2 transition-[border-color,color,scale] duration-150 hover:border-accent hover:text-accent active:scale-95"
        >
          {me.initials}
        </button>
      </MenuTrigger>
      <MenuContent className="w-64">
        <div className="px-2.5 py-2">
          <p className="text-sm font-medium text-ink">{me.name}</p>
          <p className="truncate text-xs text-muted">{me.email}</p>
          <p className="mt-0.5 text-xs text-muted">
            {me.title} · demo {persona.label.toLowerCase()}
          </p>
        </div>
        <MenuSeparator />
        <MenuItem onSelect={() => router.push('/profile')}>
          <UserRound aria-hidden="true" />
          Profile
        </MenuItem>
        <MenuItem
          onSelect={() => {
            resetDemo();
            toast({ tone: 'success', title: 'Demo data reset', body: 'Every record is back to its starting point.' });
          }}
        >
          <RotateCcw aria-hidden="true" />
          Reset demo
        </MenuItem>
        <MenuItem
          onSelect={() => {
            signOut();
            router.push('/sign-in');
          }}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/* ---------- Shell ---------- */

function useMedia(query: string) {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const db = useDB();
  const { me } = useSession();
  const groups = React.useMemo(() => navFor(db, me), [db, me]);
  const [pinnedCollapsed, setCollapsed] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);
  // Tablets (768–1023px) get the icon rail instead of the phone drawer
  const tablet = useMedia('(min-width: 768px) and (max-width: 1023.98px)');
  // Pages can ask the frame to step back: 'focus' hides it, 'compact' folds the rail (see ./mode)
  const mode = useActiveShellMode();
  const focus = mode === 'focus';
  const collapsed = pinnedCollapsed || tablet || mode === 'compact';
  const tabs = React.useMemo(() => tabsFor(groups, me), [groups, me]);
  const pathname = usePathname();

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('lms-rail') === 'collapsed');
    } catch {
      /* ignore */
    }
  }, []);

  const toggleRail = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem('lms-rail', c ? 'open' : 'collapsed');
      } catch {
        /* ignore */
      }
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh" data-tabbar={focus ? undefined : ''}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {/* Sticky side rail (desktop) */}
      <aside
        aria-label="Primary"
        hidden={focus}
        className={cn(
          'no-print sticky top-0 h-dvh shrink-0 flex-col border-r border-line bg-paper',
          focus ? 'hidden' : 'hidden md:flex',
          collapsed ? 'w-[4.25rem]' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center', collapsed ? 'justify-center' : 'justify-between px-4')}>
          <Link href="/dashboard" aria-label="LMS home" className="rounded-lg">
            <Wordmark compact={collapsed} />
          </Link>
        </div>
        <div className={cn('empty:hidden pb-2 pt-1', collapsed ? 'flex justify-center px-2' : 'px-3')}>
          <LiveNow collapsed={collapsed} />
        </div>
        <nav aria-label="Main" className={cn('scroll-quiet min-h-0 flex-1 overflow-y-auto py-2', collapsed ? 'px-2' : 'px-3')}>
          <NavList groups={groups} collapsed={collapsed} />
        </nav>
        <div className={cn('flex flex-col gap-2 border-t border-line py-3', collapsed ? 'items-center px-2' : 'px-3')}>
          <RoleSwitcher collapsed={collapsed} />
          <button
            type="button"
            hidden={tablet || mode === 'compact'}
            onClick={toggleRail}
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            className={cn(
              'flex h-8 items-center gap-2 rounded-full text-xs text-muted transition-[color,background-color,scale] duration-150 hover:bg-hover hover:text-ink active:scale-95',
              collapsed ? 'w-9 justify-center' : 'px-2.5',
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden="true" /> : <PanelLeftClose className="size-4" aria-hidden="true" />}
            {!collapsed ? 'Collapse' : null}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header
          hidden={focus}
          className={cn(
            'no-print bar-glass sticky top-0 z-40 h-14 items-center gap-2 border-b border-line px-4 lg:px-6',
            focus ? 'hidden' : 'flex',
          )}
        >
          {/* Phone: the full navigation opens from More in the tab bar */}
          <RDialog.Root open={drawer} onOpenChange={setDrawer}>
            <RDialog.Portal>
              <RDialog.Overlay className="anim-overlay fixed inset-0 z-[60] bg-scrim md:hidden" />
              <RDialog.Content className="anim-sheet-left fixed inset-y-0 left-0 z-[61] flex w-[min(20rem,calc(100vw-3rem))] flex-col border-r border-line bg-paper shadow-pop md:hidden">
                <RDialog.Title className="sr-only">Navigation</RDialog.Title>
                <RDialog.Description className="sr-only">Pages you can open</RDialog.Description>
                <div className="flex h-14 items-center justify-between px-4">
                  <Wordmark />
                  <RDialog.Close
                    aria-label="Close navigation"
                    className="grid size-10 place-items-center rounded-full text-muted transition-[background-color,scale] hover:bg-hover active:scale-95"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </RDialog.Close>
                </div>
                <div className="px-3 pb-2 empty:hidden">
                  <LiveNow collapsed={false} onNavigate={() => setDrawer(false)} />
                </div>
                <nav aria-label="Main" className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-3 py-2">
                  <NavList groups={groups} collapsed={false} onNavigate={() => setDrawer(false)} />
                </nav>
                <div className="border-t border-line p-3">
                  <RoleSwitcher collapsed={false} />
                </div>
              </RDialog.Content>
            </RDialog.Portal>
          </RDialog.Root>

          <Link href="/dashboard" aria-label="LMS home" className="rounded-lg md:hidden">
            <Wordmark />
          </Link>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <ThemeToggle />
            <AccountMenu />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 pb-[var(--bottom-inset)] focus:outline-none">
          {children}
        </main>

        {/* Phone tab bar: the places this role goes most, in thumb reach */}
        {!focus ? (
          <nav
            aria-label="Quick"
            className="no-print tab-glass fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden"
          >
            <ul className="mx-auto flex max-w-md items-stretch justify-around px-1">
              {tabs.map((it) => {
                const Icon = it.icon;
                const active = isActive(pathname, it);
                return (
                  <li key={it.href} className="min-w-0 flex-1">
                    <Link
                      href={it.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex h-[3.75rem] flex-col items-center justify-center gap-1 rounded-xl text-[0.6875rem] transition-[color,scale] duration-150 ease-[var(--ease-out)] active:scale-95',
                        active ? 'font-medium text-accent' : 'text-muted',
                      )}
                    >
                      <span className="relative">
                        <Icon className="size-5" aria-hidden="true" strokeWidth={active ? 2.25 : 1.75} />
                        {it.count ? (
                          <span className="tabular absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-accent px-1 text-center font-mono text-[0.625rem] leading-4 text-accent-ink">
                            {it.count}
                            <span className="sr-only"> {it.countLabel ?? 'new'}</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="max-w-full truncate px-1">{it.label}</span>
                    </Link>
                  </li>
                );
              })}
              <li className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setDrawer(true)}
                  aria-haspopup="dialog"
                  className="flex h-[3.75rem] w-full flex-col items-center justify-center gap-1 rounded-xl text-[0.6875rem] text-muted transition-[color,scale] duration-150 ease-[var(--ease-out)] active:scale-95"
                >
                  <Ellipsis className="size-5" aria-hidden="true" strokeWidth={1.75} />
                  More
                </button>
              </li>
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true" aria-label="Loading">
      <div className="hidden w-60 shrink-0 border-r border-line p-4 lg:block">
        <div className="skeleton mb-6 h-7 w-24" />
        <div className="skeleton mb-6 h-9 w-full rounded-full" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton mb-3 h-5 w-40" />
        ))}
      </div>
      <div className="flex-1">
        <div className="h-14 border-b border-line" />
        <div className="mx-auto max-w-[90rem] px-4 pt-8 sm:px-6 lg:px-10">
          <div className="skeleton mb-3 h-3 w-24" />
          <div className="skeleton mb-8 h-8 w-72" />
          <div className="skeleton h-64 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
