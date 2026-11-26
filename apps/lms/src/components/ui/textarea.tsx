import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClassName } from './input';

function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(controlClassName, 'lms-textarea', className)} {...props} />;
}

export { Textarea };
