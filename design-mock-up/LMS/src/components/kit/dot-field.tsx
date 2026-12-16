'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';

/*
  Dotted-paper texture, translated from the portfolio's hero DotField.
  - variant "hero" (sign-in): ambient wave, dots swell and tint near the
    cursor, a click sends a ripple, and one greeting ripple on load.
  - variant "quiet" (empty states): the ambient wave only, slower and fainter,
    no pointer tracking, so it never competes with the message.
  Decoration only: aria-hidden, pointer-events none, pauses off screen and in
  background tabs, one still frame under reduced motion.
*/

const GAP = 22;

export function DotField({ variant = 'hero', className }: { variant?: 'hero' | 'quiet'; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const hero = variant === 'hero';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    let w = 0;
    let h = 0;
    let frame = 0;
    let onScreen = true;
    let ink = '#1c1917';
    let accent = '#3d5f8c';
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, s: 0, target: 0 };
    let ripples: { x: number; y: number; start: number; life: number; speed: number }[] = [];
    const baseAlpha = hero ? 0.14 : 0.1;

    const colors = () => {
      const st = getComputedStyle(root);
      ink = st.getPropertyValue('--ink').trim() || ink;
      accent = st.getPropertyValue('--accent').trim() || accent;
    };

    const draw = (now: number, still = false) => {
      const t = now / 1000;
      ctx.clearRect(0, 0, w, h);
      pointer.x += (pointer.tx - pointer.x) * 0.14;
      pointer.y += (pointer.ty - pointer.y) * 0.14;
      pointer.s += (pointer.target - pointer.s) * 0.08;
      ripples = ripples.filter((r) => t - r.start < r.life);
      const ox = (w % GAP) / 2;
      const oy = (h % GAP) / 2;
      for (let y = oy; y <= h; y += GAP) {
        for (let x = ox; x <= w; x += GAP) {
          let level = 0;
          let dx0 = x;
          let dy0 = y;
          if (!still) {
            const phase = (x * 0.9 + y * 0.5) * 0.006 - t * (hero ? 0.5 : 0.3);
            level += Math.pow(Math.max(0, Math.sin(phase)), 6) * (hero ? 0.32 : 0.22);
            if (hero) {
              const dx = x - pointer.x;
              const dy = y - pointer.y;
              const dist2 = dx * dx + dy * dy;
              const near = pointer.s * Math.exp(-dist2 / (2 * 120 * 120));
              if (near > 0.01) {
                const dist = Math.sqrt(dist2) || 1;
                dx0 += (dx / dist) * near * 5;
                dy0 += (dy / dist) * near * 5;
                level += near;
              }
              for (const r of ripples) {
                const age = t - r.start;
                const from = Math.hypot(x - r.x, y - r.y) - age * r.speed;
                level += Math.exp(-(from * from) / 1400) * (1 - age / r.life) * 0.9;
              }
            }
          }
          level = Math.min(1, level);
          ctx.globalAlpha = baseAlpha + level * 0.6;
          ctx.fillStyle = level > 0.04 ? accent : ink;
          ctx.beginPath();
          ctx.arc(dx0, dy0, 0.9 + level * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const sync = () => {
      const run = onScreen && !document.hidden && !reduce.matches;
      if (run && !frame) frame = requestAnimationFrame(loop);
      else if (!run) {
        stop();
        draw(performance.now(), true);
      }
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now(), !frame);
    };
    const locate = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      return { x, y, inside: x >= 0 && y >= 0 && x <= rect.width && y <= rect.height };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const { x, y, inside } = locate(e);
      if (pointer.s < 0.02) {
        pointer.x = x;
        pointer.y = y;
      }
      pointer.tx = x;
      pointer.ty = y;
      pointer.target = inside ? 1 : 0;
    };
    const onDown = (e: PointerEvent) => {
      const { x, y, inside } = locate(e);
      if (!inside || reduce.matches) return;
      ripples = [...ripples.slice(-3), { x, y, start: performance.now() / 1000, life: 1.4, speed: 380 }];
    };
    const onLeave = () => {
      pointer.target = 0;
    };

    colors();
    resize();
    sync();

    let intro = 0;
    if (hero) {
      intro = window.setTimeout(() => {
        const heading = canvas.parentElement?.querySelector('h1');
        if (!heading || reduce.matches) return;
        const b = heading.getBoundingClientRect();
        const r = canvas.getBoundingClientRect();
        ripples.push({ x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, start: performance.now() / 1000, life: 2.8, speed: 460 });
      }, 500);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([en]) => {
      onScreen = en.isIntersecting;
      sync();
    });
    io.observe(canvas);
    const mo = new MutationObserver(() => {
      colors();
      if (!frame) draw(performance.now(), true);
    });
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if (hero) {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onDown, { passive: true });
      root.addEventListener('pointerleave', onLeave);
    }
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    return () => {
      stop();
      window.clearTimeout(intro);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', sync);
      reduce.removeEventListener('change', sync);
    };
  }, [variant]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn('dot-field pointer-events-none absolute inset-0 -z-10 h-full w-full print:hidden', className)}
    />
  );
}

/* Letters thicken as the cursor passes (portfolio HeroName); sign-in only */
export function HeroWord({ text, className }: { text: string; className?: string }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!fine.matches || reduce.matches) return;
    const letters = Array.from(el.querySelectorAll<HTMLElement>('[data-letter]'));
    let frame = 0;
    let px = 0;
    let py = 0;
    const update = () => {
      frame = 0;
      const b = el.getBoundingClientRect();
      const radius = b.height * 0.75;
      const weights = letters.map((l) => {
        const box = l.getBoundingClientRect();
        const dx = px - (box.left + box.width / 2);
        const dy = py - (box.top + box.height / 2);
        const near = Math.exp(-(dx * dx + dy * dy) / (2 * radius * radius));
        return Math.round(500 + 240 * near);
      });
      letters.forEach((l, i) => (l.style.fontWeight = String(weights[i])));
    };
    const onMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const relax = () => letters.forEach((l) => (l.style.fontWeight = ''));
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', relax);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', relax);
    };
  }, []);
  return (
    <h1 ref={ref} aria-label={text} className={className}>
      <span aria-hidden="true">
        {text.split('').map((c, i) => (
          <span key={i} data-letter className="hero-letter">
            {c}
          </span>
        ))}
      </span>
    </h1>
  );
}

/* Slight pull towards the cursor (portfolio Magnetic); sign-in only */
export function Magnetic({ children, strength = 0.22 }: { children: React.ReactNode; strength?: number }) {
  const inner = React.useRef<HTMLSpanElement>(null);
  return (
    <span
      className="flex"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || !inner.current) return;
        const b = e.currentTarget.getBoundingClientRect();
        inner.current.style.transform = `translate(${(e.clientX - (b.left + b.width / 2)) * strength}px, ${(e.clientY - (b.top + b.height / 2)) * strength}px)`;
      }}
      onPointerLeave={() => {
        if (inner.current) inner.current.style.transform = '';
      }}
    >
      <span ref={inner} className="magnetic flex w-full">
        {children}
      </span>
    </span>
  );
}
