/** Theme comes from the compiled application; each host run executes both viewport projects. */
export const studentViewports = [{ width: 375, height: 812 }, { width: 1440, height: 900 }] as const;
export type AccessibilityState = 'populated' | 'empty' | 'refused' | 'error' | 'partial' | 'scanned';
export type StudentView = { id: string; path: string; family: 'classes' | 'modules' | 'profile' | 'writing' | 'tests' | 'practice' | 'progress' | 'announcement' | 'material' | 'video' | 'todo'; states: readonly AccessibilityState[]; emptyUnavailable?: string; player?: boolean };
const id = (character: string) => character.repeat(24);
const detailOnly = 'A singular record has no valid empty representation; absent records are refused, never counted as empty.';
const standard = ['populated', 'empty', 'refused', 'error'] as const;
const detail = ['populated', 'refused', 'error'] as const;
export const studentViews: readonly StudentView[] = [
  { id: 'dashboard', path: '/dashboard', family: 'classes', states: standard },
  // Plan 16-08: /todo. Refusal is the uniform 404 for a reader with no Student work capability (refusal-status.spec.ts).
  { id: 'todo', path: '/todo', family: 'todo', states: ['populated', 'empty', 'error'], emptyUnavailable: undefined },
  // Phase 18 (P18-15): /results reads the same complete own work as To do; refusal is the uniform 404 like /todo.
  { id: 'results', path: '/results', family: 'todo', states: ['populated', 'empty', 'error'], emptyUnavailable: undefined },
  { id: 'classes', path: '/classes', family: 'classes', states: standard },
  { id: 'class-detail', path: `/classes/${id('a')}`, family: 'modules', states: standard },
  { id: 'homework', path: '/homework', family: 'writing', states: standard },
  { id: 'homework-detail', path: `/homework/${id('h')}`, family: 'writing', states: [...detail, 'partial'], emptyUnavailable: detailOnly },
  // Plan 16-09: /submissions/[submissionId] is an admitted redirect to the canonical homework (phase16-writing.spec.ts owns it).
  { id: 'tests', path: '/tests', family: 'tests', states: standard },
  { id: 'test-introduction', path: `/tests/${id('t')}`, family: 'tests', states: detail, emptyUnavailable: detailOnly },
  { id: 'player', path: `/tests/${id('t')}`, family: 'tests', states: detail, emptyUnavailable: 'An admitted test requires questions. Missing questions refuse start.', player: true },
  { id: 'result', path: `/tests/${id('t')}/result`, family: 'tests', states: [...detail, 'partial'], emptyUnavailable: detailOnly },
  // Plan 16-10: /tests/[testId]/analysis is an admitted redirect to the result (phase16-result.spec.ts owns it).
  { id: 'practice', path: '/practice', family: 'practice', states: standard },
  { id: 'subject-practice', path: `/practice/${id('j')}`, family: 'practice', states: standard },
  { id: 'progress', path: '/progress', family: 'progress', states: [...standard, 'partial'] },
  { id: 'mastery', path: '/progress/mastery', family: 'progress', states: standard },
  // Plan 16-13: the all-announcements list; a foreign class filter is the uniform 404 (phase16-announcements.spec.ts).
  { id: 'announcements', path: '/announcements', family: 'announcement', states: ['populated', 'empty', 'error'], emptyUnavailable: undefined },
  { id: 'announcement', path: `/announcements/${id('x')}?classId=${id('a')}`, family: 'announcement', states: detail, emptyUnavailable: detailOnly },
  { id: 'material', path: `/materials/${id('d')}?classId=${id('a')}`, family: 'material', states: [...detail, 'scanned'], emptyUnavailable: 'An empty PDF is invalid. Scanned content is a separate blocked-alternative case.' },
  { id: 'recording', path: `/recordings/${id('r')}?classId=${id('a')}`, family: 'video', states: standard },
  { id: 'homework-video', path: `/homework-videos/${id('v')}?classId=${id('a')}`, family: 'video', states: standard },
  { id: 'profile', path: '/profile', family: 'profile', states: standard },
];
export const studentAccessibilityCells = studentViews.flatMap(view => view.states.flatMap(state => studentViewports.map(viewport => ({ view, state, viewport }))));
export function assertStudentAccessibilityCoverage(cells: readonly { view: { id: string }; state: string; viewport: { width: number; height: number } }[]) {
  const keys = cells.map(cell => `${cell.view.id}:${cell.state}:${cell.viewport.width}x${cell.viewport.height}`);
  if (new Set(keys).size !== keys.length) throw new Error('Duplicate Student accessibility cell');
  const expected = studentViews.flatMap(view => view.states.flatMap(state => studentViewports.map(viewport => `${view.id}:${state}:${viewport.width}x${viewport.height}`)));
  if (keys.length !== expected.length || expected.some(key => !keys.includes(key))) throw new Error('Missing Student accessibility cell');
}
