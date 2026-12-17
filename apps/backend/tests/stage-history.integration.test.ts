import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, stageRows } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (D-01, D-05, D-07, D-08; docs/contract-gaps/phase-21-stage-history.md, "Approved Compatibility Extension",
 * "The Recorder, the Acts and the Lock Order" and "Migration"): the stage history, mounted. A fresh boot creates
 * csrm_stage_transitions and its three link tables, no route serves it, and the request acts record the stages they
 * move a request into, inside their own transactions, at their own instants.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const STAGE_UID = "api::csrm-stage-transition.csrm-stage-transition";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

type Json = Record<string, unknown>;
type JoinTable = { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } };
type Metadata = { get: (uid: string) => { tableName: string; attributes: Record<string, { joinTable?: JoinTable }> } };

let sequence = 0;

/** A draft of Jane's, never submitted, numbered for this file alone. */
async function janeDraft(label: string): Promise<string> {
  const harness = await harnessPromise;
  sequence += 1;
  return harness.createAssessmentRequestFixture({
    requestNumber: `STAGE-HISTORY-${String(sequence).padStart(3, "0")}`,
    title: `Stage history ${label}`,
    requestStatus: "draft",
    requestor: "owner",
  });
}

function jsonRequest(method: "PUT" | "POST", data: Json): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ data }) };
}

async function put(documentId: string, identity: string, data: Json): Promise<Response> {
  const harness = await harnessPromise;
  return harness.request({ path: `/api/csrm-assessment-requests/${documentId}`, identity, init: jsonRequest("PUT", data) });
}

async function submitAsJane(documentId: string): Promise<Response> {
  const harness = await harnessPromise;
  return put(documentId, harness.identities.owner, { requestStatus: "submitted" });
}

test("a fresh boot creates csrm_stage_transitions and its three link tables, and no route serves a stage row (D-01; F-W4)", async () => {
  const harness = await harnessPromise;
  const columns = await harness.listTableColumns("csrm_stage_transitions");
  for (const column of ["id", "document_id", "stage", "entered_at", "cause", "sequence"]) {
    assert.ok(columns.includes(column), `STAGE_COLUMN_MISSING_${column}`);
  }
  const links = await harness.withBackendFixture(async (backend) => {
    const metadata = (backend.db as unknown as { metadata: Metadata }).metadata;
    const model = metadata.get(STAGE_UID);
    assert.equal(model.tableName, "csrm_stage_transitions", "STAGE_TABLE_NAME");
    return Object.fromEntries((["request", "enteredBy", "round"] as const).map((attribute) => {
      const joinTable = model.attributes[attribute]?.joinTable;
      assert.ok(joinTable, `STAGE_LINK_MISSING_${attribute}`);
      return [attribute, { name: joinTable.name, owner: joinTable.joinColumn.name, target: joinTable.inverseJoinColumn.name }];
    }));
  });
  // The record's expected names, confirmed on a fresh boot (the summary records them).
  assert.deepEqual(links, {
    request: { name: "csrm_stage_transitions_request_lnk", owner: "csrm_stage_transition_id", target: "csrm_assessment_request_id" },
    enteredBy: { name: "csrm_stage_transitions_entered_by_lnk", owner: "csrm_stage_transition_id", target: "idambox_user_id" },
    round: { name: "csrm_stage_transitions_round_lnk", owner: "csrm_stage_transition_id", target: "csrm_assessment_round_id" },
  });
  for (const link of Object.values(links)) {
    const linkColumns = await harness.listTableColumns(link.name);
    assert.ok(linkColumns.includes(link.owner), `LINK_OWNER_COLUMN_MISSING_${link.name}`);
    assert.ok(linkColumns.includes(link.target), `LINK_TARGET_COLUMN_MISSING_${link.name}`);
  }
  // Unidirectional (D-01): the request, the user and the round gain no column for a stage row.
  for (const table of ["csrm_assessment_requests", "idambox_users", "csrm_assessment_rounds"]) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    assert.deepEqual(other.filter((column) => /stage_transition/.test(column)), [], `UNEXPECTED_STAGE_COLUMN_ON_${table}`);
  }
  for (const [method, probePath] of [
    ["GET", "/api/csrm-stage-transitions"],
    ["POST", "/api/csrm-stage-transitions"],
    ["GET", "/api/csrm-stage-transitions/any-document-id"],
    ["PUT", "/api/csrm-stage-transitions/any-document-id"],
    ["DELETE", "/api/csrm-stage-transitions/any-document-id"],
  ] as const) {
    for (const identity of [harness.identities.owner, harness.identities.analyst, harness.identities.serviceAnalystAgent]) {
      const response = await harness.request({
        path: probePath,
        identity,
        init: { method, ...(method === "POST" || method === "PUT" ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { stage: "intake" } }) } : {}) },
      });
      await response.arrayBuffer();
      // No route is mounted: Koa's router answers 404, or 405 where another type's method set covers the path shape,
      // as acceptance-schema.integration's probe of the decision type accepts.
      assert.ok(response.status === 404 || response.status === 405, `STAGE_ROUTE_ANSWERED_${method}_${probePath}_${identity}_${response.status}`);
    }
  }
  // The content-types-only folder mounts nothing: no router, route or Koa layer names the type.
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    assert.equal(route.path.startsWith("/api/csrm-stage-transition"), false, `STAGE_ROUTE_MOUNTED_${route.path}`);
  }
  for (const route of mounted.applicationRoutes) assert.notEqual(route.apiName, "csrm-stage-transition", `STAGE_API_ROUTER_MOUNTED_${route.path}`);
  for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
    assert.equal(layer.path.startsWith("/api/csrm-stage-transition"), false, `STAGE_LAYER_MOUNTED_${layer.path}`);
  }
});

