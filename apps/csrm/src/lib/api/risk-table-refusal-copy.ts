import type { ConflictReason } from './conflict-reasons';

/*
 * 18-UI-SPEC §12, family X (F-B20; pilot amendment 10): what a refused save (X1, with the cell reasons), a paste or copy
 * (X2), an import (X3) and a view (X4) tell the Security Analyst, with §3.4's and §3.5's alert and cell-line sentences.
 * Every sentence is the contract's own. Family X lives here, not in refusal-copy.ts, because refusal-copy.ts loads in
 * client modules on routes with fixed byte budgets (the Requestor's request page among them), so a family added there
 * would ship on each of them. Plain and zod-free, with no directive, so the Server Action and the grid's client modules
 * share it; it imports no value from refusal-copy.ts, and where an earlier approved sentence applies (U1's and V2's field
 * reasons, the exemption line, the permission sentence) it is repeated here word for word. Every refusal keeps the change
 * set, the paste and the typed reasons: nothing here clears anything.
 */

/** 10 §10.2's kinds, with §3.5's conflict: a field is fixed in its cell, a blocked refusal by a change elsewhere. */
export type RiskTableRefusalKind = 'conflict' | 'field' | 'row' | 'blocked' | 'retryable';
export type RiskTableRefusalAction = 'Refresh page' | 'Try again' | 'Preview again';
export type RiskTableRefusal = {
  readonly kind: RiskTableRefusalKind;
  readonly title?: string;
  readonly body: string;
  readonly action?: RiskTableRefusalAction;
};

const countFormat = new Intl.NumberFormat('en-AU');
const count = (value: number): string => countFormat.format(value);

/** Phase 16 R1's and Phase 10's fallback, for a refusal X1 has no row for: it never asks for a reload or a retry. */
const NOT_IN_CURRENT_STATE = 'This change can’t be made in the assessment’s current state.';
/** X1's first sentence for ASSESSMENT_RISK_LIMIT, which the single create reads alone (18-REVIEW TS-01, R4). */
export const ASSESSMENT_RISK_LIMIT_SENTENCE = 'An assessment holds at most 1,000 risks.';

/* ---- X1. Saving changes ---- */

export type SaveRefusalFailure = { readonly status?: number; readonly reason?: ConflictReason };

export type SaveRefusalContext = {
  /** The assessment's number; without it, a sentence that names the assessment reads the current-state fallback. */
  readonly assessmentNumber?: string | null;
  /** The withdrawn risk, when the save names exactly one risk (the refusal does not say which). */
  readonly riskNumber?: string | null;
  /** How many changes conflict (RISK_CHANGES_CONFLICT) or cells need attention (RISK_CHANGES_INVALID). */
  readonly cells?: number;
  /** How many new rows to remove for ASSESSMENT_RISK_LIMIT, when the table can count them. */
  readonly excessRows?: number | null;
  /** What the refusal stopped: `saved` (X1) or, for X3's round and release rows, `imported`. */
  readonly verb?: 'saved' | 'imported';
};

/** §3.5's alert while conflicts remain. */
export function conflictsAlert(conflicts: number): RiskTableRefusal {
  return {
    kind: 'conflict',
    title: conflicts === 1 ? '1 change conflicts with newer saves' : `${count(conflicts)} changes conflict with newer saves`,
    body: 'Someone saved these cells after you started editing, so nothing was saved. For each one, keep yours or take theirs.',
  };
}

/** §3.5: once every conflict is kept or taken, the alert stays until the next save. */
export const ALL_CONFLICTS_RESOLVED = 'All conflicts resolved. Save changes when ready.';

/** §3.4's danger alert over invalid cells. */
export function invalidCellsAlert(cells: number): RiskTableRefusal {
  return {
    kind: 'field',
    title: cells === 1 ? '1 cell needs attention, so nothing was saved' : `${count(cells)} cells need attention, so nothing was saved`,
    body: 'Fix the marked cells, then save again.',
  };
}

