'use client';

import * as React from 'react';
import { Textarea } from '@/components/ui/field';
import { cn } from '@/lib/cn';

/* A textarea that grows with its text, so long feedback never hides in a box */
export const AutoTextarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function AutoTextarea({ className, value, rows = 5, ...props }, ref) {
    const inner = React.useRef<HTMLTextAreaElement | null>(null);
    React.useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);

    const fit = React.useCallback(() => {
      const el = inner.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + 2}px`;
    }, []);

    React.useLayoutEffect(fit, [value, fit]);
    React.useEffect(() => {
      const el = inner.current;
      if (!el) return;
      let width = el.offsetWidth;
      let frame = 0;
      // Refit only when the width changes, and outside the observer callback
      const ro = new ResizeObserver(() => {
        if (el.offsetWidth === width) return;
        width = el.offsetWidth;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(fit);
      });
      ro.observe(el);
      return () => {
        ro.disconnect();
        cancelAnimationFrame(frame);
      };
    }, [fit]);

    return <Textarea ref={inner} value={value} rows={rows} className={cn('resize-none overflow-hidden', className)} {...props} />;
  },
);
