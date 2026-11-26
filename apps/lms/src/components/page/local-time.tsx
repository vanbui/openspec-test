'use client';

import { useSyncExternalStore } from 'react';
import { localDateText, utcDateText } from '@/lib/format';

const subscribe = () => () => {};

/** Renders UTC on the server and the viewer's local time after hydration (P13-10). */
export function LocalTime({ value, prefix }: { value: string; prefix?: string }) {
  const local = useSyncExternalStore(subscribe, () => true, () => false);
  const text = local ? localDateText(value) : utcDateText(value);
  if (!text) return null;
  return <time dateTime={value}>{prefix ? `${prefix} ${text}` : text}</time>;
}
