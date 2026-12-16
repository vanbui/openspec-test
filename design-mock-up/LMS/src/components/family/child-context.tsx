'use client';

import * as React from 'react';
import type { GuardianLink, Person } from '@/lib/types';

/*
  The child frame (children/[id]/layout.tsx) has already checked that the
  signed-in parent is linked to this child; pages inside it read the child
  from here instead of repeating the check.
*/
export type ChildEntry = { child: Person; link: GuardianLink };

export const ChildContext = React.createContext<ChildEntry | null>(null);

export function useChild(): ChildEntry {
  const v = React.useContext(ChildContext);
  if (!v) throw new Error('useChild outside the child frame');
  return v;
}

export const relationshipLabel: Record<GuardianLink['relationship'], string> = {
  PARENT: 'Parent',
  GUARDIAN: 'Guardian',
  CARER: 'Carer',
};
