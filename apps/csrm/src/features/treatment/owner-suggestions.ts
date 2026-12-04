import type { SuggestedPerson } from '@/features/assessments/owner-combobox';

import { riskPartLabels } from './treatment-status-presentation';

/*
 * 20-review WT-11 (20-UI-SPEC §4.4; X-40; 20-17's recorded decision): the owner change's `New treatment owner` offers the
 * people on this request first, under `On this request`, each with the parts they hold, as 17's person picker does on
 * the assessment. The page offers the people it is served (the owner projection serves the risk owner and the executive
 * approver; the register detail adds the control owners), never the current treatment owner. Strapi still decides who
 * may hold the part (OWNER_NOT_ELIGIBLE).
 */
const ON_THIS_REQUEST = 'On this request';

type Person = Readonly<{ documentId: string; displayName: string | null }> | null | undefined;
type Part = keyof typeof riskPartLabels;

export function onThisRequestSuggestions(
  people: ReadonlyArray<readonly [person: Person, part: Part]>,
  currentOwnerId: string | null,
): { label: string; people: readonly SuggestedPerson[] } | undefined {
  const byId = new Map<string, { displayName: string; parts: string[] }>();
  for (const [person, part] of people) {
    const displayName = person?.displayName?.trim();
    if (!person || !displayName || person.documentId === currentOwnerId) continue;
    const entry = byId.get(person.documentId) ?? { displayName, parts: [] };
    if (!entry.parts.includes(riskPartLabels[part])) entry.parts.push(riskPartLabels[part]);
    byId.set(person.documentId, entry);
  }
  if (byId.size === 0) return undefined;
  return {
    label: ON_THIS_REQUEST,
    people: [...byId].map(([documentId, { displayName, parts }]) => ({ documentId, displayName, part: parts.join(' · ') })),
  };
}
