'use client';

import { PublicFrame } from '@/components/shell/public-frame';
import { ApplicationErrorContent } from '@/components/shell/fallback-content';

/** Sign-in has no layout of its own, so its error boundary brings the public frame. */
export default function SignInError() {
  return <PublicFrame width="compact"><ApplicationErrorContent /></PublicFrame>;
}
