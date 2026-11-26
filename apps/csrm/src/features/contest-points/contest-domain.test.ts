import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  answerAttribution,
  answeredOfYoursLabel,
  answerFormMode,
  answerLabel,
  assertContestCopy,
  CONTEST_COPY_FORBIDDEN_WORDS,
  contestDraftKey,
  contestEntryLine,
  contestMarkerAccessibleName,
  contestMarkerSearch,
  contestMarkerText,
  contestRollUpSearch,
  latestAnswerLine,
  openPointsLabel,
  panelFilterFromSearchParams,
  panelFilterHref,
  panelFilterToSearchParams,
  riskTargetChip,
  withPanelFilter,
  pointCountLine,
  pointHash,
  raisedByLine,
  replyAttribution,
  sendBackLine,
  undoAvailable,
  undoneKindOf,
} from './contest-domain';
import * as markerText from './contest-marker-text';
import type { ContestEntry } from './contest-schema';

/*
 * Phase 17.2 (17.2-10 Task 3; D-24, D-25; 17.2-UI-SPEC "Voice", §2, §4, §5.3 to §5.5, §6.1, §11; pilot amendments 2 and
 * 3): the zod-free wording every contest surface shows. Instants read in UTC here (no viewer zone), as the shell renders
 * them before the zone is known.
 */

const AT = '2026-11-16T01:30:00.000Z';
const INSTANT = '16 Nov 2026, 1:30 am UTC';
const zone = null;

const entry = (overrides: Record<string, unknown>) => ({
  sequence: 4,
  kind: 'resolved',
  authorName: 'Riley Chen',
  authorParts: ['risk-owner'],
  body: null,
  answerOutcome: null,
  viaUndo: false,
  postedAt: AT,
  replacedAt: null,
  ...overrides,
}) as ContestEntry;

const point = (overrides: Record<string, unknown> = {}) => ({
  status: 'open',
  raisedBy: { name: 'Riley Chen' },
  raiserParts: ['risk-owner'],
  roundNumber: 1,
  raisedAt: AT,
  latestAnswer: null,
  ...overrides,
}) as Parameters<typeof raisedByLine>[0];

