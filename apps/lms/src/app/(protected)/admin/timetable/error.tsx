'use client';
import { PageHeader } from '@/components/page/page-header';
import { StatePanel } from '@/features/shell/state-panel';
export default function TimetableError({ reset }: { reset: () => void }) {
  return <><PageHeader title="Admin timetable" /><StatePanel message="Timetable is unavailable. Try again." retryLabel="Retry timetable" retry={async () => { reset(); return undefined; }} /></>;
}
