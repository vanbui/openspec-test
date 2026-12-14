'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function ExportError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load export options. Please try again."><Button variant="outline" onClick={reset}>Retry export options</Button></FailureNotice>; }
