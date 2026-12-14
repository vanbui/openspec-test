import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/session-adapter', () => ({ actionReloadPath: vi.fn(), readPrivateToken: vi.fn() }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { currentSubmissionId } from './submission-service';

const row = (letter: string, submissionStatus: 'DRAFT' | 'SUBMITTED', submittedAt?: string) => ({ documentId: letter.repeat(24), submissionStatus, submittedAt, href: `/submissions/${letter.repeat(24)}` });
describe('the canonical page chooses one own submission (R5)', () => {
  it('has none when nothing exists, so a visit never creates one', () => {
    expect(currentSubmissionId({ submissions: [] })).toBeUndefined();
  });
  it('resumes the own draft before any submitted writing', () => {
    expect(currentSubmissionId({ submissions: [row('a', 'SUBMITTED', '2026-11-01T00:00:00Z'), row('b', 'DRAFT')] })).toBe('b'.repeat(24));
  });
  it('otherwise shows the most recently submitted writing', () => {
    expect(currentSubmissionId({ submissions: [row('a', 'SUBMITTED', '2026-11-01T00:00:00Z'), row('c', 'SUBMITTED', '2026-11-03T00:00:00Z')] })).toBe('c'.repeat(24));
  });
});
