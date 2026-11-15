'use client';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
const MediaContext = createContext({ ready: true, report: (_id: string, _loaded: boolean) => {} });
export const useRequiredMedia = () => useContext(MediaContext);
export function RequiredMedia({ ids, children }: { ids: string[]; children: ReactNode }) {
  return <AnnouncementContent title="Content unavailable" message="This learning content is not available to you. Reload to check your session and class access."><Readiness key={ids.join(':')} ids={ids}>{children}</Readiness></AnnouncementContent>;
}
function Readiness({ ids, children }: { ids: string[]; children: ReactNode }) {
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const report = useCallback((id: string, success: boolean) => setLoaded(previous => {
    if (previous.has(id) === success) return previous;
    const next = new Set(previous); if (success) next.add(id); else next.delete(id); return next;
  }), []);
  const ready = ids.every(id => loaded.has(id));
  const value = useMemo(() => ({ ready, report }), [ready, report]);
  return <MediaContext value={value}>{children}</MediaContext>;
}
