import { describe, expect, it } from 'vitest';
import { classTests, followUpRows, reasonText, studentDirectory, type ClassRoster } from './roster-model';

const id = (c: string) => c.repeat(24);
const now = new Date('2026-11-28T00:00:00Z');
const columns: ClassRoster['columns'] = [
  { columnId: id('h'), kind: 'WRITING_HOMEWORK', title: 'Recount', moduleId: id('m'), dueAt: '2026-11-20T00:00:00Z', maxPoints: 20 },
  { columnId: id('i'), kind: 'WRITING_HOMEWORK', title: 'Persuasive', moduleId: id('m'), dueAt: '2026-12-20T00:00:00Z', maxPoints: 20 },
  { columnId: id('t'), kind: 'ONLINE_TEST', title: 'Fractions', moduleId: id('m'), dueAt: null, maxPoints: null },
  { columnId: id('o'), kind: 'OFFLINE_TEST', title: 'Paper', moduleId: id('m'), dueAt: null, maxPoints: null },
];
const english: ClassRoster = { classId: id('a'), className: 'English A', columns, rows: [
  { student: { documentId: id('s'), displayName: 'Sam' }, cells: [{ columnId: id('h'), state: 'NOT_SUBMITTED' }, { columnId: id('i'), state: 'NOT_SUBMITTED' }, { columnId: id('t'), state: 'MISSED' }] },
  { student: { documentId: id('u'), displayName: 'Ava' }, cells: [{ columnId: id('h'), state: 'TO_MARK', submissionId: id('x'), submittedAt: null }, { columnId: id('t'), state: 'SUBMITTED', score: 80, submittedAt: null }] },
  { student: { documentId: id('v'), displayName: 'Ben' }, cells: [{ columnId: id('t'), state: 'MISSED' }] },
] };
const maths: ClassRoster = { classId: id('b'), className: 'Maths B', columns: [columns[2]], rows: [{ student: { documentId: id('s'), displayName: 'Sam' }, cells: [{ columnId: id('t'), state: 'MISSED' }] }] };

describe('Tutor roster (P18-19, P18-21, P18-22)', () => {
  it('follows up missed tests and writing not submitted after its due time, most reasons first', () => {
    expect(followUpRows([english, maths], now).map(row => [row.name, row.className, reasonText(row.reasons)])).toEqual([
      ['Sam', 'English A', '1 missed test, 1 overdue homework'], ['Ben', 'English A', '1 missed test'], ['Sam', 'Maths B', '1 missed test'],
    ]);
  });
  it('lists each Student once with all shared classes', () => {
    const directory = studentDirectory([english, maths], now);
    expect(directory.map(row => [row.name, row.classes.map(c => c.className), reasonText(row.reasons)])).toEqual([
      ['Ava', ['English A'], ''], ['Ben', ['English A'], '1 missed test'], ['Sam', ['English A', 'Maths B'], '2 missed tests, 1 overdue homework'],
    ]);
  });
  it('lists test columns per class, writing excluded', () => {
    expect(classTests([english]).map(group => group.tests.map(test => test.title))).toEqual([['Fractions', 'Paper']]);
  });
});
