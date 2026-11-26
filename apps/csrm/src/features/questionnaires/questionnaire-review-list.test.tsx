import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/questionnaires',
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

/*
 * 18-PLAN-CHECK ruling 14: Questionnaires for review's loading boundary renders its skeleton from a server module, under
 * the list's four columns and its loading name.
 */
describe('Questionnaires for review’s server skeleton (18-03)', () => {
  it('heads the skeleton with the four columns under Loading questionnaire reviews', async () => {
    const { QuestionnaireReviewListSkeleton } = await import('./questionnaire-review-list-skeleton');
    const { container } = render(<QuestionnaireReviewListSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading questionnaire reviews' })).toBeInTheDocument();
    const layout = container.querySelector<HTMLElement>('[data-slot="data-table-loading-desktop"]') as HTMLElement;
    expect(within(layout).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Questionnaire ID', 'Title', 'Assessment request', 'Status',
    ]);
  });
});

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

/* 18-03 (D-10; 18-UI-SPEC §5.4): Questionnaires for review gains Columns beside the density toggle. */
describe('Questionnaires for review’s column chooser (18-03)', () => {
  it('renders Columns beside the density toggle and offers the list’s four columns, the identifier fixed', async () => {
    window.localStorage.clear();
    const { QuestionnaireReviewList } = await import('./questionnaire-review-list');
    const user = userEvent.setup();
    render(<QuestionnaireReviewList questionnaires={[{
      documentId: 'questionnaire-1',
      questionnaireNumber: 'QNR-0001',
      title: 'Customer portal review',
      state: 'submitted',
      release: null,
      assessmentRequest: { availability: 'unavailable' },
    } as unknown as Parameters<typeof QuestionnaireReviewList>[0]['questionnaires'][number]]} />);

    const columnsButton = await screen.findByRole('button', { name: 'Columns' });
    expect(columnsButton.parentElement).toBe(screen.getByRole('button', { name: 'Use compact density' }).parentElement);
    await user.click(columnsButton);
    expect(await screen.findByRole('checkbox', { name: 'Questionnaire ID' })).toHaveAttribute('aria-disabled', 'true');
    for (const name of ['Title', 'Assessment request', 'Status']) expect(screen.getByRole('checkbox', { name })).toBeChecked();
  });
});