test("Jane's submission records her request's entry to intake at its submittedDate, as her act (D-05, D-07)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("submitted by Jane");
  assert.deepEqual(await stageRows(harness, requestId), [], "A_DRAFT_HAS_NO_HISTORY");

  const response = await submitAsJane(requestId);
  assert.equal(response.status, 200, "SUBMIT_STATUS");
  const persisted = await harness.getRequest(requestId);
  assert.equal(persisted?.requestStatus, "submitted", "SUBMITTED");
  const rows = await stageRows(harness, requestId);
  assert.equal(rows.length, 1, "ONE_ROW");
  assert.deepEqual(
    { stage: rows[0].stage, cause: rows[0].cause, sequence: rows[0].sequence, enteredBy: rows[0].enteredBy, round: rows[0].round },
    { stage: "intake", cause: "request-submitted", sequence: 1, enteredBy: harness.users.owner, round: null },
  );
  assert.equal(Date.parse(rows[0].enteredAt), Date.parse(String(persisted?.submittedDate)), "ENTERED_AT_IS_SUBMITTED_DATE");

  // An analyst's field edit on the submitted request changes no stage, so it writes no row.
  const edit = await put(requestId, harness.identities.analyst, { title: "Stage history edited by Bob" });
  assert.equal(edit.status, 200, "ANALYST_EDIT_STATUS");
  assert.equal((await harness.getRequest(requestId))?.title, "Stage history edited by Bob", "ANALYST_EDIT_PERSISTED");
  assert.equal((await stageRows(harness, requestId)).length, 1, "AN_EDIT_WRITES_NO_ROW");
});

test("two concurrent submissions of one draft leave one submission and one row (Orchestrator Confirmation; T-21-07)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("submitted twice at once");
  const responses = await Promise.all([submitAsJane(requestId), submitAsJane(requestId)]);
  for (const response of responses) await response.arrayBuffer();
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 400], "ONE_SUBMISSION_ONE_REFUSAL");
  const rows = await stageRows(harness, requestId);
  assert.equal(rows.length, 1, "ONE_ROW");
  assert.equal(rows[0].stage, "intake", "INTAKE");
  assert.equal(rows[0].sequence, 1, "SEQUENCE_ONE");
});

