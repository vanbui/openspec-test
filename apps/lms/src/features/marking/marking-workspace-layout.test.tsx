import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarkingPanel,
  MarkingTabList,
  MarkingWorkspaceLayout,
} from './marking-workspace-layout';
import { viewport } from './marking-layout-test-utils';

function Example() {
  return (
    <MarkingWorkspaceLayout>
      <MarkingTabList />
      <MarkingPanel value="essay">
        <button>Read essay</button>
      </MarkingPanel>
      <MarkingPanel value="marking">
        <textarea aria-label="Draft" defaultValue="Retained" />
      </MarkingPanel>
      <MarkingPanel value="ai">
        <button>Request suggestions</button>
      </MarkingPanel>
    </MarkingWorkspaceLayout>
  );
}
afterEach(() => vi.unstubAllGlobals());
describe('responsive marking layout', () => {
  it('uses desktop semantics for server output even with a narrow client viewport', () => {
    viewport(375);
    const html = renderToString(<Example />);
    expect(html).not.toContain('role="tab');
    expect(html).not.toContain('hidden=""');
  });
  it('activates manually, excludes hidden panels, and retains identities at 1279/1280', async () => {
    const resize = viewport(1279),
      user = userEvent.setup();
    const { container } = render(<Example />);
    const editor = screen.getByRole('textbox', { name: 'Draft' });
    const panels = Array.from(
      container.querySelectorAll('[data-marking-panel]'),
    );
    const marking = screen.getByRole('tab', { name: 'Marking' });
    expect(screen.getByRole('tabpanel', { name: 'Marking' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Read essay' })).toBeNull();
    marking.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'AI' })).toHaveFocus();
    expect(marking).toHaveAttribute('aria-selected', 'true');
    await user.keyboard(' ');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(editor).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole('tabpanel', { name: 'AI' })).toHaveFocus();
    await user.tab();
    expect(
      screen.getByRole('button', { name: 'Request suggestions' }),
    ).toHaveFocus();
    resize(1280);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(screen.getByRole('textbox')).toBe(editor);
    editor.focus();
    resize(1279);
    expect(marking).not.toBeInTheDocument(); // Only the list is recreated at a breakpoint.
    expect(screen.getByRole('tab', { name: 'Marking' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(editor).toHaveFocus();
    expect(
      Array.from(container.querySelectorAll('[data-marking-panel]')),
    ).toEqual(panels);
    expect(editor).toHaveValue('Retained');
  });
  it('selects the focused desktop essay or suggestion section before hiding other panels', () => {
    const resize = viewport(1280);
    render(<Example />);
    const essay = screen.getByRole('button', { name: 'Read essay' });
    essay.focus();
    resize(1279);
    expect(screen.getByRole('tab', { name: 'Essay' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(essay).toHaveFocus();
    resize(1280);
    const suggestion = screen.getByRole('button', {
      name: 'Request suggestions',
    });
    suggestion.focus();
    resize(375);
    expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(suggestion).toHaveFocus();
  });
});
