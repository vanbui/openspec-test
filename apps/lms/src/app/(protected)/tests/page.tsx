import { getTestList } from '@/features/tests/test-service';
import { TestListView } from '@/features/tests/test-view';
export default async function TestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <TestListView result={await getTestList(await searchParams)} />;
}
