/*
  LMS mock-up data model. Shapes follow the lms branch (apps/lms + the
  backend content types); every value in the seed is invented.
*/

export type PersonaKey = 'student' | 'parent' | 'tutor' | 'new';
export type Role = 'student' | 'tutor' | 'parent';

export type Person = {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  email: string;
  roles: Role[];
  /** Students: 1–12 */
  yearLevel?: number;
  school?: string;
  dob?: string;
  phone?: string;
  gender?: 'Male' | 'Female' | 'Non-binary' | 'Prefer not to say';
  campusId?: string;
  /** Shown under the name in the account menu */
  title: string;
};

export type Persona = { key: PersonaKey; label: string; personId: string; summary: string };

export type Campus = { id: string; name: string; rooms: string[] };

export type SubjectLevel = { id: string; subject: string; level: string; name: string };

export type Topic = { id: string; subjectLevelId: string; code: string; title: string };

export type Class = {
  id: string;
  name: string;
  subjectLevelId: string;
  period: string;
  start: string;
  end: string;
  /** Free text, as staff type it in the admin */
  schedule: string;
  description: string;
  campusId: string;
  /** Online classes meet on a call; others in a room */
  online: boolean;
  room?: string;
  joinUrl?: string;
  studentIds: string[];
  tutorIds: string[];
  /** Hue for the class chip on the timetable, 0–360 */
  hue: number;
};

export type Module = {
  id: string;
  classId: string;
  title: string;
  description: string;
  type: 'LESSON' | 'TEST';
  order: number;
  start: string;
  end: string;
};

export type Material = {
  id: string;
  classId: string;
  moduleId: string;
  title: string;
  description: string;
  fileName: string;
  pages: number;
  sizeKb: number;
};

export type Video = {
  id: string;
  classId: string;
  moduleId: string;
  kind: 'RECORDING' | 'HOMEWORK_VIDEO';
  title: string;
  description: string;
  uploaded: string;
  durationSec: number;
  status: 'READY' | 'PENDING' | 'UPLOADING' | 'FAILED';
  /** Chapters shown under the player */
  chapters?: { at: number; title: string }[];
};

export type Tier = { points: number; description: string };
export type Criterion = { id: string; name: string; description: string; tiers: Tier[] };

export type Homework = {
  id: string;
  classId: string;
  moduleId: string;
  title: string;
  writingType: string;
  prompt: string;
  opens: string;
  due: string;
  closes: string;
  criteria: Criterion[];
  /** Suggested length, shown beside the word count */
  words?: [number, number];
};

export type MarkVersion = { version: number; at: string; score: number; note?: string; by: string };

export type Marking = {
  feedback: string;
  correction: string;
  /** criterionId → chosen tier points */
  rubric: Record<string, number>;
  /** Set on the first autosave of marking */
  markedAt?: string;
  savedAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  version: number;
  amendedAt?: string;
  amendNote?: string;
  history: MarkVersion[];
};

export type AiStatus = 'none' | 'queued' | 'processing' | 'ready' | 'cancelled' | 'failed';

export type AiSuggestion = {
  status: AiStatus;
  requestedAt?: string;
  feedback?: string;
  correction?: string;
  rubric?: Record<string, number>;
  /** Parts the tutor copied in, so each can be undone */
  adopted?: ('feedback' | 'correction' | 'rubric')[];
};

export type Submission = {
  id: string;
  homeworkId: string;
  studentId: string;
  text: string;
  status: 'DRAFT' | 'SUBMITTED';
  startedAt: string;
  savedAt: string;
  submittedAt?: string;
  marking?: Marking;
  ai?: AiSuggestion;
};

export type Passage = { id: string; title: string; body: string; source?: string };

export type Question = {
  id: string;
  subjectLevelId: string;
  passageId?: string;
  body: string;
  /** A small inline figure drawn by the app: no external images */
  figure?: 'number-line' | 'bar-chart' | 'triangle' | 'cell';
  options: string[];
  correct: number[];
  mode: 'SINGLE' | 'MULTIPLE';
  points: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  explanation: string;
  topicIds: string[];
};

