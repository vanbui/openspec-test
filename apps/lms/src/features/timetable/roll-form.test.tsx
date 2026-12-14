import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RollForm } from './roll-form';
import { saveSessionRoll } from './roll-actions';
import type { Roll } from './timetable-schema';

vi.mock('./roll-actions', () => ({ saveSessionRoll: vi.fn() }));
const id = (c: string) => c.repeat(24);
const roll = (over: Partial<Roll> = {}): Roll => ({
  session: { documentId: id('s'), class: { documentId: id('c'), name: 'Maths 5A', subjectLevelName: null }, startsAt: '2026-11-30T22:00:00.000Z', endsAt: '2026-11-30T23:00:00.000Z',
    status: 'SCHEDULED', kind: 'REGULAR', campus: { documentId: id('p'), name: 'North' }, room: '4', onlineLink: null, makeUpForStartsAt: null, originalStartsAt: null, changeNote: null },
  rollOpen: true, updatedAt: null,
  entries: [{ student: { documentId: id('a'), displayName: 'Ada' }, attendance: null }, { student: { documentId: id('b'), displayName: 'Ben' }, attendance: null }],
  ...over,
});
beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.resetAllMocks(); });

describe('RollForm (UI19-05, UI19-06)', () => {
  it('marks everyone present, asks for a reason, then saves the whole roll once', async () => {
    vi.mocked(saveSessionRoll).mockImplementation(async input => ({ status: 'available', data: roll({ updatedAt: '2026-11-30T22:05:00.000Z',
      entries: input.entries.map(entry => ({ student: { documentId: entry.studentId, displayName: entry.studentId === id('a') ? 'Ada' : 'Ben' },
        attendance: { status: entry.status, absenceReason: entry.absenceReason ?? null, note: entry.note ?? null, recordedAt: '2026-11-30T22:05:00.000Z' } })) }) }));
    render(<RollForm initial={roll()} />);
    expect(screen.getByRole('button', { name: 'Save roll' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Mark everyone present' }));
    const ben = screen.getByRole('radiogroup', { name: /Ben/ });
    fireEvent.click(within(ben).getByRole('radio', { name: 'Absent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save roll' }));
    expect(await screen.findByText('Choose a reason.')).toBeVisible();
    expect(saveSessionRoll).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'SICK' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save roll' }));
    await waitFor(() => expect(saveSessionRoll).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveSessionRoll).mock.calls[0][0]).toEqual({ sessionId: id('s'), expectedUpdatedAt: null, entries: [
      { studentId: id('a'), status: 'PRESENT', absenceReason: null, note: null }, { studentId: id('b'), status: 'ABSENT', absenceReason: 'SICK', note: null }] });
    expect(await screen.findByText(/^Roll saved/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save roll' })).toBeDisabled();
  });
  it('tells the Tutor when someone else changed the roll, and never overwrites it', async () => {
    vi.mocked(saveSessionRoll).mockResolvedValue({ status: 'conflict' });
    render(<RollForm initial={roll()} />);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: /Ada/ })).getByRole('radio', { name: 'Late' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save roll' }));
    expect(await screen.findByText('Someone else changed this roll. Reload to see their changes.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Reload roll' })).toBeVisible();
  });
  it('shows a closed roll read-only', () => {
    render(<RollForm initial={roll({ rollOpen: false, entries: [{ student: { documentId: id('a'), displayName: 'Ada' },
      attendance: { status: 'EXCUSED', absenceReason: 'TRAVEL', note: null, recordedAt: '2026-11-30T22:05:00.000Z' } }] })} />);
    expect(screen.getByText('The roll for this session is closed.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save roll' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Excused' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Excused' })).toHaveAttribute('aria-checked', 'true');
  });
});
