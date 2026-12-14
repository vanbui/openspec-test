import { PageUnavailable } from '@/features/shell/page-unavailable';

/** QA-06: the same uniform message as every refused page, with the way back to the reader's own classes. */
export default function ClassNotFound() {
  return <PageUnavailable action="classes" />;
}
