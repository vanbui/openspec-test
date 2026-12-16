'use client';

import * as React from 'react';

/*
  Whether a scroll region actually overflows, and whether it is scrolled to
  its end. A region only becomes a tab stop (and shows a scroll hint) when
  there is something to scroll to. Returns a callback ref, so the region can
  mount and unmount freely.
*/
export function useOverflow<T extends HTMLElement>(axis: 'x' | 'y' = 'x') {
  const [el, setEl] = React.useState<T | null>(null);
  const [state, setState] = React.useState({ overflows: false, atEnd: true });

  React.useEffect(() => {
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const overflows = axis === 'x' ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight + 1;
        const atEnd =
          axis === 'x'
            ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
            : el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
        setState((s) => (s.overflows === overflows && s.atEnd === atEnd ? s : { overflows, atEnd }));
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [el, axis]);

  return [setEl, el ? state : { overflows: false, atEnd: true }] as const;
}
