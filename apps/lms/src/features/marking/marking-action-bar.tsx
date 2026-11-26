import { Button } from '@/components/ui/button';
import type { MarkingTransition } from './marking-state';

type MarkingActionBarProps = {
  formId: string;
  dirty: boolean;
  /** Access lost: Save cannot run, so the warning points at Copy unsaved marking instead. */
  masked?: boolean;
  saving: boolean;
  operation?: MarkingTransition;
  saveDisabled: boolean;
  publishReason?: string;
  resetDisabled: boolean;
  onPublish: () => void;
  onReset: () => void;
};

export function MarkingActionBar(props: MarkingActionBarProps) {
  return (
    <section
      aria-label="Marking actions"
      tabIndex={0}
      className="lms-marking-action-bar"
    >
      <div className="lms-marking-actions">
        <Button
          type="submit"
          form={props.formId}
          variant="outline"
          aria-label={props.saving ? 'Saving marking…' : 'Save marking'}
          disabled={props.saveDisabled}
        >
          {props.saving ? 'Saving…' : 'Save'}
        </Button>
        <Button
          aria-label={
            props.operation === 'publish'
              ? 'Publishing marking…'
              : 'Review and publish'
          }
          aria-disabled={!!props.publishReason}
          // Blocked stays focusable and legible but must not look like an available primary action.
          className="aria-disabled:border aria-disabled:border-border aria-disabled:shadow-none aria-disabled:bg-surface-muted aria-disabled:text-foreground aria-disabled:hover:bg-surface-muted"
          aria-describedby={
            props.publishReason ? 'marking-publish-reason' : undefined
          }
          onClick={() => {
            if (props.publishReason) return;
            props.onPublish();
          }}
        >
          {props.operation === 'publish' ? 'Publishing…' : 'Review and publish'}
        </Button>
        <Button
          variant="ghost"
          className="lms-marking-reset"
          aria-label={
            props.operation === 'reset' ? 'Resetting marking…' : 'Reset marking'
          }
          disabled={props.resetDisabled}
          onClick={props.onReset}
        >
          {props.operation === 'reset' ? 'Resetting…' : 'Reset'}
        </Button>
      </div>
      {props.publishReason && (
        <p id="marking-publish-reason" className="lms-metadata">{props.publishReason}</p>
      )}
      {props.dirty && (
        <p className="lms-marking-dirty-warning">
          {props.masked
            ? 'Unsaved changes. Copy them before closing or reloading.'
            : 'Unsaved changes. Save before closing or reloading.'}
        </p>
      )}
    </section>
  );
}