/** §3.4: the save's Undo found newer saves, so it returns their conflicts rather than overwrite them. */
export const UNDO_CONFLICT = 'Some changes were saved by someone else since. Choose what to keep.';

/** X1: the refusal of a whole save, from its status and served reason; the change set is always kept. */
export function riskTableSaveRefusal(failure: SaveRefusalFailure, context: SaveRefusalContext): RiskTableRefusal {
  const { status, reason } = failure;
  const number = context.assessmentNumber ?? null;
  const verb = context.verb ?? 'saved';
  const named = (body: (assessment: string) => string, action?: RiskTableRefusalAction): RiskTableRefusal => (number === null
    ? { kind: 'blocked', body: NOT_IN_CURRENT_STATE }
    : { kind: 'blocked', body: body(number), ...(action ? { action } : {}) });
  switch (reason) {
    case 'RISK_CHANGES_CONFLICT': return conflictsAlert(context.cells ?? 1);
    case 'RISK_CHANGES_INVALID': return invalidCellsAlert(context.cells ?? 1);
    case 'RISK_WITHDRAWN':
      return context.riskNumber
        ? { kind: 'blocked', body: `${context.riskNumber} was withdrawn, so its changes can’t be saved. Discard them, or reinstate it first.` }
        : { kind: 'blocked', body: NOT_IN_CURRENT_STATE };
    case 'ASSESSMENT_NOT_MUTABLE':
      return named((assessment) => `${assessment} was released, so nothing was ${verb}. Your changes are kept in this tab until you discard them.`, 'Refresh page');
    case 'RESPONSE_ROUND_OPEN':
    case 'ACCEPTANCE_ROUND_OPEN':
      return named((assessment) => `A round opened for ${assessment}, so nothing was ${verb}. Your changes are kept; save them once the round is closed or recalled.`);
    case 'ACTOR_IS_RISK_OWNER':
    case 'ACTOR_IS_EXECUTIVE_APPROVER':
      return { kind: 'blocked', body: 'You’re named on a risk in this assessment, so you can’t edit it. Another Security Analyst can.' };
    case 'ASSESSMENT_RISK_LIMIT': {
      const rows = Math.max(1, context.excessRows ?? 1);
      return { kind: 'blocked', body: `${ASSESSMENT_RISK_LIMIT_SENTENCE} Remove ${count(rows)} new ${rows === 1 ? 'row' : 'rows'} to save.` };
    }
    default: break;
  }
  if (status === 404) return named((assessment) => `${assessment} is no longer available to you.`, 'Refresh page');
  if (status === 403) return { kind: 'blocked', body: 'You do not have permission to change this assessment.' };
  if (status === undefined || status >= 500) return { kind: 'retryable', body: 'We couldn’t save your changes. They’re kept. Try again.', action: 'Try again' };
  return { kind: 'blocked', body: NOT_IN_CURRENT_STATE };
}

/* ---- X1's cell reasons (RiskCellReason) ---- */

export type RiskCellReasonCode =
  | 'SCALE_VALUE_INVALID' | 'RATING_SCALE_VALUES_REQUIRED' | 'RATING_OVERRIDE_REASON_REQUIRED' | 'DATE_INVALID' | 'VALUE_REQUIRED'
  | 'VALUE_TOO_LONG' | 'VALUE_NOT_ALLOWED' | 'RECORD_NOT_FOUND' | 'OWNER_NOT_ELIGIBLE' | 'OWNER_IS_ASSIGNED_ANALYST'
  | 'EXECUTIVE_APPROVER_NOT_ELIGIBLE' | 'EXECUTIVE_APPROVER_NOT_NEEDED' | 'DECISION_FIELD_NOT_WRITABLE' | 'CONTROL_ALREADY_ON_RISK';

export type CellReasonContext = {
  /** The cell's field, which names its limit and its noun. */
  readonly field: string;
  /** The column's header, in the Risk form's words. */
  readonly label: string;
  /** The person the cell names, by display name, when it names one. */
  readonly personName?: string | null;
  /** The rating the matrix derives for the cell's stage, when it can be derived. */
  readonly derived?: string | null;
  readonly riskNumber?: string | null;
};

