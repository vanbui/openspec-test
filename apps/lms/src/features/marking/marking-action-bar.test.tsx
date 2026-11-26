import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MarkingActionBar } from './marking-action-bar';

function Example({ reason = undefined }: { reason?: string }) {
  return (
    <MarkingActionBar
      formId="reviewed-marking"
      dirty={false}
      saving={false}
      saveDisabled={false}
      resetDisabled={false}
      publishReason={reason}
      onPublish={vi.fn()}
      onReset={vi.fn()}
    />
  );
}

describe('marking action bar', () => {
  it('has exactly one action set with short visible labels and task-specific names', () => {
    render(<Example />);
    expect(
      screen.getAllByRole('region', { name: 'Marking actions' }),
    ).toHaveLength(1);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'Save marking' }),
    ).toHaveTextContent(/^Save$/);
    expect(
      screen.getByRole('button', { name: 'Reset marking' }),
    ).toHaveTextContent(/^Reset$/);
    expect(
      screen.getByRole('button', { name: 'Review and publish' }),
    ).toHaveAttribute('aria-disabled', 'false');
  });

  it('submits the associated external form once without placing Save inside it', async () => {
    const submit = vi.fn();
    render(
      <>
        <form
          id="reviewed-marking"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        />
        <Example />
      </>,
    );
    const save = screen.getByRole('button', {
      name: 'Save marking',
    }) as HTMLButtonElement;
    expect(save.closest('form')).toBeNull();
    expect(save.form).toBe(document.getElementById('reviewed-marking'));
    await userEvent.click(save);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it.each(['pointer', 'Enter', 'Space', 'programmatic'] as const)(
    'keeps blocked publish focusable, described and inert on %s',
    async (mode) => {
      const user = userEvent.setup(),
        onPublish = vi.fn();
      render(
        <MarkingActionBar
          formId="reviewed-marking"
          dirty
          saving={false}
          saveDisabled={false}
          resetDisabled={false}
          publishReason="Save marking before publishing."
          onPublish={onPublish}
          onReset={vi.fn()}
        />,
      );
      const publish = screen.getByRole('button', {
        name: 'Review and publish',
      });
      expect(publish).not.toBeDisabled();
      expect(publish).toHaveAttribute('aria-disabled', 'true');
      expect(publish).toHaveAccessibleDescription(
        'Save marking before publishing.',
      );
      expect(
        document.getElementById(publish.getAttribute('aria-describedby')!),
      ).toBeVisible();
      publish.focus();
      expect(publish).toHaveFocus();
      if (mode === 'pointer') await user.click(publish);
      else if (mode === 'programmatic') fireEvent.click(publish);
      else await user.keyboard(mode === 'Enter' ? '{Enter}' : ' ');
      expect(onPublish).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    },
  );
});
