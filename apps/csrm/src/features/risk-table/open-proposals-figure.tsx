import Link from 'next/link';

import { openProposalsLine } from '@/features/ai-assistance/ai-provenance-domain';

/*
 * The Risks toolbar's open AI proposals figure (18-17; 18-UI-SPEC §1.2, UI-D15): while any are open, `{n} open AI
 * {proposal|proposals}` links to the Overview's AI proposals section, where they are decided (16 §2). The Risks page renders
 * it on the server and passes it to the table's toolbar, so the grid's first load carries none of it (E-1). A read that
 * served no count (a failed read, or OWN_REQUEST for the analyst who raised the request, G-1) shows nothing.
 */
export function OpenProposalsFigure({ assessmentId, proposals }: { assessmentId: string; proposals: { openCount: number } | null }) {
  if (!proposals || proposals.openCount <= 0) return null;
  return (
    <Link className="record-link text-sm tabular-nums" href={`/app/review/assessments/${encodeURIComponent(assessmentId)}#ai-proposals`}>
      {openProposalsLine(proposals.openCount)}
    </Link>
  );
}
