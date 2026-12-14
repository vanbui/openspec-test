import { PlacementForm } from './assignment-form';
import type { Assignment } from './schema';
export function CompletionForm({ assignment, enrolment, self, available = true }: { assignment: Assignment; enrolment: { documentId: string; updatedAt: string; displayName: string }; self: boolean; available?: boolean }) {
  return <PlacementForm kind="complete" available={available} assignment={assignment} enrolment={enrolment} self={self} />;
}
