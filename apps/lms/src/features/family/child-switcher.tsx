'use client';

import { useRouter } from 'next/navigation';
import { NativeSelect } from '@/components/ui/native-select';

/** UI20-04: with two or more children, change child and keep the current tab. */
export function ChildSwitcher({ current, tab, options }: { current: string; tab: string; options: { id: string; label: string }[] }) {
  const router = useRouter();
  if (options.length < 2) return null;
  return <div className="grid w-full max-w-xs gap-1">
    <label htmlFor="child-switcher" className="lms-label">Child</label>
    <NativeSelect id="child-switcher" value={current} onChange={event => router.push(`/children/${event.target.value}${tab ? `/${tab}` : ''}`)}>
      {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </NativeSelect>
  </div>;
}
