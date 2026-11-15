import type { Failure } from '@/features/shell/result';
export function testFailureMessage(result: Failure): string {
  switch (result.status) {
    case 'expired': return 'Your session has ended. Sign in again to continue.';
    case 'refused': return 'This test is not available to you. Reload to check your access.';
    case 'not-found': return 'This test could not be found. Return to your assigned tests.';
    case 'rate-limited': return 'Please wait before trying again.';
    case 'unavailable': return result.reason === 'malformed' ? 'We could not load a valid definition or attempt for this test.' : 'Learning services are unavailable right now. Try again shortly.';
  }
}
