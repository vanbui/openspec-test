import { AnnouncementsPage } from '@/features/announcements/announcements-view';
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <AnnouncementsPage query={await searchParams} />;
}
