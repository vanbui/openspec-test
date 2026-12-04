import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (20-13; D-12, D-17, D-25): the two acts' notifications and their read-time readability. Release and close and
 * a treatment owner change tell the treatment owner `treatment-assigned`; a decision review not confirmed tells the
 * risk's analyst `decision-review-not-confirmed`. A treatment owner's notification is listed only while they still own
 * the released risk's treatment, so a hand-over takes the former owner's away.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
let counter = 0;
const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";

async function send(h: AuthorizationHttpHarness, identity: string, method: string, path: string, body?: unknown) {
  const response = await h.request({ path, identity, init: { method, headers: { "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) } });
  return { status: response.status, body: await response.json().catch(() => ({})) as Json };
}

async function notificationsOf(h: AuthorizationHttpHarness, identity: string): Promise<Json[]> {
  const reply = await send(h, identity, "GET", "/api/v1/notifications?view=all&page=1&pageSize=50");
  assert.equal(reply.status, 200, `NOTIFICATIONS_READ ${JSON.stringify(reply.body).slice(0, 300)}`);
  return reply.body.data as Json[];
}

function utcDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

test("a treatment owner change tells the new owner, whose notification leaves their list once they no longer own it (Phase 20 D-12, D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `notify owner ${counter}` });
  const assignedAtRelease = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    filters: { kind: { $eq: "treatment-assigned" }, risk: { documentId: { $eq: f.treatRiskId } } } as never,
    populate: { recipient: { fields: ["documentId"] } } as never,
  } as never) as unknown as Json[]);
  // BX-09 (D-25): the release names Jane, not the deciding risk owner, as the treatment owner, and tells her alone.
  assert.notEqual(f.treatmentOwner, f.riskOwner, "THE_FIXTURE_DECIDER_OWNS_THE_TREATMENT");
  assert.deepEqual(assignedAtRelease.map((row) => (row.recipient as Json).documentId), [f.treatmentOwner], "RELEASE_DID_NOT_TELL_THE_DECIDED_TREATMENT_OWNER");
  const released = await h.withBackendFixture(async (backend: Core.Strapi) => backend.documents("api::csrm-risk.csrm-risk" as never).findOne({
    documentId: f.treatRiskId, populate: { treatmentOwner: { fields: ["documentId"] } },
  } as never) as unknown as Json);
  assert.equal((released.treatmentOwner as Json | null)?.documentId, f.treatmentOwner, "RELEASE_DID_NOT_PERSIST_THE_DECIDED_TREATMENT_OWNER");

  const owner = f.treatmentOwner;
  const handed = await send(h, h.identities.riskOwner, "PATCH", `/api/v1/risks/${f.treatRiskId}/treatment`, {
    field: "treatmentOwner", value: h.users.otherRequestor, reason: "Hand over to the platform team.", base: { value: owner },
  });
  assert.equal(handed.status, 200, `HAND_OVER ${JSON.stringify(handed.body).slice(0, 300)}`);
  const mine = (await notificationsOf(h, h.identities.otherRequestor)).filter((item) => item.kind === "treatment-assigned" && String(item.destination).includes(f.treatRiskId));
  assert.equal(mine.length, 1, "NEW_OWNER_NOT_TOLD");
  assert.match(String(mine[0].sentence), /^You’re now the treatment owner for a risk: RSK-/, "TREATMENT_ASSIGNED_SENTENCE");
  assert.equal(mine[0].destination, `/app/my-risks/${encodeURIComponent(f.treatRiskId)}#treatment`, "TREATMENT_ASSIGNED_DESTINATION");

  const back = await send(h, h.identities.riskOwner, "PATCH", `/api/v1/risks/${f.treatRiskId}/treatment`, {
    field: "treatmentOwner", value: owner, reason: "Back to the original owner.", base: { value: h.users.otherRequestor },
  });
  assert.equal(back.status, 200, `HAND_BACK ${JSON.stringify(back.body).slice(0, 300)}`);
  const after = (await notificationsOf(h, h.identities.otherRequestor)).filter((item) => item.kind === "treatment-assigned" && String(item.destination).includes(f.treatRiskId));
  assert.equal(after.length, 0, "FORMER_OWNER_STILL_READS_IT");
});

test("a decision review not confirmed tells the risk's analyst, linked to the register's risk detail (Phase 20 D-17, D-25)", async () => {
  const h = await harnessPromise;
  counter += 1;
  const f = await seedReleasedTrackedAssessment(h, { label: `notify review ${counter}` });
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    await (backend.documents("api::csrm-risk.csrm-risk" as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: f.acceptRiskId, data: { decisionReviewDate: utcDate(0) } });
  });
  const reviewed = await send(h, h.identities.riskOwner, "POST", `/api/v1/risks/${f.acceptRiskId}/decision_reviews`, {
    outcome: "not-confirmed", rationale: "The shared account is still in use.", base: { reviewDate: utcDate(0) },
  });
  assert.equal(reviewed.status, 200, `NOT_CONFIRMED ${JSON.stringify(reviewed.body).slice(0, 300)}`);
  const told = (await notificationsOf(h, h.identities.analyst)).filter((item) => item.kind === "decision-review-not-confirmed" && String(item.destination).includes(f.acceptRiskId));
  assert.equal(told.length, 1, "ANALYST_NOT_TOLD");
  assert.match(String(told[0].sentence), /didn’t confirm the acceptance of a risk: RSK-/, "NOT_CONFIRMED_SENTENCE");
  assert.equal(told[0].destination, `/app/risks/${encodeURIComponent(f.acceptRiskId)}#decision-review`, "NOT_CONFIRMED_DESTINATION");
  const ownerList = (await notificationsOf(h, h.identities.riskOwner)).filter((item) => item.kind === "decision-review-not-confirmed");
  assert.equal(ownerList.length, 0, "THE_REVIEWER_WAS_TOLD");
});
