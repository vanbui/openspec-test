import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * TE-06 (18-PLAN-CHECK, the re-check's ruling 3; 17.2-REVIEW TE-06, fix (a)): performance.spec.ts's `/app as the
 * Requestor` measures Jane's Home with work in `Needs your action`. Its one other seeded item is the questionnaire
 * draft questionnaire-workflow.spec.ts submits, so the measurement depended on the order the specs ran in. The
 * navigation lifecycle seed (a csrm seed, not an lms fixed input) therefore holds one Jane draft request for the
 * performance check alone, and this guard keeps it that way: the seed must hold the row and its details, and no file
 * under e2e/ may name its request number or its title, so no spec ever submits, edits or counts it.
 */

const webRoot = process.cwd();
const seedPath = resolve(webRoot, '../backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts');
const detailsPath = resolve(webRoot, '../backend/src/bootstrap/seed-request-details.ts');
const e2eRoot = resolve(webRoot, 'e2e');

function fixtureValue(source: string, key: string): string | null {
  const match = new RegExp(`\\b${key}: "([^"]+)"`).exec(source);
  return match?.[1] ?? null;
}

function filesUnder(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

describe('the Requestor performance draft (TE-06)', () => {
  const seed = readFileSync(seedPath, 'utf8');
  const requestNumber = fixtureValue(seed, 'requestorWorkRequestNumber');
  const title = fixtureValue(seed, 'requestorWorkRequestTitle');

  it('is in ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE with a request number and a title naming its purpose', () => {
    expect(requestNumber, 'REQUESTOR_WORK_REQUEST_NUMBER_MISSING').toMatch(/^RAR-E2E-[A-Z0-9-]+$/);
    expect(title, 'REQUESTOR_WORK_TITLE_MISSING').toMatch(/performance/i);
  });

  it('is seeded as a draft owned by Jane, with its details as every seeded request has', () => {
    // The reconcile call's filter (`requestNumber: { $eq: … }`), then its data, up to the call's close.
    const block = /\$eq: ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE\.requestorWorkRequestNumber\s*\},\s*\},\s*\{([\s\S]*?)\}\);/.exec(seed)?.[1] ?? '';
    expect(block, 'REQUESTOR_WORK_NOT_RECONCILED').toContain('ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestTitle');
    expect(block, 'REQUESTOR_WORK_NOT_A_DRAFT').toContain('requestStatus: "draft"');
    expect(block, 'REQUESTOR_WORK_NOT_JANES').toContain('requestor: owner.documentId');
    expect(block, 'REQUESTOR_WORK_DETAILS_NOT_SEEDED').toContain('seedRequestDetails(ASSESSMENT_NAVIGATION_LIFECYCLE_FIXTURE.requestorWorkRequestNumber)');
    expect(readFileSync(detailsPath, 'utf8'), 'REQUESTOR_WORK_DETAILS_MISSING').toContain(`"${requestNumber}": {`);
  });

  it('is named by no file under e2e/, so no spec consumes it', () => {
    const naming = filesUnder(e2eRoot)
      .filter((path) => {
        const text = readFileSync(path, 'utf8');
        return (requestNumber !== null && text.includes(requestNumber)) || (title !== null && text.includes(title));
      })
      .map((path) => relative(webRoot, path));
    expect(naming, 'REQUESTOR_WORK_CONSUMED_BY_A_SPEC').toEqual([]);
  });
});
