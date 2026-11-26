import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import type { ChangeEventHandler, FormEventHandler, ReactNode } from 'react';
import { Field } from '@/components/form/field';
import { Button } from '@/components/ui/button';
import { MarkingPanel, useMarkingLayout } from './marking-workspace-layout';
import { Textarea } from '@/components/ui/textarea';
import { MarkingRubric, type MarkingRubricProps } from './marking-rubric';

type ReviewedMarkingFormProps = MarkingRubricProps & {
  suggestions: ReactNode;
  canSave: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onFieldChange: Record<
    'tutorFeedback' | 'tutorCorrection',
    ChangeEventHandler<HTMLTextAreaElement>
  >;
};

/** Grow with controlled edits/adoption and when revealed, without replacing the editor.
 * Never shrink a manually resized editor; preserve its selection and scroll position.
 */
function GrowingTextarea(props: ComponentProps<typeof Textarea>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { mobile, selected } = useMarkingLayout();
  useLayoutEffect(() => {
    const editor = ref.current;
    if (!editor || editor.closest('[hidden]')) return;
    const grow = () => {
      if (editor.scrollHeight > editor.clientHeight) {
        const scroll = editor.scrollTop;
        editor.style.height = `${editor.scrollHeight + editor.offsetHeight - editor.clientHeight}px`;
        editor.scrollTop = scroll;
      }
    };
    grow();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(grow);
    observer.observe(editor);
    return () => observer.disconnect();
  }, [props.value, mobile, selected]);
  return (
    <Textarea {...props} ref={ref} rows={3} className="lms-marking-editor" />
  );
}

export function ReviewedMarkingForm({
  base,
  draft,
  editable,
  score,
  onTierChange,
  suggestions,
  canSave,
  onSubmit,
  onFieldChange,
}: ReviewedMarkingFormProps) {
  const { mobile, select } = useMarkingLayout();
  return (
    <form
      id="reviewed-marking-form"
      aria-label="Reviewed marking"
      className="lms-reviewed-marking-form min-w-0 rounded-lg border border-border p-4 md:p-6"
      onSubmit={onSubmit}
    >
      <MarkingPanel value="marking" className="lms-marking-fields">
        <h2 className="lms-section-title">Reviewed marking</h2>
        <p>
          Reviewed feedback and correction become visible to the Student after
          publish.
        </p>
        {(['tutorFeedback', 'tutorCorrection'] as const).map((field, index) => {
          const id = index === 0 ? 'feedback' : 'correction';
          const label =
            index === 0
              ? 'Feedback for Student'
              : 'Corrected writing for Student';
          const invalid = draft[field].length > 100000;
          return (
            <Field
              key={field}
              id={id}
              className={`lms-marking-${id}`}
              label={label}
              hint={
                <>
                  <span id={`${id}-count`} className="tabular-nums">
                    {draft[field].length.toLocaleString('en-AU')} of 100,000
                    characters
                  </span>
                  <br />
                  {!base[field]
                    ? `No ${id} saved yet.`
                    : 'Plain text reviewed marking.'}
                </>
              }
              error={
                invalid ? (
                  <a
                    href={`#${id}`}
                    className="lms-inline-link"
                    onClick={(event) => {
                      event.preventDefault();
                      select('marking', `#${id}`);
                    }}
                  >
                    Keep {id} to 100,000 characters or fewer before saving.
                  </a>
                ) : undefined
              }
            >
              {(control) => (
                <>
                  {index === 0 && mobile && (
                    <Button
                      className="lms-marking-show-suggestions"
                      variant="outline"
                      onClick={() => select('ai', '#ai-suggestions-heading')}
                    >
                      Show AI suggestions
                    </Button>
                  )}
                  <GrowingTextarea
                    {...control}
                    value={draft[field]}
                    readOnly={!editable}
                    onChange={onFieldChange[field]}
                  />
                </>
              )}
            </Field>
          );
        })}
        <MarkingRubric
          base={base}
          draft={draft}
          editable={editable}
          score={score}
          onTierChange={onTierChange}
        />
        {!canSave && <p>You do not have permission to save marking.</p>}
      </MarkingPanel>
      <MarkingPanel value="ai" className="lms-marking-suggestions">
        {suggestions}
      </MarkingPanel>
    </form>
  );
}
