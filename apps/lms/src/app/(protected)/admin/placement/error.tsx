'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function PlacementError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn't load placement assignments. Please try again."><Button variant="outline" onClick={reset}>Retry placement</Button></FailureNotice>; }
