import { documentIdSchema } from '@/features/classes/classes-schema';

/** A subject-level as an enrolled class supplies it; ids are required before it can be a practice choice. */
export type EnrolledSubjectLevel = {
  documentId?: string; displayName?: string;
  subject?: { documentId?: string; name?: string; displayOrder?: number };
  level?: { documentId?: string; name?: string; value?: number };
};
export type LevelChoice = { subjectLevelId: string; levelId?: string; label: string; value?: number };
export type SubjectChoice = { subjectId: string; name: string; displayOrder?: number; levels: LevelChoice[] };
export type ReviewMode = 'due' | 'all';
export type PracticeContext =
  | { status: 'ready'; subject: SubjectChoice; level: LevelChoice; knowledgePointId?: string; review: ReviewMode }
  | { status: 'choose-level'; subject: SubjectChoice }
  | { status: 'not-found' };

const valid = (value: unknown): value is string => typeof value === 'string' && documentIdSchema.safeParse(value).success;
const one = (value: unknown) => Array.isArray(value) ? (value.length === 1 ? value[0] : undefined) : value;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * UI16-17: every distinct subject-level of the Student's current enrolment, grouped by subject, including subjects with
 * no attempt or set. A subject-level without its own, subject and level ids can't be filtered safely, so it is not a
 * choice; the same subject-level from two classes is one choice.
 */
export function subjectChoices(levels: readonly (EnrolledSubjectLevel | undefined)[]): SubjectChoice[] {
  const subjects = new Map<string, SubjectChoice>();
  const seen = new Set<string>();
  for (const row of levels) {
    if (!row || !valid(row.documentId) || !valid(row.subject?.documentId) || !valid(row.level?.documentId) || seen.has(row.documentId)) continue;
    seen.add(row.documentId);
    const subjectId = row.subject!.documentId!;
    const subject = subjects.get(subjectId) ?? { subjectId, name: row.subject!.name?.trim() || 'Subject name unavailable', displayOrder: row.subject!.displayOrder, levels: [] };
    subject.levels.push({ subjectLevelId: row.documentId, levelId: row.level!.documentId, label: row.level!.name?.trim() || row.displayName?.trim() || 'Level name unavailable', value: row.level!.value });
    subjects.set(subjectId, subject);
  }
  for (const subject of subjects.values()) subject.levels.sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity) || compare(a.label, b.label) || compare(a.subjectLevelId, b.subjectLevelId));
  return [...subjects.values()].sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity) || compare(a.name, b.name) || compare(a.subjectId, b.subjectId));
}

/**
 * The verified context for /practice/[subjectId]: the subject must be in the current enrolment, a level must be explicit
 * when the subject has more than one, and a topic id is only carried when it is well formed (the catalogue verifies it).
 * Query values are never trusted for labels.
 */
export function resolvePracticeContext(choices: readonly SubjectChoice[], subjectId: string, query: Record<string, unknown>): PracticeContext {
  const subject = valid(subjectId) ? choices.find(choice => choice.subjectId === subjectId) : undefined;
  if (!subject) return { status: 'not-found' };
  const levelId = one(query.levelId), topic = one(query.knowledgePointId), review = one(query.review);
  const level = valid(levelId) ? subject.levels.find(choice => choice.levelId === levelId) : subject.levels.length === 1 ? subject.levels[0] : undefined;
  if (!level) return { status: 'choose-level', subject };
  return { status: 'ready', subject, level, review: review === 'all' ? 'all' : 'due', ...(valid(topic) ? { knowledgePointId: topic } : {}) };
}

/** One validated link into practice; anything that isn't a well-formed id is dropped, never forwarded. */
export function practiceHref({ subjectId, levelId, knowledgePointId, review }: { subjectId: string; levelId?: string; knowledgePointId?: string; review?: ReviewMode }): string | undefined {
  if (!valid(subjectId)) return undefined;
  const query = new URLSearchParams();
  if (valid(levelId)) query.set('levelId', levelId);
  if (valid(knowledgePointId)) query.set('knowledgePointId', knowledgePointId);
  if (review === 'all') query.set('review', 'all');
  const search = query.toString();
  return `/practice/${subjectId}${search ? `?${search}` : ''}`;
}