const OVERRIDE_REASON_FIELDS: ReadonlySet<string> = new Set(['inherentRatingOverrideReason', 'residualRatingOverrideReason']);
/* 18-REVIEW BB-02 (R2): the two category fields are stored at 255 characters, and the bulk save bounds them there. */
const CATEGORY_FIELDS: ReadonlySet<string> = new Set(['riskCategory', 'riskSubCategory']);

const withArticle = (noun: string): string => `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`;

/** X1: the cell line's reason for one invalid cell (§2.4's error state). Every reason is a field reason. */
export function riskCellReasonCopy(reason: RiskCellReasonCode, context: CellReasonContext): RiskTableRefusal {
  const noun = context.label.toLocaleLowerCase('en-AU');
  const field = (body: string): RiskTableRefusal => ({ kind: 'field', body });
  switch (reason) {
    case 'SCALE_VALUE_INVALID': return field('Choose a level from the scale.');
    case 'RATING_SCALE_VALUES_REQUIRED': return field('Set likelihood and consequence first.');
    case 'RATING_OVERRIDE_REASON_REQUIRED':
      return context.derived
        ? field(`Give a reason for overriding the derived rating (${context.derived}).`)
        : field('Set likelihood and consequence first.');
    case 'DATE_INVALID': return field('Enter a date as dd/mm/yyyy, for example 30/11/2026.');
    case 'VALUE_REQUIRED': return field(context.field === 'riskStatement' ? 'Enter the risk statement.' : `Enter ${withArticle(noun)}.`);
    case 'VALUE_TOO_LONG': return field(`Use ${count(OVERRIDE_REASON_FIELDS.has(context.field) ? 500 : CATEGORY_FIELDS.has(context.field) ? 255 : 65_535)} characters or fewer.`);
    case 'VALUE_NOT_ALLOWED':
    case 'RECORD_NOT_FOUND':
      return field(`Choose ${withArticle(noun)}.`);
    case 'OWNER_NOT_ELIGIBLE':
    case 'EXECUTIVE_APPROVER_NOT_ELIGIBLE':
      return field(`${context.personName ?? 'That person'} can’t be named here. Choose someone else.`);
    case 'OWNER_IS_ASSIGNED_ANALYST':
      return field(`${context.personName ?? 'That person'} is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.`);
    case 'EXECUTIVE_APPROVER_NOT_NEEDED':
      return field(context.riskNumber
        ? `${context.riskNumber} is no longer High or Critical, so it doesn’t need an executive approver. Refresh the page.`
        : NOT_IN_CURRENT_STATE);
    case 'DECISION_FIELD_NOT_WRITABLE': return field('The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.');
    case 'CONTROL_ALREADY_ON_RISK': return field(NOT_IN_CURRENT_STATE);
  }
}

/** §3.5: the rating's cell line before a save that changes its stage's inputs clears its override (D-22). */
export function overrideClearedLine(reason: string): string {
  return `Changing likelihood or consequence clears the override “${reason}”.`;
}

/** §3.5's cell line of a conflicting cell; with no recorded author the line names no one. */
export function conflictCellLine({ yours, theirs, changedBy, at }: { yours: string; theirs: string; changedBy: string | null; at: string | null }): string {
  const versus = `Yours: ${yours} · Theirs: ${theirs}`;
  if (!changedBy) return versus;
  return at ? `${versus}, saved by ${changedBy} ${at}` : `${versus}, saved by ${changedBy}`;
}

/* ---- X2. Paste and copy ---- */

export type PasteCase =
  | { readonly case: 'nothing-to-paste' }
  | { readonly case: 'too-many-risks'; readonly total: number }
  | { readonly case: 'unknown-risk'; readonly value: string }
  | { readonly case: 'no-person'; readonly value: string }
  | { readonly case: 'several-people'; readonly value: string }
  | { readonly case: 'unknown-control'; readonly value: string }
  | { readonly case: 'no-record'; readonly kind: string; readonly value: string }
  | { readonly case: 'several-records'; readonly kind: string; readonly value: string }
  | { readonly case: 'clipboard-blocked' };

