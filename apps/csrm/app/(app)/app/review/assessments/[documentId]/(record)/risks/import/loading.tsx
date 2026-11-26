import { RiskTableSkeleton } from '@/features/risk-table/risk-table-skeleton';

/* 18-19 (F-B17): the import route's boundary renders 18-05's server skeleton, so it reaches no 'use client' module. */
export default function RiskImportLoading() {
  return <RiskTableSkeleton />;
}
