import { Field } from '@/components/form/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { TutorMarking } from './marking-schema';
import type { ReviewedDraft, rubricScore } from './marking-state';

export type MarkingRubricProps = {
  base: TutorMarking;
  draft: ReviewedDraft;
  editable: boolean;
  score: ReturnType<typeof rubricScore>;
  onTierChange: (
    criterionId: string | undefined,
    points: number | undefined,
  ) => () => void;
};

export function RubricSummary({ lines }: { lines: string[] }) {
  return lines.length ? (
    <ul className="list-disc pl-6">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  ) : (
    <p>No rubric tiers selected.</p>
  );
}

export function MarkingRubric({
  base,
  draft,
  editable,
  score,
  onTierChange,
}: MarkingRubricProps) {
  return (
    <section id="rubric" aria-label="Rubric" className="scroll-mt-24 space-y-4">
      <h3 className="lms-section-title">Rubric</h3>
      {!score.valid && (
        <p>
          Marking context incomplete. The rubric needed for publishing is
          unavailable.
        </p>
      )}
      {base.writingHomework.criteria?.map((criterion, index) => (
        <Field
          key={criterion.documentId || index}
          id={`criterion-${index}`}
          legend={criterion.name || `Criterion ${index + 1}`}
          hint={criterion.description}
        >
          {(control) => (
            <RadioGroup
              {...control}
              aria-label={criterion.name || `Criterion ${index + 1}`}
              disabled={!editable || !score.valid}
              value={
                draft.tutorRubric
                  .find((item) => item.criterionId === criterion.documentId)
                  ?.points?.toString() ?? ''
              }
              onValueChange={(value) =>
                onTierChange(criterion.documentId, Number(value))()
              }
            >
              {criterion.tiers?.map((tier, tierIndex) => {
                const checked = draft.tutorRubric.some(
                  (item) =>
                    item.criterionId === criterion.documentId &&
                    item.points === tier.points,
                );
                return (
                  <RadioGroupItem
                    key={tierIndex}
                    id={`criterion-${index}-tier-${tierIndex}`}
                    value={String(tier.points)}
                    disabled={tier.points === undefined}
                  >
                    {tier.description || 'Descriptor unavailable'} ·{' '}
                    {tier.points ?? 'Unavailable'} points
                    {checked && ' · Selected'}
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>
          )}
        </Field>
      ))}
      <output className="block tabular-nums">
        {!score.valid || score.maximum === undefined
          ? 'Rubric unavailable. Check the marking before publishing.'
          : score.complete
            ? `Score: ${score.total} out of ${score.maximum}`
            : `Subtotal: ${score.total} out of ${score.maximum} · ${(base.writingHomework.criteria?.length ?? 0) - draft.tutorRubric.length} ${(base.writingHomework.criteria?.length ?? 0) - draft.tutorRubric.length === 1 ? 'criterion' : 'criteria'} still to mark`}
      </output>
      {!score.complete && (
        <p>
          Choose one tier for each criterion before publishing. Incomplete
          marking can be saved.
        </p>
      )}
    </section>
  );
}
