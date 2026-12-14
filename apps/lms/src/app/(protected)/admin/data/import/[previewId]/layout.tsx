import type { ReactNode } from 'react';
import { previewDocumentGate } from '@/features/admin/imports/preview-page';
// Resolve uniform missing/foreign/expired admission outside this segment's loading boundary.
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ previewId: string }> }) {
  await previewDocumentGate((await params).previewId);
  return children;
}
