'use client';

import { useParams } from 'next/navigation';
import { Redirect } from '@/components/work/redirect';

/* An old link: the result page holds everything the analysis had */
export default function TestAnalysisPage() {
  const { id } = useParams<{ id: string }>();
  return <Redirect to={`/tests/${id}/result`} />;
}
