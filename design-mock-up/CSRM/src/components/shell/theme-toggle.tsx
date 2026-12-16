'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';

type Theme = 'light' | 'dark';
let run = 0;

/*
  Theme switch. `reveal` uses the portfolio's circular reveal (sign-in only);
  inside the app the switch is a quick cross-fade so nothing pulls the eye
  away from the work. Reduced motion: an instant switch either way.
*/
export function ThemeToggle({ reveal = false, className }: { reveal?: boolean; className?: string }) {
  const [theme, setTheme] = React.useState<Theme | null>(null);

  React.useEffect(() => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  }, []);

  const apply = (next: Theme) => {
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* storage blocked */
    }
    setTheme(next);
  };

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) {
      apply(next);
      return;
    }
    const cls = reveal ? 'theme-reveal' : 'theme-fade';
    if (reveal) {
      const box = e.currentTarget.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      root.style.setProperty('--reveal-x', `${x}px`);
      root.style.setProperty('--reveal-y', `${y}px`);
      root.style.setProperty(
        '--reveal-radius',
        `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`,
      );
    }
    root.classList.add(cls);
    const t = document.startViewTransition(() => flushSync(() => apply(next)));
    const mine = ++run;
    const done = () => mine === run && root.classList.remove(cls);
    t.ready.catch(() => {});
    t.finished.then(done, done);
    window.setTimeout(done, 1500);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'group grid size-9 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 hover:bg-accent-soft hover:text-accent active:scale-95',
        className,
      )}
    >
      {theme === 'dark' ? (
        <Sun className="size-4 transition-[rotate] duration-[250ms] group-hover:rotate-45" aria-hidden="true" />
      ) : (
        <Moon className="size-4 transition-[rotate] duration-[250ms] group-hover:-rotate-12" aria-hidden="true" />
      )}
    </button>
  );
}
