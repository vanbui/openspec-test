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
    const media = window.matchMedia('(min-width: 768px)');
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

function focusHeading() {
  // A selector list matches in document order, which would always pick <main>; prefer the page heading.
  const heading = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main');
  if (heading) { heading.tabIndex = -1; heading.focus(); }
}

export function MobileNavigation({ entries, brand, name, email }: { entries: NavigationEntry[]; brand: ReactNode; name: string; email?: string }) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const pendingNavigation = useRef<string | null>(null);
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
    const desktop = window.matchMedia('(min-width: 768px)');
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
      if (value) { desktopTransition.current = false; pendingNavigation.current = null; setAccountOpen(false); }
      setOpen(value);
    }}>
      <SheetTrigger asChild><Button variant="ghost" className="lms-mobile-menu md:hidden" aria-label="Menu"><Menu className="lms-icon" aria-hidden="true" /></Button></SheetTrigger>
      <SheetContent aria-describedby={undefined} onOpenAutoFocus={event => { event.preventDefault(); close.current?.focus(); }} onCloseAutoFocus={event => {
        if (desktopTransition.current) {
          event.preventDefault();
          requestAnimationFrame(() => (document.querySelector<HTMLElement>('.lms-sidebar [aria-current="page"]') ?? document.querySelector<HTMLElement>('.lms-sidebar nav a'))?.focus());
        } else if (pendingNavigation.current) {
          event.preventDefault();
          if (pendingNavigation.current === pathname) { pendingNavigation.current = null; requestAnimationFrame(focusHeading); }
        }
      }}>
        <div className="lms-drawer-heading"><SheetTitle className="lms-section-title">Menu</SheetTitle><SheetClose asChild><Button ref={close} variant="ghost" aria-label="Close navigation"><X className="lms-icon" aria-hidden="true" /></Button></SheetClose></div>
        <NavigationLinks entries={entries} onNavigate={href => { pendingNavigation.current = href; setOpen(false); }} />
      </SheetContent>
    </Sheet>
    <div className="lms-mobile-brand">{brand}</div>
    <div className="lms-account-control"><AccountMenu name={name} email={email} open={accountOpen} onOpenChange={value => { if (!open) setAccountOpen(value); }} disabled={open} /></div>
  </header>;
}
