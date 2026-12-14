import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { createClassesService, createModuleCollection } from '@/features/classes/classes-service';
import { readAllTests } from '@/features/tests/test-service';
import { testStateView } from '@/features/tests/test-state';
import type { ListedTest } from '@/features/tests/test-schema';
import { createWritingService } from '@/features/writing/writing-service';
import type { Homework } from '@/features/writing/writing-schema';
import { homeworkProgress } from '@/features/writing/homework-status';
import type { Result } from '@/features/shell/result';
import { collectComplete } from './complete-collection';
import type { WorkEntry } from './todo-model';

/** The Student's complete own work inventory: every source read to completion, joined to verified classes (UI16-03). */
export type WorkInventory = {
  applicable: boolean;
  entries: WorkEntry[];
  /** False when any applicable source, page or class join failed: no total, empty claim or "all caught up". */
  complete: boolean;
  homeworks?: Homework[];
  tests?: ListedTest[];
  /** resource documentId → verified class title, from complete class and module reads. */
  classOf?: ReadonlyMap<string, string>;
};

const options = () => ({ baseUrl: process.env.LMS_API_BASE_URL });
const classId = (href: string | undefined) => {
  const id = href?.startsWith('/classes/') ? href.slice('/classes/'.length) : undefined;
  return id && /^[a-z0-9]{24}$/.test(id) ? id : undefined;
};
function expire<T>(result: Result<T>): Result<T> {
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Ftodo');
  return result;
}

/** Every enrolled class, then every module of each, as one resource → class map; any failure leaves it unknown. */
async function readClassMap(): Promise<Map<string, string> | undefined> {
  const classes = expire(await collectComplete(async page => {
    const result = await createClassesService(options())({ page, pageSize: 100 });
    if (result.status !== 'available') return result;
    const p = result.data.pagination;
    return p ? { status: 'available', data: { rows: result.data.classes, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } }
      : { status: 'unavailable', reason: 'malformed' };
  }, row => row.href ?? row.title));
  if (classes.status !== 'available') return undefined;
  const modules = createModuleCollection(options());
  const map = new Map<string, string>();
  for (const row of classes.data) {
    const id = classId(row.href);
    if (!id) return undefined;
    const result = expire(await modules(id));
    if (result.status !== 'available') return undefined;
    for (const module of result.data) {
      for (const item of [...(module.onlineTests ?? []), ...(module.writingHomeworks ?? [])]) if (item.documentId) map.set(item.documentId, row.title);
    }
  }
  return map;
}

async function readAllHomework(): Promise<Result<Homework[]>> {
  const service = createWritingService(options());
  return expire(await collectComplete(async page => {
    const result = await service.list({ page, pageSize: 100 });
    if (result.status !== 'available') return result;
    const p = result.data.pagination;
    return p ? { status: 'available', data: { rows: result.data.homeworks, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } }
      : { status: 'unavailable', reason: 'malformed' };
  }, row => row.documentId));
}

/** R4 entries: unsubmitted writing (drafts included) and actionable tests; submitted and missed work are excluded. */
export function workEntries(homeworks: readonly Homework[], tests: readonly ListedTest[], classOf: ReadonlyMap<string, string> | undefined, now: Date): { entries: WorkEntry[]; joined: boolean } {
  const entries: WorkEntry[] = [];
  let joined = true;
  const context = (id: string, entrance: boolean) => {
    if (entrance) return 'Entrance test';
    const title = classOf?.get(id);
    if (!title) joined = false;
    return title;
  };
  for (const homework of homeworks) {
    const progress = homeworkProgress(homework);
    if (progress !== 'not-started' && progress !== 'draft') continue;
    entries.push({ key: `homework:${homework.documentId}`, kind: 'homework', documentId: homework.documentId, title: homework.title?.trim() || 'Writing homework',
      context: context(homework.documentId, false), due: homework.dueDate, href: `/homework/${homework.documentId}`,
      actionLabel: progress === 'draft' ? 'Continue writing' : 'Start writing',
      statuses: [progress === 'draft' ? { label: 'Draft', tone: 'info' } : { label: 'Not started', tone: 'neutral' }] });
  }
  for (const test of tests) {
    const view = testStateView(test, now);
    if (!view.actionable) continue;
    entries.push({ key: `test:${test.documentId}`, kind: 'test', documentId: test.documentId, title: test.title?.trim() || 'Assigned test',
      context: context(test.documentId, test.testType === 'ENTRANCE'), due: test.dueDate, href: view.href, actionLabel: view.actionLabel, note: view.note,
      statuses: [view.personal, ...(view.availability ? [view.availability] : [])] });
  }
  return { entries, joined };
}

export const getWorkInventory = cache(async (): Promise<WorkInventory> => {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return { applicable: false, entries: [], complete: false };
  const eligible = (href: string) => studentCapabilityEligible(shell.access, shell.membership, routeRegistry.find(route => route.href === href)!);
  const homeworkAllowed = eligible('/homework'), testsAllowed = eligible('/tests');
  if (!homeworkAllowed && !testsAllowed) return { applicable: false, entries: [], complete: false };
  const [homework, tests, classOf] = await Promise.all([
    homeworkAllowed ? readAllHomework() : Promise.resolve<Result<Homework[]>>({ status: 'available', data: [] }),
    testsAllowed ? readAllTests().then(expire) : Promise.resolve<Result<ListedTest[]>>({ status: 'available', data: [] }),
    readClassMap(),
  ]);
  const homeworks = homework.status === 'available' ? homework.data : undefined;
  const listed = tests.status === 'available' ? tests.data : undefined;
  const { entries, joined } = workEntries(homeworks ?? [], listed ?? [], classOf, new Date());
  return { applicable: true, entries, complete: !!homeworks && !!listed && !!classOf && joined, homeworks, tests: listed, classOf };
});
