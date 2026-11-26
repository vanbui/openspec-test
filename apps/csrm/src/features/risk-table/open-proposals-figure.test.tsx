import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { OpenProposalsFigure } from './open-proposals-figure';

/*
 * 18-17 (18-UI-SPEC §1.2; UI-D15): while any AI proposals are open, the Risks toolbar shows `{n} open AI
 * {proposal|proposals}` as a figure link to the Overview's AI proposals section. The page renders it on the server.
 */
describe('OpenProposalsFigure', () => {
  it('links the open count to the Overview’s #ai-proposals, singular and plural', () => {
    const { unmount } = render(<OpenProposalsFigure assessmentId="a 1" proposals={{ openCount: 3 }} />);
    expect(screen.getByRole('link', { name: '3 open AI proposals' })).toHaveAttribute('href', '/app/review/assessments/a%201#ai-proposals');
    unmount();
    render(<OpenProposalsFigure assessmentId="a1" proposals={{ openCount: 1 }} />);
    expect(screen.getByRole('link', { name: '1 open AI proposal' })).toHaveAttribute('href', '/app/review/assessments/a1#ai-proposals');
  });

  it('shows nothing while none are open, or when the read served no count', () => {
    const { container } = render(<><OpenProposalsFigure assessmentId="a1" proposals={{ openCount: 0 }} /><OpenProposalsFigure assessmentId="a1" proposals={null} /></>);
    expect(container).toBeEmptyDOMElement();
  });
});
