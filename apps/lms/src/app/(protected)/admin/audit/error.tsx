'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function AuditError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load audit events. Please try again."><Button variant="outline" onClick={reset}>Retry audit events</Button></FailureNotice>; }