describe('the marker text (§2), the one module the editor’s marker loads', () => {
  it('reads open and answered with zero parts omitted, or closed when every point is closed', () => {
    expect(contestMarkerText({ open: 1, answered: 2, closed: 0 })).toBe('1 open · 2 answered');
    expect(contestMarkerText({ open: 0, answered: 2, closed: 4 })).toBe('2 answered');
    expect(contestMarkerText({ open: 3, answered: 0, closed: 1 })).toBe('3 open');
    expect(contestMarkerText({ open: 0, answered: 0, closed: 3 })).toBe('3 closed');
    expect(contestMarkerText({ open: 1_200, answered: 0, closed: 0 })).toBe('1,200 open');
  });

  it('names the marker with every point on its target, in the singular and the plural', () => {
    expect(contestMarkerAccessibleName('R-002', { open: 1, answered: 2, closed: 0 })).toBe('3 contest points on R-002: 1 open, 2 answered');
    expect(contestMarkerAccessibleName('R-002 · Treatment plan', { open: 1, answered: 0, closed: 0 })).toBe('1 contest point on R-002 · Treatment plan: 1 open, 0 answered');
  });

  it('appends the closed count when any point is closed, so the name holds the marker’s visible words (pilot amendment 8, R8; WC-09)', () => {
    expect(contestMarkerAccessibleName('R-002', { open: 0, answered: 0, closed: 2 })).toBe('2 contest points on R-002: 0 open, 0 answered, 2 closed');
    expect(contestMarkerAccessibleName('R-002', { open: 1, answered: 2, closed: 3 })).toBe('6 contest points on R-002: 1 open, 2 answered, 3 closed');
    expect(contestMarkerAccessibleName('R-002', { open: 1, answered: 0, closed: 0 })).not.toContain('closed');
  });

  it('writes the target query the panel reads, before any fragment (pilot amendment 2)', () => {
    expect(contestMarkerSearch('risk:r-2:treatmentPlan')).toBe('?points=all&target=risk%3Ar-2%3AtreatmentPlan');
    /* WC-03: every status, so the analyst's Open default never hides an answered or closed point the marker counts. */
    expect(panelFilterFromSearchParams(new URLSearchParams(contestMarkerSearch('risk:r-2:treatmentPlan')), 'analyst').points).toBe('all');
    expect(panelFilterFromSearchParams(new URLSearchParams(contestMarkerSearch('risk:r-2:treatmentPlan')), 'participant').target).toBe('risk:r-2:treatmentPlan');
  });

  /* WC-04: every target key the page can show, named as the reader saw it, from the served labels. */
  it('names every target the page shows from the served vocabulary, risks and controls', () => {
    const labels = markerText.contestTargetLabels({
      assessmentFields: [{ key: 'summary', label: 'Summary' }],
      riskFields: [{ key: 'treatmentPlan', label: 'Treatment plan' }],
      risks: [{ documentId: 'r-2', riskNumber: 'R-002', controls: [{ documentId: 'ci-1', name: 'Payment file signing' }] }],
    });
    expect(labels).toEqual({
      'assessment:summary': 'Assessment details · Summary',
      'risk:r-2': 'R-002',
      'risk:r-2:treatmentPlan': 'R-002 · Treatment plan',
      'control:ci-1': 'R-002 · Payment file signing',
    });
    expect(panelFilterFromSearchParams(new URLSearchParams('target=risk:r-2:treatmentPlan'), 'analyst', [], Object.keys(labels)).target).toBe('risk:r-2:treatmentPlan');
    expect(panelFilterFromSearchParams(new URLSearchParams('target=risk:r-9:treatmentPlan'), 'analyst', [], Object.keys(labels)).target).toBeNull();
  });

  it('is re-exported by the domain module, and imports nothing but the shared English helpers', () => {
    expect(contestMarkerText).toBe(markerText.contestMarkerText);
    expect(contestMarkerAccessibleName).toBe(markerText.contestMarkerAccessibleName);
    expect(contestRollUpSearch).toBe(markerText.contestRollUpSearch);
    const source = readFileSync(resolve(process.cwd(), 'src/features/contest-points/contest-marker-text.ts'), 'utf8');
    expect(source.match(/^import .*$/gm)).toEqual(["import { formatCount } from '@/lib/copy/english';"]);
  });
});

describe('counts and their plurals (§4, §11; zero-one-many)', () => {
  it('reads the panel’s count line with every status', () => {
    expect(pointCountLine({ open: 1, answered: 0, closed: 2 })).toBe('1 open · 0 answered · 2 closed');
  });

  it('reads written-out singular and plural forms', () => {
    expect(openPointsLabel(1)).toBe('1 open contest point');
    expect(openPointsLabel(2)).toBe('2 open contest points');
    expect(openPointsLabel(0)).toBe('0 open contest points');
    expect(answeredOfYoursLabel(1)).toBe('1 of your points answered');
    expect(answeredOfYoursLabel(3)).toBe('3 of your points answered');
  });
});

