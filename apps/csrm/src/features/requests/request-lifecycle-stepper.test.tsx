import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { StatusBadge } from '@/components/csrm/status-badge';

import { legacyReleasedStepKey, requestLifecycleStepKeys, type RequestLifecycle, type RequestLifecycleStep } from './request-domain';
import { RequestLifecycleStepper } from './request-lifecycle-stepper';

function labelFor(key: string): string {
  const words = key.replaceAll('-', ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function lifecycle(currentKey: RequestLifecycle['currentKey'] = 'questionnaire-released', terminal = false): RequestLifecycle {
  const currentIndex = requestLifecycleStepKeys.indexOf(currentKey);
  return {
    currentKey,
    currentLabel: labelFor(currentKey),
    terminal,
    nextAction: terminal ? null : { actor: 'requestor', holder: 'requestor', summary: 'Answer and submit the questionnaire.', href: '/app/questionnaires/q-1' },
    steps: requestLifecycleStepKeys.map((key, index) => ({
      key,
      label: labelFor(key),
      state: terminal || index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'future',
    })),
  };
}

function stateLabels(): string[] {
  const list = screen.getByRole('list', { name: 'Assessment request lifecycle' });
  return within(list).getAllByTestId('lifecycle-step-state').map((element) => element.textContent ?? '');
}

/*
 * The compact block is the stepper's phone presentation (X-9): it carries `md:hidden`, so jsdom, which applies
 * no media queries, renders it at every width. Phone width therefore means this block.
 */
function compactBlock(): HTMLElement {
  const stepper = screen.getByRole('region', { name: /^Current lifecycle state:/ });
  const block = stepper.querySelector<HTMLElement>('.md\\:hidden');
  expect(block, 'the stepper’s compact block').not.toBeNull();
  return block!;
}

function compactNextActionLine(): HTMLElement {
  return within(compactBlock()).getByText('Next action:').closest('p') as HTMLElement;
}

describe('RequestLifecycleStepper', () => {
  it('renders the current state and the accessible ordered lifecycle', () => {
    const view = render(<RequestLifecycleStepper lifecycle={lifecycle()} />);
    expect(screen.getByRole('heading', { name: /Current lifecycle state: Questionnaire released/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Assessment request lifecycle' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Questionnaire released');
    expect(stateLabels()).toEqual(['Completed', 'Completed', 'Completed', 'Current', 'Future', 'Future', 'Future', 'Future', 'Future', 'Future']);
    expect(within(screen.getByRole('list', { name: 'Assessment request lifecycle' })).getAllByRole('listitem').map((item) => item.querySelectorAll('svg').length)).toEqual(Array.from({ length: 10 }, () => 1));
    // UI-D23: the stepper holds the phone's one next action, hidden from 768px, where the hub's line shows instead.
    expect(compactNextActionLine()).toHaveTextContent('Next action: Answer and submit the questionnaire.');
    expect(within(compactNextActionLine()).getByRole('link', { name: 'Answer and submit the questionnaire.' })).toHaveAttribute('href', '/app/questionnaires/q-1');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(view.container.querySelector('form')).toBeNull();
  });

  it('reads Step n of m, then the next action, then the disclosure below 768px (X-9, UI-SPEC §6.3)', () => {
    render(<RequestLifecycleStepper lifecycle={{ ...lifecycle('submitted'), nextAction: { actor: 'requestor', holder: 'analyst', summary: 'The Security Analyst is reviewing your request and will send you a questionnaire to answer.' } }} />);
    const block = compactBlock();
    expect(block).toHaveClass('md:hidden');
    const stepLine = within(block).getByText('Step 2 of 10');
    expect(stepLine).toHaveClass('tabular-nums', 'font-medium');
    const toggle = within(block).getByRole('button', { name: 'Show all steps' });
    // In order: the step line, the next action, then the disclosure.
    const order = [stepLine, compactNextActionLine(), toggle];
    for (const [index, element] of order.slice(1).entries()) {
      expect(order[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // The viewer does not hold the step: plain text, decided from holder, never from the words (D-27).
    expect(compactNextActionLine()).toHaveTextContent('Next action: The Security Analyst is reviewing your request and will send you a questionnaire to answer.');
    expect(within(compactNextActionLine()).queryByRole('link')).not.toBeInTheDocument();
  });

  it('reveals the full ordered list from the disclosure and keeps focus on it (D-26)', async () => {
    const user = userEvent.setup();
    render(<RequestLifecycleStepper lifecycle={lifecycle('submitted')} />);
    const list = screen.getByRole('list', { name: 'Assessment request lifecycle' });
    const toggle = within(compactBlock()).getByRole('button', { name: 'Show all steps' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', list.id);
    expect(list.id).not.toBe('');
    // Below 768px the list is not displayed until expanded; from 768px it shows as today.
    expect(list).toHaveClass('hidden', 'md:grid');

    await user.click(toggle);
    expect(toggle).toHaveAccessibleName('Hide all steps');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveFocus();
    expect(list).not.toHaveClass('hidden');
    // Expanded on a phone, the list is one column: every column count applies from 768px only.
    for (const className of list.className.split(/\s+/).filter((name) => name.includes('grid-cols-'))) {
      expect(className).toMatch(/^(md|lg|xl):grid-cols-/);
    }
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);

    await user.click(toggle);
    expect(toggle).toHaveAccessibleName('Show all steps');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
    expect(list).toHaveClass('hidden');
  });

  it('replaces the summary with the page’s override, as plain text (D-28)', () => {
    render(<RequestLifecycleStepper lifecycle={{ ...lifecycle('submitted'), nextAction: { actor: 'analyst', holder: 'analyst', summary: 'Generate the questionnaire.', href: '/app/review/requests/request-1' } }} nextActionOverride="Questionnaire generation is in progress. Review the questionnaire when it’s ready." />);
    expect(compactNextActionLine()).toHaveTextContent('Next action: Questionnaire generation is in progress. Review the questionnaire when it’s ready.');
    expect(within(compactNextActionLine()).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText('Generate the questionnaire.')).not.toBeInTheDocument();
  });

  it('shows terminal text only when closed, with no next action', () => {
    const view = render(<RequestLifecycleStepper lifecycle={{ ...lifecycle(), nextAction: { actor: 'analyst', holder: 'requestor', summary: 'The Requestor is answering the questionnaire.' } }} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(compactNextActionLine()).toHaveTextContent('Next action: The Requestor is answering the questionnaire.');
    expect(screen.queryByText(/This request is closed/)).not.toBeInTheDocument();
    // The disclosure is the stepper's only control: it changes nothing but what is shown.
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Show all steps']);
    expect(view.container.querySelector('form')).toBeNull();
    view.rerender(<RequestLifecycleStepper lifecycle={lifecycle('assessment-released', true)} />);
    expect(screen.getByText(/This request is closed/)).toBeInTheDocument();
    expect(screen.queryByText('Next action:')).not.toBeInTheDocument();
    expect(stateLabels()).toEqual(Array.from({ length: 10 }, () => 'Completed'));
  });

  /*
   * Phase 17 D-07 (X-41, 17-UI-SPEC §14.5): the response step is step 7 of 10. A request that never ran a round and moved
   * past it reads that step as Not used: a future step's frame with the caption Not used and a 12px SkipForward.
   */
  it('shows the response step while it is current, as Step 7 of 10 (D-07)', () => {
    render(<RequestLifecycleStepper lifecycle={{ ...lifecycle('released-for-response'), currentLabel: 'Released for response' }} />);
    expect(screen.getByRole('heading', { name: 'Current lifecycle state: Released for response' })).toBeInTheDocument();
    expect(within(compactBlock()).getByText('Step 7 of 10')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Released for response');
  });

  it('reads a skipped step as Not used, in the caption style with a 12px icon (X-41)', () => {
    const reviewed = lifecycle('assessment-reviewed');
    const steps = reviewed.steps.map((step) => (step.key === 'released-for-response' ? { ...step, state: 'skipped' as const } : step));
    render(<RequestLifecycleStepper lifecycle={{ ...reviewed, steps }} />);
    expect(stateLabels()).toEqual(['Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Not used', 'Current', 'Future', 'Future']);
    const list = screen.getByRole('list', { name: 'Assessment request lifecycle' });
    const skipped = within(list).getAllByRole('listitem')[6];
    expect(skipped).toHaveTextContent('Released for response');
    expect(skipped).not.toHaveAttribute('aria-current');
    const caption = within(skipped).getByTestId('lifecycle-step-state');
    expect(caption).toHaveClass('text-xs', 'text-muted-foreground');
    const icon = caption.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveClass('size-3');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    // The frame is a future step's: the same classes as the step after the current one.
    expect(skipped.className).toBe(within(list).getAllByRole('listitem')[8].className);
    // The compact form counts it: the current step is 8 of 10.
    expect(within(compactBlock()).getByText('Step 8 of 10')).toBeInTheDocument();
  });

  /*
   * Phase 17.1 (D-49, D-53; UI-D15; 17.1-UI-SPEC §11.4): the ten steps end Assessment reviewed, Awaiting acceptance and
   * the terminal Closed. The stepper renders the served keys and labels, so these cases pin what it shows for each.
   */
  it('shows Awaiting acceptance while it is current, as Step 9 of 10 (D-49)', () => {
    render(<RequestLifecycleStepper lifecycle={lifecycle('awaiting-acceptance')} />);
    expect(screen.getByRole('heading', { name: 'Current lifecycle state: Awaiting acceptance' })).toBeInTheDocument();
    expect(within(compactBlock()).getByText('Step 9 of 10')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Awaiting acceptance');
    expect(stateLabels()).toEqual(['Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Current', 'Future']);
    expect(screen.queryByText(/This request is closed/)).not.toBeInTheDocument();
  });

  it('ends a request closed under this flow at the terminal Closed, every step completed, with no next action (D-53)', () => {
    render(<RequestLifecycleStepper lifecycle={{ ...lifecycle('closed', true), currentLabel: 'Closed' }} />);
    expect(screen.getByRole('heading', { name: 'Current lifecycle state: Closed' })).toBeInTheDocument();
    const items = within(screen.getByRole('list', { name: 'Assessment request lifecycle' })).getAllByRole('listitem');
    expect(items).toHaveLength(10);
    expect(items.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Draft', 'Submitted', 'Questionnaire generated', 'Questionnaire released', 'Questionnaire submitted', 'Assessment drafted',
      'Released for response', 'Assessment reviewed', 'Awaiting acceptance', 'Closed',
    ]);
    expect(stateLabels()).toEqual(Array.from({ length: 10 }, () => 'Completed'));
    expect(screen.getByText('This request is closed. All lifecycle steps are complete.')).toBeInTheDocument();
    expect(screen.queryByText('Next action:')).not.toBeInTheDocument();
  });

  it('reads a request released before this flow as Assessment released, with both optional steps Not used (X-41; D-53)', () => {
    const closed = lifecycle('closed', true);
    const steps = closed.steps.map((step) => (step.key === 'closed'
      ? { key: legacyReleasedStepKey as RequestLifecycleStep['key'], label: 'Assessment released', state: 'completed' as const }
      : step.key === 'released-for-response' || step.key === 'awaiting-acceptance' ? { ...step, state: 'skipped' as const } : step));
    render(<RequestLifecycleStepper lifecycle={{ ...closed, currentKey: legacyReleasedStepKey, currentLabel: 'Assessment released', steps }} />);

    expect(screen.getByRole('heading', { name: 'Current lifecycle state: Assessment released' })).toBeInTheDocument();
    expect(stateLabels()).toEqual(['Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Completed', 'Not used', 'Completed', 'Not used', 'Completed']);
    const items = within(screen.getByRole('list', { name: 'Assessment request lifecycle' })).getAllByRole('listitem');
    expect(items[6]).toHaveTextContent('Released for responseNot used');
    expect(items[8]).toHaveTextContent('Awaiting acceptanceNot used');
    expect(items[9]).toHaveTextContent('Assessment releasedCompleted');
    expect(screen.queryByText('Closed')).not.toBeInTheDocument();
    for (const index of [6, 8]) expect(within(items[index]).getByTestId('lifecycle-step-state').querySelector('svg')).toHaveClass('size-3');
  });

  it('labels the closed request Closed beside its assessment’s Released, through the one mapping (D-53)', () => {
    render(<p><StatusBadge status="closed" /> <StatusBadge family="assessment" value="approved" /></p>);
    expect([...document.querySelectorAll('[data-slot="badge"]')].map((badge) => badge.textContent)).toEqual(['Closed', 'Released']);
  });

  it('omits the step line when the current step is not among the served steps', () => {
    render(<RequestLifecycleStepper lifecycle={{ ...lifecycle('submitted'), steps: [] }} />);
    expect(within(compactBlock()).queryByText(/^Step \d+ of \d+$/)).not.toBeInTheDocument();
    expect(compactNextActionLine()).toHaveTextContent('Next action: Answer and submit the questionnaire.');
    expect(within(compactBlock()).getByRole('button', { name: 'Show all steps' })).toBeInTheDocument();
  });

  it('sets the heading at the panel title size at every width and each step label as a caption at 500 (UI-D24)', () => {
    render(<RequestLifecycleStepper lifecycle={lifecycle()} />);
    expect(screen.getByRole('heading', { name: /^Current lifecycle state:/ })).toHaveClass('text-heading-sm');
    const list = screen.getByRole('list', { name: 'Assessment request lifecycle' });
    for (const label of within(list).getAllByText(/^Step \d$/)) expect(label).toHaveClass('text-xs', 'font-medium');
  });

  /*
   * 22-24 (the pilot's ruling P22-E1 item 6, option (a); 22-UI-SPEC pilot amendment 11): a request whose questionnaire
   * was started without AI reads the served third step `Questionnaire started`, never `Questionnaire generated`, and the
   * served next actions. The stepper renders what is served; it adds no copy of its own.
   */
  function startedLifecycle(nextAction: RequestLifecycle['nextAction']): RequestLifecycle {
    const base = lifecycle('submitted');
    const steps = requestLifecycleStepKeys.map((key, index): RequestLifecycleStep => (index === 2
      ? { key: 'questionnaire-started', label: 'Questionnaire started', state: 'current' }
      : { key, label: labelFor(key), state: index < 2 ? 'completed' : 'future' }));
    return { ...base, currentKey: 'questionnaire-started', currentLabel: 'Questionnaire started', steps, nextAction };
  }

  it('reads a questionnaire started without AI as Questionnaire started, Step 3 of 10, never generated (P22-E1 item 6)', () => {
    render(<RequestLifecycleStepper lifecycle={startedLifecycle({ actor: 'requestor', holder: 'analyst', summary: 'Bob Doe is preparing your questionnaire before sending it to you.' })} />);
    expect(screen.getByRole('heading', { name: 'Current lifecycle state: Questionnaire started' })).toBeInTheDocument();
    expect(within(compactBlock()).getByText('Step 3 of 10')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Assessment request lifecycle' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Questionnaire started');
    expect(screen.queryByText('Questionnaire generated')).not.toBeInTheDocument();
    // The Requestor does not hold the step: the served line, as plain text.
    expect(compactNextActionLine()).toHaveTextContent('Next action: Bob Doe is preparing your questionnaire before sending it to you.');
    expect(within(compactNextActionLine()).queryByRole('link')).not.toBeInTheDocument();
  });

  it('gives the analyst who holds the started step the served action, linked to the questionnaire (P22-E1 item 6)', () => {
    render(<RequestLifecycleStepper lifecycle={startedLifecycle({ actor: 'analyst', holder: 'analyst', summary: 'Add questions, then release the questionnaire.', href: '/app/review/questionnaires/q-1' })} />);
    expect(compactNextActionLine()).toHaveTextContent('Next action: Add questions, then release the questionnaire.');
    expect(within(compactNextActionLine()).getByRole('link', { name: 'Add questions, then release the questionnaire.' })).toHaveAttribute('href', '/app/review/questionnaires/q-1');
    expect(screen.queryByText('Questionnaire generated')).not.toBeInTheDocument();
  });

  it('remains readable from text after colour-bearing classes are removed and tolerates no lifecycle', () => {
    const view = render(<RequestLifecycleStepper lifecycle={lifecycle()} />);
    for (const element of view.container.querySelectorAll('[class]')) {
      element.setAttribute('class', (element.getAttribute('class') ?? '').replaceAll(/(?:bg|text|border|ring)-[\w-]+/g, ''));
    }
    expect(stateLabels()).toEqual(['Completed', 'Completed', 'Completed', 'Current', 'Future', 'Future', 'Future', 'Future', 'Future', 'Future']);
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Questionnaire released');
    view.rerender(<RequestLifecycleStepper lifecycle={undefined} />);
    expect(view.container).toBeEmptyDOMElement();
  });
});