test("a submission whose stage row cannot be written is not submitted and leaves no row (D-07)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("row write fails");
  const response = await harness.withDocumentWriteFailure(STAGE_UID, "create", 1, () => submitAsJane(requestId));
  await response.arrayBuffer();
  assert.equal(response.status, 500, "SUBMIT_FAILED");
  const persisted = await harness.withBackendFixture((backend) => (
    backend.documents(REQUEST_UID as never).findOne({ documentId: requestId, fields: ["requestStatus", "submittedDate"] } as never) as Promise<Json | null>
  ));
  assert.equal(persisted?.requestStatus, "draft", "STILL_DRAFT");
  assert.equal(persisted?.submittedDate ?? null, null, "NO_SUBMITTED_DATE");
  assert.deepEqual(await stageRows(harness, requestId), [], "NO_ROW");
});

function revertBody(reason: string): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason }) };
}

async function revertAs(documentId: string, identity: string): Promise<Response> {
  const harness = await harnessPromise;
  return harness.request({ path: `/api/v1/assessment_requests/${documentId}/revert_to_draft`, identity, init: revertBody("Clarify the business impact.") });
}

test("a return to draft records returned-to-draft at revertedAt, and a resubmission records intake again (D-07)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("returned and resubmitted");
  assert.equal((await submitAsJane(requestId)).status, 200, "FIRST_SUBMIT");

  const reverted = await revertAs(requestId, harness.identities.owner);
  assert.equal(reverted.status, 200, "REVERT_STATUS");
  const afterRevert = await harness.getRequest(requestId);
  assert.equal(afterRevert?.requestStatus, "draft", "REVERTED");
  let rows = await stageRows(harness, requestId);
  assert.equal(rows.length, 2, "TWO_ROWS");
  assert.deepEqual(
    { stage: rows[1].stage, cause: rows[1].cause, sequence: rows[1].sequence, enteredBy: rows[1].enteredBy, round: rows[1].round },
    { stage: "returned-to-draft", cause: "request-returned-to-draft", sequence: 2, enteredBy: harness.users.owner, round: null },
  );
  assert.equal(Date.parse(rows[1].enteredAt), Date.parse(String(afterRevert?.revertedAt)), "ENTERED_AT_IS_REVERTED_AT");

  const resubmitted = await submitAsJane(requestId);
  assert.equal(resubmitted.status, 200, "RESUBMIT_STATUS");
  const afterResubmit = await harness.getRequest(requestId);
  rows = await stageRows(harness, requestId);
  assert.deepEqual(rows.map((row) => [row.sequence, row.stage, row.cause]), [
    [1, "intake", "request-submitted"],
    [2, "returned-to-draft", "request-returned-to-draft"],
    [3, "intake", "request-submitted"],
  ], "THE_HISTORY");
  assert.equal(Date.parse(rows[2].enteredAt), Date.parse(String(afterResubmit?.submittedDate)), "ENTERED_AT_IS_THE_NEW_SUBMITTED_DATE");
});

test("a request submitted before deployment gains no row from an edit, and its first row from a real move (D-08)", async () => {
  const harness = await harnessPromise;
  sequence += 1;
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: `STAGE-HISTORY-${String(sequence).padStart(3, "0")}`,
    title: "Stage history submitted before deployment",
    requestStatus: "submitted",
    submittedDate: "2026-06-01T00:00:00.000Z",
    requestor: "owner",
  });
  const edit = await put(requestId, harness.identities.analyst, { title: "Stage history pre-deployment edited by Bob" });
  assert.equal(edit.status, 200, "ANALYST_EDIT_STATUS");
  assert.deepEqual(await stageRows(harness, requestId), [], "AN_EDIT_WRITES_NO_ROW");

  // Its stage really changes: the first row records the return to draft, never an invented entry to intake.
  assert.equal((await revertAs(requestId, harness.identities.owner)).status, 200, "REVERT_STATUS");
  const rows = await stageRows(harness, requestId);
  assert.deepEqual(rows.map((row) => [row.sequence, row.stage, row.cause]), [[1, "returned-to-draft", "request-returned-to-draft"]], "FIRST_ROW_IS_TRUE");
});

