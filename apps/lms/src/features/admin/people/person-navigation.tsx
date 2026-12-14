import Link from 'next/link';
import { personHref } from './query';
export function PersonNavigation({ personId, back, current, family = false, history = false }: { personId: string; back: string; current: 'Overview' | 'Family' | 'History'; family?: boolean; history?: boolean }) {
  return <nav aria-label="Person pages" className="flex flex-wrap gap-4">{(['Overview', ...(family ? ['Family'] : []), ...(history ? ['History'] : [])] as const).map(label => <Link className="lms-inline-link" key={label} aria-current={current === label ? 'page' : undefined} href={personHref(personId, back, label === 'Overview' ? '' : `/${label.toLowerCase()}`)}>{label}</Link>)}</nav>;
}
