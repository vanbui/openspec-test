import { notFound } from 'next/navigation';
import { getWorkInventory } from '@/features/work/work-service';
import { TodoView } from '@/features/work/todo-view';

/** R4 To do (UI16-01): admitted before streaming; a reader with neither Student work capability gets the uniform 404. */
export default async function TodoPage() {
  const inventory = await getWorkInventory();
  if (!inventory.applicable) notFound();
  return <TodoView inventory={inventory} now={new Date()} />;
}
