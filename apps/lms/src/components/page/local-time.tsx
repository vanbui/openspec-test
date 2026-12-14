import { centreDateText } from '@/lib/format';

/** Uses the same centre time during server rendering and hydration. */
export function LocalTime({ value, prefix }: { value: string; prefix?: string }) {
  const text = centreDateText(value);
  if (!text) return null;
  return <time dateTime={value}>{prefix ? `${prefix} ${text}` : text}</time>;
}