export type Test = {
  id: string;
  classId: string;
  moduleId: string;
  title: string;
  type: 'MODULE' | 'ENTRANCE';
  delivery: 'ONLINE' | 'OFFLINE';
  durationSec?: number;
  opens: string;
  closes: string;
  due: string;
  questionIds: string[];
};

export type Attempt = {
  id: string;
  testId: string;
  studentId: string;
  status: 'IN_PROGRESS' | 'SUBMITTED';
  startedAt: string;
  submittedAt?: string;
  elapsedSec: number;
  /** questionId → chosen option indices */
  answers: Record<string, number[]>;
  flagged: string[];
  /** Percentage 0–100, set on submit */
  score?: number;
  origin?: 'EXPLICIT' | 'TIMER_EXPIRED';
};

export type PracticeItem = {
  id: string;
  studentId: string;
  questionId: string;
  addedAt: string;
  source: 'TEST' | 'PRACTICE';
  streak: number;
  nextReviewAt?: string;
  resolvedAt?: string;
  answers: { at: string; correct: boolean }[];
};

export type SessionStatus = 'SCHEDULED' | 'CANCELLED';

export type Session = {
  id: string;
  classId: string;
  start: string;
  end: string;
  status: SessionStatus;
  kind: 'REGULAR' | 'MAKE_UP';
  /** Original start when the session was moved */
  movedFrom?: string;
  /** Start of the session this one makes up for */
  makeUpFor?: string;
  note?: string;
  /** Topic for the session, shown on the timetable */
  focus?: string;
};

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';
export type AbsenceReason = 'SICK' | 'FAMILY' | 'APPOINTMENT' | 'TRAVEL' | 'OTHER';

export type Attendance = {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  reason?: AbsenceReason;
  /** For tutors only: never shown to students or parents */
  note?: string;
  recordedAt: string;
  recordedBy: string;
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  start: string;
  end: string;
  audience: 'ALL' | 'STUDENTS' | 'TUTORS';
  classIds: string[];
  author: string;
  readBy: string[];
  pinned?: boolean;
};

export type GuardianLink = {
  id: string;
  parentId: string;
  studentId: string;
  relationship: 'PARENT' | 'GUARDIAN' | 'CARER';
  status: 'ACTIVE' | 'REVOKED';
  since: string;
};

export type ConsentKind = 'AI_MARKING' | 'MEDIA' | 'COMMUNICATION';
export type ConsentChange = {
  status: 'GIVEN' | 'WITHDRAWN';
  at: string;
  via: 'PARENT' | 'ENROLMENT' | 'CENTRE';
  by: string;
};
export type Consent = { id: string; studentId: string; kind: ConsentKind; history: ConsentChange[] };

export type ExamLink = {
  token: string;
  testId: string;
  candidate: string;
  expiresAt: string;
  submitted?: { at: string; reference: string; answers: Record<string, number[]> };
};

export type EnrolmentChild = {
  firstName: string;
  lastName: string;
  dob: string;
  yearLevel: number;
  school: string;
  subjects: string[];
  ownEmail?: string;
};

export type Enrolment = {
  id: string;
  reference: string;
  campusId: string;
  guardian: { firstName: string; lastName: string; email: string; phone: string; relationship: GuardianLink['relationship'] };
  children: EnrolmentChild[];
  consents: ConsentKind[];
  submittedAt: string;
  status: 'PENDING' | 'APPROVED';
};

export type ChangeRequest = { id: string; personId: string; message: string; at: string };

export type DB = {
  seq: number;
  people: Person[];
  campuses: Campus[];
  subjectLevels: SubjectLevel[];
  topics: Topic[];
  classes: Class[];
  modules: Module[];
  materials: Material[];
  videos: Video[];
  homework: Homework[];
  submissions: Submission[];
  passages: Passage[];
  questions: Question[];
  tests: Test[];
  attempts: Attempt[];
  practice: PracticeItem[];
  sessions: Session[];
  attendance: Attendance[];
  announcements: Announcement[];
  links: GuardianLink[];
  consents: Consent[];
  examLinks: ExamLink[];
  enrolments: Enrolment[];
  changeRequests: ChangeRequest[];
};
