import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';

export const accessSchema = z.strictObject({
  data: z.strictObject({
    displayName: z.string(),
    functions: z.array(z.strictObject({ name: z.string().min(1), menuPath: z.string().min(1) })).max(500),
    operations: z.array(z.string().min(1)).max(1000).refine(values => new Set(values).size === values.length),
  }),
}) satisfies z.ZodType<components['schemas']['CurrentUserAccessResponse']>;

export type EffectiveAccess = z.infer<typeof accessSchema>['data'];
export type AccessResult =
  | { status: 'available'; access: EffectiveAccess }
  | { status: 'expired' }
  | { status: 'refused' }
  | { status: 'unavailable' }
  | { status: 'rate-limited'; retryAt?: number };
