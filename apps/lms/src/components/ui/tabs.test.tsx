import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

function Example({ onValueChange = vi.fn() }) {
  return <Tabs defaultValue="marking" onValueChange={onValueChange}>
    <TabsList aria-label="Workspace sections">
      <TabsTrigger value="essay">Essay</TabsTrigger>
      <TabsTrigger value="marking">Marking</TabsTrigger>
      <TabsTrigger value="suggestions">Suggestions</TabsTrigger>
    </TabsList>
    <TabsContent value="essay">Submitted writing</TabsContent>
    <TabsContent value="marking">Reviewed marking</TabsContent>
    <TabsContent value="suggestions">Suggested feedback</TabsContent>
  </Tabs>;
}

describe('Tabs', () => {
  it('supplies roles, selection, panel associations and the field-height target contract', () => {
    render(<Example />);
    expect(screen.getByRole('tablist', { name: 'Workspace sections' })).toBeInTheDocument();
    const selected = screen.getByRole('tab', { name: 'Marking' });
    const panel = screen.getByRole('tabpanel', { name: 'Marking' });
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(selected).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('aria-labelledby', selected.id);
    expect(screen.queryByRole('tabpanel', { name: 'Essay' })).not.toBeInTheDocument();
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveClass('min-h-[var(--lms-field-height)]');
      expect(tab).toHaveAttribute('data-slot', 'tabs-trigger');
    }
    expect(screen.getByRole('tab', { name: 'Essay' })).toHaveAttribute('aria-selected', 'false');
  });
  it('moves focus with arrows/Home/End and activates only on Enter or Space', async () => {
    const user = userEvent.setup(), onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);
    const marking = screen.getByRole('tab', { name: 'Marking' });
    const essay = screen.getByRole('tab', { name: 'Essay' });
    const suggestions = screen.getByRole('tab', { name: 'Suggestions' });
    await user.tab();
    expect(marking).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(suggestions).toHaveFocus();
    expect(marking).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(essay).toHaveFocus();
    await user.keyboard('{End}');
    expect(suggestions).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(marking).toHaveFocus();
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard('{Home}{Enter}');
    expect(essay).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Essay' })).toBeVisible();
    await user.keyboard('{End}');
    expect(essay).toHaveAttribute('aria-selected', 'true');
    await user.keyboard(' ');
    expect(suggestions).toHaveAttribute('aria-selected', 'true');
    expect(onValueChange.mock.calls).toEqual([['essay'], ['suggestions']]);
  });
  it('supports pointer selection and forwards controlled values and caller classes', async () => {
    const user = userEvent.setup(), onValueChange = vi.fn();
    const view = render(<Tabs value="first" onValueChange={onValueChange} className="custom-root">
      <TabsList aria-label="Sections"><TabsTrigger value="first">First</TabsTrigger><TabsTrigger value="second">Second</TabsTrigger></TabsList>
      <TabsContent value="first" className="custom-panel">First content</TabsContent>
      <TabsContent value="second">Second content</TabsContent>
    </Tabs>);
    await user.click(screen.getByRole('tab', { name: 'Second' }));
    expect(onValueChange).toHaveBeenCalledWith('second');
    expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveClass('custom-panel');
    expect(view.container.firstChild).toHaveClass('custom-root');
  });
});
