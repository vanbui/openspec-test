'use client';

import { Button } from '@/components/ui/button';
import { FallbackCard } from '@/components/shell/fallback-content';

/**
 * Rendered inside the exam layout's frame. Answers are saved as the taker works, so trying again is safe; the token
 * link stays the only way in (D-17), so there is no sign-in route here.
 */
export default function ExamError({ reset }: { reset: () => void }) {
  return <FallbackCard title="This test couldn't load" message="Something went wrong while loading your test. Answers you have saved are kept. Try again, or contact your learning centre if this keeps happening.">
    <Button variant="outline" onClick={() => reset()}>Try again</Button>
  </FallbackCard>;
}
