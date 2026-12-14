import type { ClassCardModel } from '@/features/classes/classes-service';

/** Current classes only, in list order, and how many past ones were left out (P18-13). */
export function currentClasses(classes: readonly ClassCardModel[]) {
  const current = classes.filter(item => !item.past);
  return { current, pastHidden: classes.length - current.length };
}
