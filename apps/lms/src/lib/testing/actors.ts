/** Fixed fixture identities only; this registry grants no application capability. */
export const actors = [
  { id: 'student-one', name: 'Student One', email: 'lms.student.one@idambox.com', isolated: false },
  { id: 'student-two', name: 'Student Two', email: 'lms.student.two@idambox.com', isolated: false },
  { id: 'tutor', name: 'Tutor One', email: 'lms.tutor@idambox.com', isolated: false },
  { id: 'tutor-analyst', name: 'Tutor Analyst', email: 'lms.tutor.analyst@idambox.com', isolated: false },
  // lms-phase-20-personas (decision 8, option A; UI20-14).
  { id: 'student-year2', name: 'Pip Ngata — Year 2 Student', email: 'lms.student.year2@idambox.com', isolated: false },
  { id: 'student-year11', name: 'Mia Chen — Year 11 Student', email: 'lms.student.year11@idambox.com', isolated: false },
  { id: 'tutor-two', name: 'Tutor Two — second Tutor of two classes', email: 'lms.tutor.two@idambox.com', isolated: false },
  { id: 'parent', name: 'Parent One — two children', email: 'lms.parent@idambox.com', isolated: false },
  { id: 'student-new', name: 'New Student — no classes yet', email: 'lms.student.new@idambox.com', isolated: false },
  // lms Phase 21 (21-07): Administrator One holds only the Admin Role; Administrator Two is also a Tutor and a Parent.
  { id: 'lms-admin-one', name: 'Administrator One', email: 'lms.admin.one@idambox.com', isolated: false },
  { id: 'lms-admin-two', name: 'Administrator Two — also Tutor and Parent', email: 'lms.admin.two@idambox.com', isolated: false },
  // App-owned isolated transport fixtures: never seed these into shared identity stores.
  { id: 'no-enrolment', name: 'No enrolment fixture', email: 'lms.no-enrolment@example.test', isolated: true },
  { id: 'tutor-student', name: 'Tutor and Student fixture', email: 'lms.tutor-student@example.test', isolated: true },
] as const;
export type DevelopmentActor = (typeof actors)[number];
export function parseActor(value: unknown): DevelopmentActor | undefined {
  return actors.find((actor) => actor.id === value);
}
