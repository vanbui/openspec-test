/** Fixed fixture identities only; this registry grants no application capability. */
export const actors = [
  { id: 'student-one', name: 'Student One', email: 'lms.student.one@idambox.com', isolated: false },
  { id: 'student-two', name: 'Student Two', email: 'lms.student.two@idambox.com', isolated: false },
  { id: 'tutor', name: 'Tutor One', email: 'lms.tutor@idambox.com', isolated: false },
  { id: 'tutor-analyst', name: 'Tutor Analyst', email: 'lms.tutor.analyst@idambox.com', isolated: false },
  // App-owned isolated transport fixtures: never seed these into shared identity stores.
  { id: 'no-enrolment', name: 'No enrolment fixture', email: 'lms.no-enrolment@example.test', isolated: true },
  { id: 'tutor-student', name: 'Tutor and Student fixture', email: 'lms.tutor-student@example.test', isolated: true },
] as const;
export type DevelopmentActor = (typeof actors)[number];
export function parseActor(value: unknown): DevelopmentActor | undefined {
  return actors.find((actor) => actor.id === value);
}
