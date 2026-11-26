import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ThreadClosedLine, ThreadComposer, ThreadEntry, ThreadList } from './thread';

/* Phase 17.2 (17.2-11; D-25; X-16; 13-UI-SPEC §8.2 to §8.4; 17.2-UI-SPEC §5.3, pilot amendment 3): the shared thread pieces. */

describe('ThreadList', () => {
  it('renders an ol with its name and Show earlier entries while earlier entries remain', async () => {
    const onShowEarlier = vi.fn();
    render(<ThreadList earlierCount={3} entries={['a', 'b']} label="Thread on Point 1" onShowEarlier={onShowEarlier} renderEntry={(entry) => <li key={entry}>{entry}</li>} />);
    const list = screen.getByRole('list', { name: 'Thread on Point 1' });
    expect(list.tagName).toBe('OL');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Show earlier entries (3)' }));
    expect(onShowEarlier).toHaveBeenCalledTimes(1);
  });
});

describe('ThreadEntry', () => {
  it('renders a 5,000-character body with markup as plain text, never a link or markup', () => {
    const body = `<a href="https://example.test">x</a> **bold** ${'y'.repeat(4_960)}`;
    const { container } = render(<ol><ThreadEntry body={body} meta="Risk owner · 12 Mar 2027" name="Jane Doe" /></ol>);
    const shown = container.querySelector('[data-thread-body]')!;
    expect(shown.textContent).toBe(body);
    expect(shown.querySelector('a, b, strong')).toBeNull();
    expect(screen.getByRole('article', { name: 'Jane Doe' })).toBeInTheDocument();
  });

  it('leaves the name line out when there is no name, keeping its caption (pilot amendment 3)', () => {
    render(<ol><ThreadEntry body="Reply" meta="Risk owner · 12 Mar 2027" name={null} /></ol>);
    const article = screen.getByRole('article', { name: 'Risk owner · 12 Mar 2027' });
    expect(article.querySelector('.font-medium')).toBeNull();
  });

  it('renders an answer well named by its label', () => {
    render(<ol><ThreadEntry body="Kept." meta="Security Analyst · 12 Mar 2027" name="Answer: Kept" tone="well" wellLabel="Answer: Kept" /></ol>);
    expect(screen.getByRole('group', { name: 'Answer: Kept' })).toHaveTextContent('Kept.');
  });
});

function Composer({ onSubmit, pending = false }: { onSubmit: (value: string) => void; pending?: boolean }) {
  const [value, setValue] = useState('');
  return <ThreadComposer actionLabel="Post reply" hint="Hint" id="reply" label="Reply" onChange={setValue} onSubmit={onSubmit} pending={pending} value={value} />;
}

describe('ThreadComposer', () => {
  it('submits on Ctrl+Enter and on ⌘+Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Composer onSubmit={onSubmit} />);
    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'Hello');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    expect(onSubmit).toHaveBeenNthCalledWith(1, 'Hello');
    expect(onSubmit).toHaveBeenNthCalledWith(2, 'Hello');
  });

  it('refuses a second submit while one is in flight', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Composer onSubmit={onSubmit} pending />);
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    await user.click(screen.getByRole('textbox', { name: 'Reply' }));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ThreadClosedLine', () => {
  it('reads its line beside the lock and can take focus', () => {
    render(<ThreadClosedLine>This point is resolved, so its thread is closed.</ThreadClosedLine>);
    expect(screen.getByText('This point is resolved, so its thread is closed.')).toHaveAttribute('tabindex', '-1');
  });
});
