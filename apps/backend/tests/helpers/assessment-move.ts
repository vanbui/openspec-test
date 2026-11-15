import { assessmentReleasePopulate } from "../../src/api/csrm-assessment/services/assessment-workflow";
import type { AuthorizationHttpHarness } from "./strapi-http-harness";

/*
 * Phase 17.1 (17.1-PLAN-CHECK iteration 2, new decision 17; 17.1-07): a round path reads the assessment's request before
 * it takes the request lock, then reads the assessment again under the locks. To prove the refusal when the two reads
 * disagree, the mounted Strapi's Document Service is wrapped for one call, in the form of iam-scim-auth.unit.test.ts's
 * wrapped `strapi.documents`: the first locked read of the assessment (the one withAssessmentLock makes, with
 * assessmentReleasePopulate) first moves the assessment to `toRequestId`, inside the lock's transaction, so the refusal's
 * rollback undoes the move as well. `strapi.documents` is a getter, so the wrapper shadows it on the instance and is
 * removed afterwards.
 */

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const LOCKED_READ = JSON.stringify(assessmentReleasePopulate);

type Query = Record<string, unknown>;
type DocumentService = Record<string, unknown> & {
  findOne: (query: Query) => Promise<unknown>;
  update: (query: { documentId: string; data: Query }) => Promise<unknown>;
};
type DocumentsFn = ((uid: string) => DocumentService) & Record<string, unknown>;

/** Runs `action` while the next locked read of `assessmentId` first moves it to `toRequestId`; reports whether it did. */
export async function withAssessmentMovedUnderTheLock<T>(
  harness: AuthorizationHttpHarness,
  input: { assessmentId: string; toRequestId: string },
  action: () => Promise<T>,
): Promise<{ result: T; moved: boolean }> {
  return harness.withBackendFixture(async (backend) => {
    const instance = backend as unknown as { documents: DocumentsFn };
    const original = instance.documents;
    let moved = false;
    const wrapped = Object.assign((uid: string) => {
      const service = original(uid);
      if (uid !== ASSESSMENT_UID) return service;
      return new Proxy(service, {
        get(target, property) {
          if (property === "findOne") {
            return async (query: Query) => {
              if (!moved && query.documentId === input.assessmentId && JSON.stringify(query.populate) === LOCKED_READ) {
                moved = true;
                await target.update({ documentId: input.assessmentId, data: { assessmentRequest: input.toRequestId } });
              }
              return target.findOne(query);
            };
          }
          const value = Reflect.get(target, property) as unknown;
          return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        },
      });
    }, original) as DocumentsFn;
    Object.defineProperty(instance, "documents", { value: wrapped, configurable: true, writable: true });
    try {
      const result = await action();
      return { result, moved };
    } finally {
      delete (instance as { documents?: unknown }).documents;
    }
  });
}
