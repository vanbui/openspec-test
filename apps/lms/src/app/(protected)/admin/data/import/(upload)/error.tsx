'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function ImportError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load import options. Please try again."><Button variant="outline" onClick={reset}>Retry import options</Button></FailureNotice>; }
