'use client';
import { Button } from '@/components/ui/button';
import { FailureNotice } from '@/features/shell/states';
export default function PeopleError({ reset }: { reset: () => void }) { return <FailureNotice message="We couldn’t load this person."><Button variant="outline" onClick={reset}>Retry person</Button></FailureNotice>; }
