'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ClipboardCheck, ClipboardList, ChartNoAxesCombined, BookOpen, NotebookPen, House, Menu, Target, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { isCurrentRoute, type NavigationEntry } from '@/features/access/route-registry';
import { AccountMenu } from './account-menu';

const icons = { '/marking': ClipboardCheck, '/tests': ClipboardList, '/progress': ChartNoAxesCombined, '/dashboard': House, '/classes': BookOpen, '/practice': Target, '/homework': NotebookPen, '/profile': User };

export function NavigationLinks({ entries, onNavigate, desktop = false }: { entries: NavigationEntry[]; onNavigate?: (href: string) => void; desktop?: boolean }) {
  const pathname = usePathname();
  const [desktopViewport, setDesktopViewport] = useState(true);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktopViewport(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return <nav aria-label="Main navigation"><ul className="lms-nav-list">{entries.map(entry => {
    const Icon = icons[entry.href];
    return <li key={entry.href}><Link className="lms-nav-link" href={entry.href} aria-current={(!desktop || desktopViewport) && isCurrentRoute(pathname, entry.href) ? 'page' : undefined} onClick={() => onNavigate?.(entry.href)}>
      <Icon className="lms-icon" aria-hidden="true" />{entry.label}
    </Link></li>;
  })}</ul></nav>;
}

function focus(node: HTMLElement) { node.tabIndex = -1; node.focus(); }
function focusHeading() {
  // A selector list matches in document order, which would always pick <main>; prefer the page heading.
  const heading = document.querySelector<HTMLElement>('main h1');
  if (heading) { focus(heading); return; }
  const main = document.querySelector<HTMLElement>('main');
  if (!main) return;
  focus(main);
  // A streamed route's h1 can arrive after navigation (R-06). Move focus to it then, unless the user has moved on.
  const observer = new MutationObserver(() => {
    const arrived = main.querySelector<HTMLElement>('h1');
    if (!arrived) return;
    observer.disconnect(); window.clearTimeout(timer);
    if (document.activeElement === main || document.activeElement === document.body) focus(arrived);
  });
  const timer = window.setTimeout(() => observer.disconnect(), 5000);
  observer.observe(main, { childList: true, subtree: true });
}

export function MobileNavigation({ entries, brand, name, email }: { entries: NavigationEntry[]; brand: ReactNode; name: string; email?: string }) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const pendingNavigation = useRef<string | null>(null);
  // Set when the drawer closes because a link was chosen. The route can render before the close animation ends,
  // which clears pendingNavigation first; this flag still keeps focus off the trigger (P14-01).
  const closedForNavigation = useRef(false);
  const desktopTransition = useRef(false);
  const pathname = usePathname();

  useLayoutEffect(() => {
    if (!open) return;
    const shell = document.querySelector<HTMLElement>('.lms-shell');
    if (!shell) return;
    shell.inert = true;
    return () => { shell.inert = false; };
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const change = () => {
      if (desktop.matches) {
        desktopTransition.current = true;
        setOpen(false);
        setAccountOpen(false);
      }
    };
    desktop.addEventListener('change', change);
    return () => desktop.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (pendingNavigation.current === pathname) {
      pendingNavigation.current = null;
      requestAnimationFrame(focusHeading);
    }
  }, [pathname]);

  return <header className="lms-topbar" aria-label="IdamBox LMS">
    <Sheet open={open} onOpenChange={value => {
      if (value) { desktopTransition.current = false; pendingNavigation.current = null; closedForNavigation.current = false; setAccountOpen(false); }
      setOpen(value);
    }}>
      <SheetTrigger asChild><Button variant="ghost" className="lms-mobile-menu lg:hidden" aria-label="Menu"><Menu className="lms-icon" aria-hidden="true" /></Button></SheetTrigger>
      <SheetContent aria-describedby={undefined} onOpenAutoFocus={event => { event.preventDefault(); close.current?.focus(); }} onCloseAutoFocus={event => {
        if (desktopTransition.current) {
          event.preventDefault();
          requestAnimationFrame(() => (document.querySelector<HTMLElement>('.lms-sidebar [aria-current="page"]') ?? document.querySelector<HTMLElement>('.lms-sidebar nav a'))?.focus());
        } else if (closedForNavigation.current) {
          event.preventDefault();
          closedForNavigation.current = false;
          // Already on the new route: focus its heading now. Otherwise the pathname effect does it on arrival.
          if (!pendingNavigation.current || pendingNavigation.current === pathname) { pendingNavigation.current = null; requestAnimationFrame(focusHeading); }
        }
      }}>
        <div className="lms-drawer-heading"><SheetTitle className="lms-section-title">Menu</SheetTitle><SheetClose asChild><Button ref={close} variant="ghost" aria-label="Close navigation"><X className="lms-icon" aria-hidden="true" /></Button></SheetClose></div>
        <NavigationLinks entries={entries} onNavigate={href => { pendingNavigation.current = href; closedForNavigation.current = true; setOpen(false); }} />
      </SheetContent>
    </Sheet>
    <div className="lms-mobile-brand">{brand}</div>
    <div className="lms-account-control"><AccountMenu name={name} email={email} open={accountOpen} onOpenChange={value => { if (!open) setAccountOpen(value); }} disabled={open} /></div>
  </header>;
}
