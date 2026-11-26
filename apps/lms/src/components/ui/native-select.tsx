import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { controlClassName } from './input';

/** A styled native select, for filters and long lists (P11-02). */
function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <span data-slot="native-select" className="lms-native-select">
    <select className={cn(controlClassName, 'lms-native-select-control', className)} {...props} />
    <ChevronDown className="lms-native-select-icon" aria-hidden="true" />
  </span>;
}

export { NativeSelect };
