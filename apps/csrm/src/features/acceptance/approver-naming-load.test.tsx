import { act, renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

/*
 * Code review WL-03 (17.1-UI-SPEC §4; X-14): Participants' naming hook shows the approver at once and loads the work that
 * sends it with import() (ruling 30). When that load fails (a chunk that can't be fetched after a deploy, or a dropped
 * connection), the page must not keep the approver shown at the pending opacity: it rolls back and says so with family
 * V2's copy and Try again, as a refused naming does. Strapi has recorded nothing.
 */

vi.mock('@/features/acceptance/approver-naming', () => {
  throw new Error('Loading chunk approver-naming failed.');
});
vi.mock('@/features/responses/response-actions', () => ({ nominateRiskOwnersAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/a1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { useExecutiveApproverNaming } from '@/features/responses/participants-section';

import type { ApproverRisk } from './acceptance-domain';

const sam = { documentId: 'sam-id', displayName: 'Sam Reyes' };
const risks: ApproverRisk[] = [
  { documentId: 'R-1', riskNumber: 'R-1', riskStatement: 'Portal takeover', riskOwner: 'riley-id', executiveApprover: null, needsApprover: true },
];

describe('naming executive approvers when the naming work fails to load (code review WL-03)', () => {
  it('rolls the shown approver back and says so with V2’s copy and Try again', async () => {
    const error = vi.spyOn(toast, 'error').mockImplementation(() => 'error');
    const { result } = renderHook(() => useExecutiveApproverNaming({ assessmentId: 'a1', requestId: 'req1', risks }));
    await act(async () => { await result.current.apply(sam, ['R-1']); });
    expect(result.current.pending).toBe(false);
    expect(result.current.overlay).toBeNull();
    expect(error).toHaveBeenCalledWith('We couldn’t set the executive approver. Try again.', expect.objectContaining({ duration: Infinity, action: expect.objectContaining({ label: 'Try again' }) }));
  });
});
