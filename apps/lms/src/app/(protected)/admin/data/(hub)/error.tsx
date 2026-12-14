'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function DataError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load data options. Please try again."><Button variant="outline" onClick={reset}>Retry data options</Button></FailureNotice>; }
