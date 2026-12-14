import { PageHeader } from '@/components/page/page-header';
import { LoadingState } from '@/features/shell/states';
export default function Loading() { return <><PageHeader title="People" /><LoadingState label="people" /></>; }
