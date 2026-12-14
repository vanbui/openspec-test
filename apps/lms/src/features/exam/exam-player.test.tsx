import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ComponentProps, ReactNode } from 'react';
const mock = vi.hoisted(() => ({ controls: undefined as undefined | ((controls: { expired: boolean }) => void), image: vi.fn() }));
vi.mock('@/features/tests/test-player', () => ({ SharedTestPlayer: ({ transport, onControls }: { transport: { image: (id: string, alt: string, report: () => void) => ReactNode }; onControls: (controls: { expired: boolean }) => void }) => {
  mock.controls = onControls; return transport.image('f'.repeat(24), 'Private diagram', () => {});
} }));
vi.mock('./exam-image', () => ({ examImageError: 'Image unavailable on this link. Contact your test organiser.', ExamImage: (props: { alt: string }) => { mock.image(props); return <span>{props.alt}</span>; } }));
import { ExamPlayer, ExamConfirmation } from './exam-player';
it('passes only the bound image action and clears required media when the player expires', () => {
  const imageAction = vi.fn(), expiresAt = '2027-01-01T00:00:00Z';
  render(<ExamPlayer {...{ admission: { linkExpiresAt: expiresAt }, content: [], optionContent: [], saveAction: vi.fn(), submitAction: vi.fn(), imageAction } as unknown as ComponentProps<typeof ExamPlayer>} />);
  expect(screen.getByText('Private diagram')).toBeVisible();
  expect(mock.image).toHaveBeenLastCalledWith(expect.objectContaining({ load: imageAction, fileId: 'f'.repeat(24), expiresAt, alt: 'Private diagram' }));
  act(() => mock.controls?.({ expired: true }));
  expect(screen.queryByText('Private diagram')).toBeNull(); expect(screen.getByText(/Image unavailable/)).toBeVisible();
});
it('keeps submission confirmation free of scores and answers', () => {
  const { container } = render(<ExamConfirmation />);
  expect(screen.getByRole('heading', { name: 'Test submitted' })).toBeVisible(); expect(container.textContent).not.toMatch(/score|correct|result/i);
});