describe('the thread’s lines (§5.3), with their nameless forms first (pilot amendment 3)', () => {
  it('reads the nameless form when the served name is empty after trimming, never an empty name or a doubled separator', () => {
    for (const authorName of [' ', '', null]) {
      expect(contestEntryLine(entry({ kind: 'resolved', authorName }), { zone })).toBe(`This point was resolved · ${INSTANT}`);
      expect(contestEntryLine(entry({ kind: 'withdrawn', authorName }), { zone })).toBe(`This point was withdrawn · ${INSTANT}`);
      expect(contestEntryLine(entry({ kind: 'undo', authorName }), { zone, undoneKind: 'resolved' })).toBe(`The resolution was undone · ${INSTANT}`);
      expect(contestEntryLine(entry({ kind: 'undo', authorName }), { zone, undoneKind: 'withdrawn' })).toBe(`The withdrawal was undone · ${INSTANT}`);
    }
    const nameless = point({ raisedBy: { name: ' ' }, latestAnswer: { outcome: 'kept', byName: '  ', at: AT } });
    expect(raisedByLine(nameless, { zone })).toBe(`Raised · Risk owner · Round 1 · ${INSTANT}`);
    expect(latestAnswerLine(nameless, { zone })).toBe(`Answered: Kept · ${INSTANT}`);
    expect(answerAttribution(entry({ kind: 'answer', authorName: '', answerOutcome: 'kept' }), { zone })).toBe(`Security Analyst · ${INSTANT}`);
    expect(replyAttribution(entry({ kind: 'reply', authorName: ' ' }), { zone })).toEqual({ name: null, caption: `Risk owner · ${INSTANT}` });
  });

  it('reads each line with the name it is served', () => {
    expect(contestEntryLine(entry({ kind: 'resolved' }), { zone })).toBe(`Riley Chen resolved this point · ${INSTANT}`);
    expect(contestEntryLine(entry({ kind: 'withdrawn' }), { zone })).toBe(`Riley Chen withdrew this point · ${INSTANT}`);
    expect(contestEntryLine(entry({ kind: 'withdrawn', viaUndo: true }), { zone })).toBe(`Withdrawn with Undo straight after it was raised · ${INSTANT}`);
    expect(contestEntryLine(entry({ kind: 'undo' }), { zone, undoneKind: 'resolved' })).toBe(`Riley Chen undid the resolution · ${INSTANT}`);
    expect(contestEntryLine(entry({ kind: 'undo' }), { zone, undoneKind: 'withdrawn' })).toBe(`Riley Chen undid the withdrawal · ${INSTANT}`);
    expect(raisedByLine(point(), { zone })).toBe(`Raised by Riley Chen · Risk owner · Round 1 · ${INSTANT}`);
    expect(raisedByLine(point({ raiserParts: ['requestor', 'risk-owner'] }), { zone })).toBe(`Raised by Riley Chen · Requestor · Risk owner · Round 1 · ${INSTANT}`);
    expect(latestAnswerLine(point({ status: 'answered', latestAnswer: { outcome: 'changed', byName: 'Sam Analyst', at: AT } }), { zone })).toBe(`Answered: Changed by Sam Analyst · ${INSTANT}`);
    expect(answerAttribution(entry({ kind: 'answer', authorName: 'Sam Analyst', answerOutcome: 'changed' }), { zone })).toBe(`Sam Analyst · Security Analyst · ${INSTANT}`);
    expect(replyAttribution(entry({ kind: 'reply' }), { zone })).toEqual({ name: 'Riley Chen', caption: `Risk owner · ${INSTANT}` });
  });

  it('waits on the Security Analyst while a point is open and unanswered, and reads nothing for a closed one', () => {
    expect(latestAnswerLine(point(), { zone })).toBe('Waiting for the Security Analyst’s answer');
    expect(latestAnswerLine(point({ status: 'withdrawn' }), { zone })).toBeNull();
  });

  it('reads no line for a reply or an answer, which render as entries of their own', () => {
    expect(contestEntryLine(entry({ kind: 'reply', body: 'x' }), { zone })).toBeNull();
    expect(contestEntryLine(entry({ kind: 'answer', body: 'x', answerOutcome: 'kept' }), { zone })).toBeNull();
  });

  it('finds what an undo undid in the entry right before it, and nothing when that entry is not loaded', () => {
    const entries = [entry({ sequence: 1, kind: 'answer', answerOutcome: 'kept' }), entry({ sequence: 2, kind: 'resolved' }), entry({ sequence: 3, kind: 'undo' })];
    expect(undoneKindOf(entries, entries[2]!)).toBe('resolved');
    expect(undoneKindOf([entries[2]!], entries[2]!)).toBeNull();
    expect(contestEntryLine(entries[2]!, { zone, undoneKind: null })).toBeNull();
  });

  it('labels an answer’s well by its outcome', () => {
    expect(answerLabel('changed')).toBe('Answer: Changed');
    expect(answerLabel('kept')).toBe('Answer: Kept');
  });

  it('reads the round as unknown by leaving it out, never as Round null', () => {
    expect(raisedByLine(point({ roundNumber: null }), { zone })).toBe(`Raised by Riley Chen · Risk owner · ${INSTANT}`);
  });
});

