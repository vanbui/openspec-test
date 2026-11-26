import '@testing-library/jest-dom/vitest';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RiskGridCell } from './risk-grid-cell';

/*
 * 18-UI-REVIEW U-12 (18-UI-SPEC §2.4 and Motion): a cell's pending save shows at once at opacity 0.6. Cell commit, fill,
 * paste apply and markers are instant, so the pending state never fades in or out.
 */
describe('a pending cell (U-12)', () => {
  it('shows at the pending opacity at once, with no transition', () => {
    const { container } = render(<RiskGridCell changed columnKey="riskStatement" pending rowId="r1" value="New statement" />);
    const cell = container.querySelector('[data-pending="true"]')!;
    expect(cell).toHaveClass('opacity-60');
    expect(cell.className, 'the pending state does not animate').not.toMatch(/transition|duration-/);
  });
});

/*
 * 18-UI-REVIEW U-07 (18-UI-SPEC §2.4: `PenLine` in `--color-text-secondary`): the cell's and the row header's unsaved
 * markers use secondary text, as the unsaved-changes bar's does.
 */
describe('the unsaved marker (U-07)', () => {
  it('draws the cell’s and the row header’s PenLine in secondary text', () => {
    const { getAllByRole } = render(
      <>
        <RiskGridCell changed columnKey="riskStatement" rowId="r1" value="New statement" />
        <RiskGridCell changed={false} columnKey="riskNumber" rowChanges={1} rowHeader rowId="r1" value="RSK-0001" />
      </>,
    );
    const markers = getAllByRole('img', { name: /^(Unsaved change|1 unsaved change)$/ });
    expect(markers).toHaveLength(2);
    for (const marker of markers) {
      expect(marker).toHaveClass('text-foreground-secondary');
      expect(marker).not.toHaveClass('text-muted-foreground');
    }
  });
});
