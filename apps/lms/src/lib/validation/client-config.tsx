'use client';
import { z } from 'zod';

// The content security policy forbids eval. Without this the validator probes for it in the
// browser on first use, which the policy blocks and reports as a violation.
if (typeof window !== 'undefined') z.config({ jitless: true });

/** Rendered once in the root layout so the setting is applied before any client-side validation. */
export function ValidationConfig() {
  return null;
}
