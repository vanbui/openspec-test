import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Field } from './field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

describe('Field (UIX-06)', () => {
  it('labels the control and describes it by hint then error, marking it invalid', () => {
    render(<Field label="Class code" hint="Six letters from your Tutor." error="Enter the class code.">{c => <Input {...c} />}</Field>);
    const input = screen.getByRole('textbox', { name: 'Class code' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const ids = input.getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0])!.textContent).toBe('Six letters from your Tutor.');
    expect(document.getElementById(ids[1])!.textContent).toBe('Enter the class code.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('omits aria-describedby and aria-invalid when there is nothing to describe', () => {
    render(<Field label="Feedback" optional>{c => <Textarea {...c} />}</Field>);
    const box = screen.getByRole('textbox', { name: /^Feedback\s*\(optional\)$/ });
    expect(box.hasAttribute('aria-describedby')).toBe(false);
    expect(box.hasAttribute('aria-invalid')).toBe(false);
    expect(box.className).toContain('lms-control');
  });
  it('announces an error raised after a submit', () => {
    render(<Field label="Page" error="Enter a page from 1 to 3." announceError>{c => <Input {...c} />}</Field>);
    expect(screen.getByRole('alert').textContent).toBe('Enter a page from 1 to 3.');
  });
  it('renders a group as a fieldset with a legend and the description on the group', () => {
    render(<Field legend="Answer" error="Choose an answer.">{c => <RadioGroup aria-describedby={c['aria-describedby']}>
      <RadioGroupItem id="a" value="a">Option A</RadioGroupItem><RadioGroupItem id="b" value="b">Option B</RadioGroupItem>
    </RadioGroup>}</Field>);
    const group = screen.getByRole('group', { name: 'Answer' });
    expect(group.tagName).toBe('FIELDSET');
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Option A' })).toBeTruthy();
  });
  it('gives the native select the shared control box', () => {
    render(<Field label="Class">{c => <NativeSelect {...c}><option>All classes</option></NativeSelect>}</Field>);
    expect(screen.getByRole('combobox', { name: 'Class' }).className).toContain('lms-control');
  });
});
