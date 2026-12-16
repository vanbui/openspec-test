'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Dialog as RDialog } from 'radix-ui';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { navFor, type NavGroup, type NavItem } from '@/lib/nav';
import { mutate, resetDemo, signOut, switchPersona, useDB, useSession } from '@/lib/store';
import { personas } from '@/lib/seed-reference';
import { markAllRead, markRead } from '@/lib/actions';
import { ago } from '@/lib/format';
import { ThemeToggle } from './theme-toggle';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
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
          <span className="font-serif text-[1.15rem] font-medium tracking-tight text-ink">CSRM</span>
          <span className="mt-0.5 font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-muted">Cyber risk</span>
        </span>
      ) : null}
    </span>
  );
}

/* ---------- Navigation list with a sliding marker ---------- */

function isActive(pathname: string, item: NavItem) {
  if (item.href === '/app') return pathname === '/app';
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
                          <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent" aria-label={`${it.count} waiting`} />
                        ) : (
                          <span
                            className={cn(
                              'tabular min-w-5 rounded-full px-1.5 text-center font-mono text-[0.6875rem] leading-5',
                              active ? 'bg-card text-accent' : 'bg-inset text-ink-2',
                            )}
                          >
                            {it.count}
                            <span className="sr-only"> waiting for you</span>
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
    router.push('/app');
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

/* ---------- Notification bell ---------- */

function NotificationBell() {
  const db = useDB();
  const { me } = useSession();
  const mine = db.notifications.filter((n) => n.personId === me.id).sort((a, b) => b.at.localeCompare(a.at));
  const unread = mine.filter((n) => !n.read).length;
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          className="relative grid size-9 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 hover:bg-accent-soft hover:text-accent active:scale-95 data-[state=open]:bg-accent-soft data-[state=open]:text-accent"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread ? (
            <span className="tabular absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 font-mono text-[0.6875rem] font-medium text-accent-ink">
              {unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent ariaLabel="Latest notifications" className="w-[min(26rem,calc(100vw-1.5rem))]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="font-serif text-base font-medium text-ink">Notifications</p>
          {unread ? (
            <button
              type="button"
              onClick={() => mutate((d) => markAllRead(d, me.id))}
              className="text-xs font-medium text-muted transition-colors hover:text-accent"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        {mine.length ? (
          <ul className="max-h-[22rem] overflow-y-auto">
            {mine.slice(0, 6).map((n) => (
              <li key={n.id} className="border-b border-line last:border-0">
                <button
                  type="button"
                  onClick={() => {
                    mutate((d) => markRead(d, n.id));
                    setOpen(false);
                    router.push(n.href);
                  }}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-hover"
                >
                  <span className={cn('mt-1.5', n.read ? 'size-1.5 rounded-full' : 'pulse-dot')} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[0.8125rem]', n.read ? 'text-ink-2' : 'font-medium text-ink')}>{n.text}</span>
                    <span className="mt-0.5 block font-mono text-[0.6875rem] text-muted">
                      {ago(n.at)}
                      {!n.read ? <span className="sr-only"> · unread</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted">No notifications yet.</p>
        )}
        <div className="border-t border-line p-2">
          <Link
            href="/app/notifications"
            onClick={() => setOpen(false)}
            className="flex h-9 items-center justify-center rounded-full text-[0.8125rem] font-medium text-ink-2 transition-colors hover:bg-hover hover:text-accent"
          >
            View all
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ---------- Find a record by its number (not a command palette) ---------- */

function FindByNumber() {
  const db = useDB();
  const { isAnalyst } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = React.useState('');
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim().toUpperCase().replace(/\s+/g, '');
    if (!v) return;
    const num = (s: string) => s.replace(/[^0-9]/g, '');
    const want = num(v);
    const hit =
      (v.startsWith('RSK') && db.risks.find((r) => num(r.number) === want) && `/app/${isAnalyst ? 'risks' : 'my-risks'}/${db.risks.find((r) => num(r.number) === want)!.id}`) ||
      (v.startsWith('RA') && db.assessments.find((a) => num(a.number) === want) && `/app/${isAnalyst ? 'review/assessments' : 'assessments'}/${db.assessments.find((a) => num(a.number) === want)!.id}`) ||
      (v.startsWith('QST') && db.questionnaires.find((q) => num(q.number) === want) && `/app/${isAnalyst ? 'review/questionnaires' : 'questionnaires'}/${db.questionnaires.find((q) => num(q.number) === want)!.id}`) ||
      (db.requests.find((r) => num(r.number) === want) && `/app/${isAnalyst ? 'review/requests' : 'requests'}/${db.requests.find((r) => num(r.number) === want)!.id}`);
    if (hit) {
      setValue('');
      router.push(hit);
    } else toast({ tone: 'warning', title: `No record ${value.trim()}`, body: 'Check the number, for example REQ-0144 or RSK-306.' });
  };
  return (
    <form onSubmit={go} role="search" className="relative hidden md:block">
      <label htmlFor="find-number" className="sr-only">
        Go to a record by number
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id="find-number"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Go to REQ, RA or RSK number"
        className="h-9 w-64 rounded-full border border-line-strong bg-card pl-8 pr-3 text-[0.8125rem] text-ink placeholder:text-muted transition-[border-color,width] duration-150 hover:border-field focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
      />
    </form>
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
          <p className="text-xs text-muted">
            {me.title} · {persona.label}
          </p>
        </div>
        <MenuSeparator />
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const db = useDB();
  const { me } = useSession();
  const groups = React.useMemo(() => navFor(db, me), [db, me]);
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('csrm-rail') === 'collapsed');
    } catch {
      /* ignore */
    }
  }, []);

  const toggleRail = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem('csrm-rail', c ? 'open' : 'collapsed');
      } catch {
        /* ignore */
      }
      return !c;
    });
  };

  const newRequest = (
    <Button asChild variant="primary" size={collapsed ? 'icon' : 'md'} className={cn(!collapsed && 'w-full')}>
      <Link href="/app/requests/new" aria-label={collapsed ? 'New request' : undefined}>
        <Plus aria-hidden="true" />
        {!collapsed ? 'New request' : null}
      </Link>
    </Button>
  );

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {/* Sticky side rail (desktop) */}
      <aside
        aria-label="Primary"
        className={cn(
          'no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-paper lg:flex',
          collapsed ? 'w-[4.25rem]' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center', collapsed ? 'justify-center' : 'justify-between px-4')}>
          <Link href="/app" aria-label="CSRM home" className="rounded-lg">
            <Wordmark compact={collapsed} />
          </Link>
        </div>
        <div className={cn('pb-3 pt-2', collapsed ? 'flex justify-center px-2' : 'px-3')}>
          {collapsed ? <Tooltip content="New request" side="right">{newRequest}</Tooltip> : newRequest}
        </div>
        <nav aria-label="Main" className={cn('scroll-quiet min-h-0 flex-1 overflow-y-auto py-2', collapsed ? 'px-2' : 'px-3')}>
          <NavList groups={groups} collapsed={collapsed} />
        </nav>
        <div className={cn('flex flex-col gap-2 border-t border-line py-3', collapsed ? 'items-center px-2' : 'px-3')}>
          <RoleSwitcher collapsed={collapsed} />
          <button
            type="button"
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
        <header className="no-print bar-glass sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line px-3 sm:px-4 lg:px-6">
          <RDialog.Root open={drawer} onOpenChange={setDrawer}>
            <RDialog.Trigger asChild>
              <button
                type="button"
                aria-label="Open navigation"
                className="grid size-10 place-items-center rounded-full text-ink-2 transition-[background-color,scale] duration-150 hover:bg-hover active:scale-95 lg:hidden"
              >
                <MenuIcon className="size-5" aria-hidden="true" />
              </button>
            </RDialog.Trigger>
            <RDialog.Portal>
              <RDialog.Overlay className="anim-overlay fixed inset-0 z-[60] bg-scrim lg:hidden" />
              <RDialog.Content className="anim-sheet-left fixed inset-y-0 left-0 z-[61] flex w-[min(20rem,calc(100vw-3rem))] flex-col border-r border-line bg-paper shadow-pop lg:hidden">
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
                <div className="px-3 pb-3">
                  <Button asChild variant="primary" className="w-full">
                    <Link href="/app/requests/new" onClick={() => setDrawer(false)}>
                      <Plus aria-hidden="true" />
                      New request
                    </Link>
                  </Button>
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

          <Link href="/app" aria-label="CSRM home" className="rounded-lg lg:hidden">
            <Wordmark />
          </Link>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <FindByNumber />
            <NotificationBell />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {children}
        </main>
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
