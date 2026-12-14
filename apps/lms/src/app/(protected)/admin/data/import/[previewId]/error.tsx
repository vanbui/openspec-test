'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function PreviewError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load import preview. Please try again."><Button variant="outline" onClick={reset}>Retry import preview</Button></FailureNotice>; }
