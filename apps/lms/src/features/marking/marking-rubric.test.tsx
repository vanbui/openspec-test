import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkingRubric } from './marking-rubric';
import { reviewedDraft, rubricScore, selectTier } from './marking-state';
import type { TutorMarking } from './marking-schema';
import { resizeObserver } from './marking-layout-test-utils';

const base: TutorMarking = {
  documentId: 's'.repeat(24),
  submissionStatus: 'SUBMITTED',
  updatedAt: '2026-11-13T01:00:00.000Z',
  submissionText: 'Essay',
  student: { documentId: 'p'.repeat(24) },
  writingHomework: {
    documentId: 'h'.repeat(24),
    criteria: [
      {
        documentId: 'c'.repeat(24),
        name: 'Ideas',
        description: 'Develop an idea',
        tiers: [
          { points: 0, description: 'Beginning' },
          { points: 2, description: 'Clear' },
        ],
      },
      {
        documentId: 'd'.repeat(24),
        name: 'Structure',
        description: 'Sequence',
        tiers: [{ points: 0, description: 'Beginning' }],
      },
    ],
  },
};
function Example({ editable = true }) {
  const [draft, setDraft] = useState(() => reviewedDraft(base));
  return (
    <MarkingRubric
      base={base}
      draft={draft}
      editable={editable}
      score={rubricScore(base.writingHomework.criteria, draft.tutorRubric)}
      onTierChange={(id, points) => () => {
        if (id && points !== undefined) setDraft(selectTier(draft, id, points));
      }}
    />
  );
}
beforeEach(resizeObserver);
afterEach(() => vi.unstubAllGlobals());
describe('marking rubric rows', () => {
  it('labels and describes each group, starts empty and selects exact zero with Space and arrows', async () => {
    const user = userEvent.setup();
    render(<Example />);
    expect(screen.getAllByRole('radiogroup')).toHaveLength(2);
    expect(
      screen.getByRole('radiogroup', { name: 'Ideas' }),
    ).toHaveAccessibleDescription('Develop an idea');
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
    await user.tab();
    await user.keyboard(' ');
    expect(
      screen.getByRole('radio', { name: /Beginning.*0 points.*Selected/ }),
    ).toBeChecked();
    await user.keyboard('{ArrowDown>}');
    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: /Clear.*2 points.*Selected/ }),
      ).toBeChecked(),
    );
    await user.keyboard('{/ArrowDown}{ArrowUp>}');
    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: /Beginning.*0 points.*Selected/ }),
      ).toBeChecked(),
    );
    await user.keyboard('{/ArrowUp}');
    await user.tab();
    await user.keyboard(' ');
    expect(screen.getByText('Final score: 0 points')).toBeVisible();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(2);
  });
  it('keeps released rows disabled without inventing a selection', () => {
    render(<Example editable={false} />);
    screen
      .getAllByRole('radio')
      .forEach((radio) => expect(radio).toBeDisabled());
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });
});
