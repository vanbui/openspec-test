import * as React from 'react';
import { Circle, Diamond, Octagon, Triangle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ratingFg, type Rating } from '@/components/ui/badge';

/* The rating ladder's shapes (as in RatingBadge), for marks on the map and in the list */
const shape: Record<Rating, { Icon: LucideIcon; fill: boolean }> = {
  Low: { Icon: Circle, fill: false },
  Moderate: { Icon: Diamond, fill: true },
  High: { Icon: Triangle, fill: true },
  Critical: { Icon: Octagon, fill: true },
};

export function RatingShape({ rating, className, style }: { rating: Rating; className?: string; style?: React.CSSProperties }) {
  const { Icon, fill } = shape[rating];
  return (
    <Icon
      aria-hidden="true"
      className={cn('size-[0.6875rem]', className)}
      strokeWidth={2.75}
      fill={fill ? 'currentColor' : 'none'}
      style={{ color: ratingFg[rating], ...style }}
    />
  );
}

/* A mark at rest: the shape on a small card-coloured disc */
export function RatingToken({ rating, size = 20, quiet, className }: { rating: Rating; size?: number; quiet?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, color: ratingFg[rating] }}
      className={cn('grid shrink-0 place-items-center rounded-full border border-current/40 bg-card', quiet && 'border-dashed', className)}
    >
      <RatingShape rating={rating} className={size < 20 ? 'size-[0.5625rem]' : undefined} />
    </span>
  );
}
