import { consequenceLabels, likelihoodLabels, ratingFor } from '@/lib/domain';
import type { Rating } from '@/components/ui/badge';
import type { Level, Risk } from '@/lib/types';

/*
  Where things sit on the risk map. A risk has two cells: before controls
  (inherent) and after controls (residual). Inside a cell, marks fill a small
  grid of slots, centred; when there are more risks than slots the last slot
  becomes "+n".
*/

export type Mode = 'before' | 'after';
export type Cell = { l: Level; c: Level };
export type Box = { x: number; y: number; w: number; h: number };
export type Geom = Record<string, Box>;
export type Place = { x: number; y: number; hidden: boolean };

export const levels = [5, 4, 3, 2, 1] as Level[];
export const cols = [1, 2, 3, 4, 5] as Level[];

export const posOf = (k: Risk, mode: Mode): Cell =>
  mode === 'before' ? { l: k.inherentL, c: k.inherentC } : { l: k.residualL, c: k.residualC };
export const keyOf = (cell: Cell) => `${cell.l}-${cell.c}`;
export const ratingAt = (k: Risk, mode: Mode): Rating => {
  const p = posOf(k, mode);
  return ratingFor(p.l, p.c);
};
export const cellWords = (cell: Cell) => `${likelihoodLabels[cell.l - 1]} × ${consequenceLabels[cell.c - 1]}`;
export const moved = (k: Risk) => k.inherentL !== k.residualL || k.inherentC !== k.residualC;
/** Positive when controls bring the score down */
export const drop = (k: Risk) => k.inherentL * k.inherentC - k.residualL * k.residualC;

const GAP = 4;
const PAD = 2;

const fit = (side: number, mark: number) => Math.max(1, Math.floor((side - 2 * PAD + GAP) / (mark + GAP)));

/** 20px marks where a cell can hold two across, 18px on the smallest screens */
export function markSize(geom: Geom) {
  const b = geom['1-1'];
  if (!b) return 20;
  return fit(Math.min(b.w, b.h), 20) >= 2 ? 20 : 18;
}

export function place(risks: Risk[], geom: Geom, mode: Mode, mark: number) {
  const groups = new Map<string, Risk[]>();
  for (const k of risks) {
    const key = keyOf(posOf(k, mode));
    const g = groups.get(key);
    if (g) g.push(k);
    else groups.set(key, [k]);
  }
  const at: Record<string, Place> = {};
  /* `plus` is false when a cell has room for one mark only: the chip is then the whole count */
  const more: { key: string; x: number; y: number; n: number; plus: boolean }[] = [];
  for (const [key, list] of groups) {
    const b = geom[key];
    if (!b) continue;
    const across = fit(b.w, mark);
    const cap = across * fit(b.h, mark);
    const used = Math.min(list.length, cap);
    const over = list.length > cap;
    const rowsUsed = Math.ceil(used / across);
    const slot = (i: number) => {
      const row = Math.floor(i / across);
      const inRow = Math.min(across, used - row * across);
      return {
        x: Math.round(b.x + (b.w - (inRow * mark + (inRow - 1) * GAP)) / 2 + (i % across) * (mark + GAP)),
        y: Math.round(b.y + (b.h - (rowsUsed * mark + (rowsUsed - 1) * GAP)) / 2 + row * (mark + GAP)),
      };
    };
    list.forEach((k, i) => {
      const hidden = over && i >= cap - 1;
      at[k.id] = { ...slot(hidden ? cap - 1 : i), hidden };
    });
    if (over) more.push({ key, ...slot(cap - 1), n: list.length - (cap - 1), plus: cap > 1 });
  }
  return { at, more };
}

/** The straight path a mark travels: from its place before controls to its place after */
export function trail(a: Place, b: Place, mark: number) {
  const x1 = a.x + mark / 2;
  const y1 = a.y + mark / 2;
  const x2 = b.x + mark / 2;
  const y2 = b.y + mark / 2;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return null;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const r = mark / 2 + 2;
  const head = 6;
  return {
    x1,
    y1,
    x2,
    y2,
    sx: x1 + ux * r,
    sy: y1 + uy * r,
    ex: x2 - ux * (r + head - 1),
    ey: y2 - uy * (r + head - 1),
    tx: x2 - ux * r,
    ty: y2 - uy * r,
    deg: (Math.atan2(uy, ux) * 180) / Math.PI,
    line: len - 2 * r - head > 1,
  };
}