test("a refused return to draft writes no row (D-07)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("refused return");
  assert.equal((await submitAsJane(requestId)).status, 200, "SUBMIT_STATUS");
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: requestId, released: false, answerState: "none" });
  const refused = await revertAs(requestId, harness.identities.owner);
  assert.equal(refused.status, 409, "REVERT_REFUSED");
  const body = await refused.json() as { error?: { details?: { reason?: string } } };
  assert.equal(body.error?.details?.reason, "REQUEST_WORK_STARTED", "REFUSAL_REASON");
  const rows = await stageRows(harness, requestId);
  assert.deepEqual(rows.map((row) => [row.sequence, row.stage]), [[1, "intake"]], "NO_NEW_ROW");
});

async function deleteAs(documentId: string, identity: string): Promise<Response> {
  const harness = await harnessPromise;
  return harness.request({ path: `/api/csrm-assessment-requests/${encodeURIComponent(documentId)}`, identity, init: { method: "DELETE" } });
}

test("a request with stage history is never deleted (409 REQUEST_HAS_STAGE_HISTORY); a never-submitted draft still is (D-05; ruling 4)", async () => {
  const harness = await harnessPromise;
  // Jane's returned draft: a draft again, holding two rows.
  const returned = await janeDraft("returned, then deleted");
  assert.equal((await submitAsJane(returned)).status, 200, "SUBMIT_STATUS");
  assert.equal((await revertAs(returned, harness.identities.owner)).status, 200, "REVERT_STATUS");
  const rowsBefore = await stageRows(harness, returned);
  assert.equal(rowsBefore.length, 2, "TWO_ROWS");
  const requestBefore = await harness.getRequest(returned);
  const refused = await deleteAs(returned, harness.identities.analyst);
  assert.equal(refused.status, 409, "DELETE_REFUSED");
  const body = await refused.json() as { error?: { details?: unknown } };
  assert.deepEqual(body.error?.details, { reason: "REQUEST_HAS_STAGE_HISTORY" }, "DELETE_REASON");
  assert.deepEqual(await harness.getRequest(returned), requestBefore, "REQUEST_INTACT");
  assert.deepEqual(await stageRows(harness, returned), rowsBefore, "ROWS_INTACT");

  // A never-submitted draft has no history and is still deleted.
  const never = await janeDraft("never submitted, deleted");
  const deleted = await deleteAs(never, harness.identities.analyst);
  assert.ok(deleted.status >= 200 && deleted.status < 300, `DRAFT_DELETE_STATUS_${deleted.status}`);
  assert.equal(await harness.getRequest(never), null, "DRAFT_DELETED");
});

test("a request with notes and stage history still answers REQUEST_HAS_NOTES, the earlier refusal first (ruling 4)", async () => {
  const harness = await harnessPromise;
  const requestId = await janeDraft("notes and history");
  assert.equal((await submitAsJane(requestId)).status, 200, "SUBMIT_STATUS");
  const note = await harness.request({
    path: `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/notes`,
    identity: harness.identities.owner,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { body: "Jane's note on a request with history." } }) },
  });
  assert.ok(note.status >= 200 && note.status < 300, `NOTE_STATUS_${note.status}`);
  await note.arrayBuffer();
  const refused = await deleteAs(requestId, harness.identities.analyst);
  assert.equal(refused.status, 409, "DELETE_REFUSED");
  const body = await refused.json() as { error?: { details?: unknown } };
  assert.deepEqual(body.error?.details, { reason: "REQUEST_HAS_NOTES" }, "NOTES_FIRST");
  assert.equal((await stageRows(harness, requestId)).length, 1, "ROW_INTACT");
});