describe('the panel filter’s address (§4; pilot amendment 2)', () => {
  it('round-trips the panel filter through its address, with the actor’s default status', () => {
    const filter = panelFilterFromSearchParams(new URLSearchParams('points=open&round=2&mine=1'), 'participant');
    expect(filter).toEqual({ points: 'open', round: 2, mine: true, target: null, targetRisk: null });
    expect(panelFilterFromSearchParams(panelFilterToSearchParams(filter), 'participant')).toEqual(filter);
    expect(panelFilterFromSearchParams(new URLSearchParams(''), 'analyst')).toEqual({ points: 'open', round: null, mine: false, target: null, targetRisk: null });
    expect(panelFilterFromSearchParams(new URLSearchParams(''), 'participant')).toEqual({ points: 'all', round: null, mine: false, target: null, targetRisk: null });
  });

  it('reads a page’s searchParams record as well, and reads an unknown or repeated value as the default', () => {
    expect(panelFilterFromSearchParams({ points: 'closed', round: '3', mine: '1', target: 'assessment:summary' }, 'analyst')).toEqual({ points: 'closed', round: 3, mine: true, target: 'assessment:summary', targetRisk: null });
    expect(panelFilterFromSearchParams({ points: 'rejected', round: '0', mine: 'yes' }, 'analyst')).toEqual({ points: 'open', round: null, mine: false, target: null, targetRisk: null });
    expect(panelFilterFromSearchParams({ points: ['open', 'closed'], round: '2.5' }, 'participant')).toEqual({ points: 'all', round: null, mine: false, target: null, targetRisk: null });
  });

  /* WD-02: a blank `target` (`?target=%20`) is no filter, as every other malformed value is, and leaves `targetRisk` to stand. */
  it('reads a whitespace-only target as no filter, trimmed first', () => {
    expect(panelFilterFromSearchParams(new URLSearchParams('target=%20'), 'analyst')).toEqual({ points: 'open', round: null, mine: false, target: null, targetRisk: null });
    expect(panelFilterFromSearchParams({ target: ' \t ' }, 'participant').target).toBeNull();
    expect(panelFilterFromSearchParams(new URLSearchParams('target=%20&targetRisk=risk-2'), 'analyst', ['risk-2']).targetRisk).toBe('risk-2');
    expect(panelFilterFromSearchParams(new URLSearchParams('target=%20assessment%3Asummary%20'), 'analyst').target).toBe('assessment:summary');
  });

  /*
   * 17.2-13 (17.2-PLAN-CHECK ruling 32; 17.2-UI-SPEC pilot amendment 6): a risk's roll-up filters the panel to that risk,
   * its fields and its controls with `targetRisk`, the served riskId; `target` and `targetRisk` never both stand.
   */
  it('reads and writes targetRisk before the fragment, never beside target, and only for a risk the page shows', () => {
    expect(panelFilterFromSearchParams(new URLSearchParams('targetRisk=risk-2'), 'analyst').targetRisk).toBe('risk-2');
    expect(panelFilterFromSearchParams(new URLSearchParams('targetRisk=risk-2'), 'analyst', ['risk-1', 'risk-2']).targetRisk).toBe('risk-2');
    expect(panelFilterFromSearchParams(new URLSearchParams('targetRisk=risk-9'), 'analyst', ['risk-1', 'risk-2']).targetRisk).toBeNull();
    const both = panelFilterFromSearchParams(new URLSearchParams('target=risk%3Arisk-2%3AtreatmentPlan&targetRisk=risk-2'), 'participant');
    expect([both.target, both.targetRisk]).toEqual(['risk:risk-2:treatmentPlan', null]);
    expect(panelFilterHref('/app/assessments/a1', { points: 'open', targetRisk: 'risk-2' })).toBe('/app/assessments/a1?points=open&targetRisk=risk-2#contest-points');
    expect(panelFilterHref('/app/assessments/a1', { target: 'risk:risk-2', targetRisk: 'risk-2' })).toBe('/app/assessments/a1?target=risk%3Arisk-2#contest-points');
    expect(contestRollUpSearch('risk-2')).toBe('?points=all&targetRisk=risk-2');
    expect(panelFilterFromSearchParams(new URLSearchParams(contestRollUpSearch('risk-2')), 'analyst', ['risk-2'])).toMatchObject({ points: 'all', targetRisk: 'risk-2' });
    const onTarget = { points: 'open' as const, round: null, mine: false, target: 'risk:risk-2:treatmentPlan', targetRisk: null };
    expect(withPanelFilter(onTarget, { targetRisk: 'risk-2' })).toEqual({ ...onTarget, target: null, targetRisk: 'risk-2' });
    expect(withPanelFilter({ ...onTarget, target: null, targetRisk: 'risk-2' }, { target: 'risk:risk-2' })).toEqual({ ...onTarget, target: 'risk:risk-2', targetRisk: null });
    expect(withPanelFilter({ ...onTarget, target: null, targetRisk: 'risk-2' }, { points: 'all' })).toEqual({ ...onTarget, points: 'all', target: null, targetRisk: 'risk-2' });
    expect(riskTargetChip('R-002')).toBe('Target: R-002, its fields and controls');
  });

  it('writes the query before the fragment, never inside it', () => {
    expect(panelFilterHref('/app/assessments/A1', { mine: true, points: 'answered' })).toBe('/app/assessments/A1?mine=1&points=answered#contest-points');
    expect(panelFilterHref('/app/review/assessments/A1', { points: 'open' })).toBe('/app/review/assessments/A1?points=open#contest-points');
    expect(panelFilterHref('/app/assessments/A1', {})).toBe('/app/assessments/A1#contest-points');
    expect(panelFilterHref('/app/assessments/A1', { mine: true, points: 'answered' })).not.toMatch(/#[^?]*\?/);
  });

  it('addresses a point’s sheet by its fragment', () => {
    expect(pointHash(3)).toBe('#point-3');
  });
});

describe('the send-back control’s line (§6.1)', () => {
  it('offers the control, the raise-first line, the who-can line, or nothing', () => {
    expect(sendBackLine({ allowed: true, ownOpenPointCount: 1 })).toEqual({ kind: 'control' });
    expect(sendBackLine({ allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 })).toEqual({
      kind: 'raise-first',
      line: 'To send the assessment back, raise a contest point first. The Security Analyst answers it before resubmitting.',
    });
    expect(sendBackLine({ allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 })).toEqual({
      kind: 'who-can',
      line: 'Risk owners and executive approvers can send the assessment back. You can raise contest points, and the Security Analyst answers each one.',
    });
    expect(sendBackLine({ allowed: false, reason: 'NOT_A_PARTICIPANT', ownOpenPointCount: 0 })).toBeNull();
    expect(sendBackLine({ allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 })).toBeNull();
    expect(sendBackLine(null)).toBeNull();
  });
});

describe('the answer form’s mode (§5.4)', () => {
  it('offers both outcomes with no line, or Kept alone with the round-open line', () => {
    expect(answerFormMode({ allowed: true, outcomes: ['changed', 'kept'] }, 2)).toEqual({ mode: 'form', outcomes: ['changed', 'kept'], line: null });
    expect(answerFormMode({ allowed: true, outcomes: ['kept'] }, 2)).toEqual({
      mode: 'form',
      outcomes: ['kept'],
      line: 'Acceptance round 2 is open, so the assessment can’t change yet. You can answer Kept now, or answer once the round is returned or recalled.',
    });
  });

  it('reads the who-sees-no-form line by reason, and nothing for a participant', () => {
    expect(answerFormMode({ allowed: false, reason: 'OWN_REQUEST', outcomes: [] }, 2)).toEqual({ mode: 'line', line: 'You raised this request, so another Security Analyst answers its contest points.' });
    expect(answerFormMode({ allowed: false, reason: 'ACTOR_IS_RISK_OWNER', outcomes: [] }, 2)).toEqual({ mode: 'line', line: 'You’re a risk owner on this assessment, so another Security Analyst answers its contest points.' });
    expect(answerFormMode({ allowed: false, reason: 'ACTOR_IS_EXECUTIVE_APPROVER', outcomes: [] }, 2)).toEqual({ mode: 'line', line: 'You’re an executive approver on this assessment, so another Security Analyst answers its contest points.' });
    expect(answerFormMode({ allowed: false, reason: 'NOT_A_PARTICIPANT', outcomes: [] }, 2)).toEqual({ mode: 'none' });
    expect(answerFormMode({ allowed: false, reason: 'CONTEST_POINT_CLOSED', outcomes: [] }, null)).toEqual({ mode: 'none' });
  });
});

describe('Undo’s availability and the draft keys (D-24)', () => {
  it('offers Undo until the served instant and not one millisecond after it', () => {
    const until = '2026-11-16T01:32:00.000Z';
    expect(undoAvailable(until, new Date('2026-11-16T01:31:59.999Z'))).toBe(true);
    expect(undoAvailable(until, Date.parse(until))).toBe(true);
    expect(undoAvailable(until, Date.parse(until) + 1)).toBe(false);
    expect(undoAvailable(undefined, Date.parse(until))).toBe(false);
    expect(undoAvailable('not a date', Date.parse(until))).toBe(false);
  });

  it('keys each draft by the person, the assessment and its scope, under the session store’s prefix', () => {
    expect(contestDraftKey({ personId: 'owner-key', assessmentId: 'A1', scope: { kind: 'raise', targetKey: 'risk:r-2' } })).toBe('csrm-draft:contest-raise:owner-key:A1:risk:r-2');
    expect(contestDraftKey({ personId: 'owner-key', assessmentId: 'A1', scope: { kind: 'reply', pointNumber: 3 } })).toBe('csrm-draft:contest-reply:owner-key:A1:3');
    expect(contestDraftKey({ personId: 'owner-key', assessmentId: 'A1', scope: { kind: 'answer', pointNumber: 3 } })).toBe('csrm-draft:contest-answer:owner-key:A1:3');
    expect(contestDraftKey({ personId: 'owner-key', assessmentId: 'A1', scope: { kind: 'send-back', roundNumber: 2 } })).toBe('csrm-draft:contest-send-back:owner-key:A1:2');
    expect(contestDraftKey({ personId: 'another-key', assessmentId: 'A1', scope: { kind: 'reply', pointNumber: 3 } })).not.toBe(contestDraftKey({ personId: 'owner-key', assessmentId: 'A1', scope: { kind: 'reply', pointNumber: 3 } }));
  });
});

describe('the copy guard (D-25)', () => {
  it('refuses the words a point is never called', () => {
    expect(CONTEST_COPY_FORBIDDEN_WORDS).toEqual(['Comment', 'Dispute', 'Objection', 'Decline', 'Reject']);
    for (const text of ['Dispute this point', 'Add a comment', 'Objection raised', 'Decline it', 'Reject the point', 'Rejected']) expect(() => assertContestCopy(text), text).toThrow();
    expect(() => assertContestCopy('Raise a contest point')).not.toThrow();
  });

  it('passes every string the module produces', () => {
    const named = point({ status: 'answered', latestAnswer: { outcome: 'changed', byName: 'Sam Analyst', at: AT } });
    const strings = [
      contestMarkerText({ open: 1, answered: 2, closed: 3 }),
      contestMarkerAccessibleName('R-002', { open: 1, answered: 2, closed: 3 }),
      pointCountLine({ open: 1, answered: 2, closed: 3 }),
      openPointsLabel(2),
      answeredOfYoursLabel(2),
      ...(['resolved', 'withdrawn'] as const).map((kind) => contestEntryLine(entry({ kind }), { zone })),
      contestEntryLine(entry({ kind: 'withdrawn', viaUndo: true }), { zone }),
      contestEntryLine(entry({ kind: 'undo' }), { zone, undoneKind: 'resolved' }),
      raisedByLine(named, { zone }),
      latestAnswerLine(named, { zone }),
      latestAnswerLine(point(), { zone }),
      answerAttribution(entry({ kind: 'answer' }), { zone }),
      answerLabel('changed'),
      answerLabel('kept'),
      sendBackLine({ allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 }),
      sendBackLine({ allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 }),
      answerFormMode({ allowed: true, outcomes: ['kept'] }, 2),
      answerFormMode({ allowed: false, reason: 'OWN_REQUEST', outcomes: [] }, 2),
      answerFormMode({ allowed: false, reason: 'ACTOR_IS_RISK_OWNER', outcomes: [] }, 2),
      // 17.2-13 (ruling 32; pilot amendment 6): the roll-up's chip, the one new string.
      riskTargetChip('R-002'),
    ].map((value) => (typeof value === 'string' ? value : JSON.stringify(value)));
    for (const text of strings) expect(() => assertContestCopy(text), text).not.toThrow();
  });
});