/** X2, with pilot amendment 16's linked-record lines: a paste's refusal or a cell's reason in the paste preview. */
export function riskTablePasteCopy(paste: PasteCase): RiskTableRefusal {
  switch (paste.case) {
    case 'nothing-to-paste': return { kind: 'blocked', body: 'The clipboard holds no cells to paste.' };
    case 'too-many-risks': return { kind: 'blocked', body: `This paste would make ${count(paste.total)} risks, more than the 1,000 an assessment holds.` };
    case 'unknown-risk': return { kind: 'field', body: `${paste.value} isn’t a risk in this assessment.` };
    case 'no-person': return { kind: 'field', body: `No one eligible is called “${paste.value}”.` };
    case 'several-people': return { kind: 'field', body: `More than one person is called “${paste.value}”. Choose in the cell after pasting.` };
    case 'unknown-control': return { kind: 'field', body: `${paste.value} isn’t a control in the library.` };
    case 'no-record': return { kind: 'field', body: `No ${paste.kind} is called “${paste.value}”.` };
    case 'several-records': return { kind: 'field', body: `More than one ${paste.kind} is called “${paste.value}”. Choose in the cell after pasting.` };
    case 'clipboard-blocked': return { kind: 'blocked', body: 'Your browser blocked the clipboard. Use Ctrl+C or Ctrl+V.' };
  }
}

/* ---- X3. Import (additions to family S) ---- */

export type ImportCase =
  | { readonly case: 'not-an-active-risk'; readonly value: string; readonly assessmentNumber: string }
  | { readonly case: 'drifted'; readonly risks: number }
  | { readonly case: 'paused-or-released'; readonly reason: 'ASSESSMENT_NOT_MUTABLE' | 'RESPONSE_ROUND_OPEN' | 'ACCEPTANCE_ROUND_OPEN'; readonly assessmentNumber: string }
  | { readonly case: 'several-records'; readonly kind: string; readonly value: string };

/** X3: the import's additions to family S, X1's round and release rows with `imported` for `saved`. */
export function riskImportRefusal(entry: ImportCase): RiskTableRefusal {
  switch (entry.case) {
    case 'not-an-active-risk': return { kind: 'row', body: `${entry.value} isn’t an active risk in ${entry.assessmentNumber}.` };
    case 'drifted':
      return {
        kind: 'blocked',
        title: 'Risks changed since your preview',
        body: `${count(entry.risks)} ${entry.risks === 1 ? 'risk was' : 'risks were'} saved by someone else after you previewed. Nothing was imported.`,
        action: 'Preview again',
      };
    case 'paused-or-released': {
      const refusal = riskTableSaveRefusal({ status: 409, reason: entry.reason }, { assessmentNumber: entry.assessmentNumber, verb: 'imported' });
      return { kind: 'blocked', body: refusal.body, ...(refusal.action ? { action: refusal.action } : {}) };
    }
    case 'several-records':
      return { kind: 'field', body: `More than one ${entry.kind} is called “${entry.value}”. Choose in the risk table after the import.` };
  }
}

/* ---- X4. Views ---- */

export type SavedViewCase =
  | { readonly case: 'name-taken'; readonly name: string }
  | { readonly case: 'not-view-owner'; readonly owner: string }
  | { readonly case: 'not-found' }
  | { readonly case: 'network' };

/** X4: a view's refusal. */
export function savedViewRefusal(entry: SavedViewCase): RiskTableRefusal {
  switch (entry.case) {
    case 'name-taken': return { kind: 'field', body: `You already have a view called “${entry.name}”.` };
    case 'not-view-owner': return { kind: 'blocked', body: `Only ${entry.owner} can change this view. Save it as your own view instead.` };
    case 'not-found': return { kind: 'blocked', body: 'That view is no longer available. Showing Standard.' };
    case 'network': return { kind: 'retryable', body: 'We couldn’t save the view. Try again.', action: 'Try again' };
  }
}
