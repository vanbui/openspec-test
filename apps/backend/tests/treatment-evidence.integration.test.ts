import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { captureSecurityEvents } from "./helpers/attachment-http";
import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-07 (D-18, D-19, D-21; RISK-05, RISK-06): treatment evidence on a released risk, Phase 14's pipeline's second
 * holder. Jane is the Treat risk's treatment owner, the risk-owner persona its risk owner, the executive-approver persona
 * its executive approver, Bob any human Security Analyst and Maya (the other requestor) nobody.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const EVIDENCE_UID = "api::csrm-treatment-evidence.csrm-treatment-evidence";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const RISK_UID = "api::csrm-risk.csrm-risk";

type Reply = { status: number; body: Json; text: string; headers: Headers };

async function call(h: Harness, identity: string, method: string, pathname: string, body?: unknown): Promise<Reply> {
  const init: RequestInit = body === undefined ? { method } : body instanceof FormData ? { method, body } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const response = await h.request({ path: pathname, identity, init });
  const text = await response.text();
  let parsed: Json = {};
  try { parsed = text ? JSON.parse(text) as Json : {}; } catch { parsed = {}; }
  return { status: response.status, body: parsed, text, headers: response.headers };
}

const evidencePath = (riskId: string, suffix = "") => `/api/v1/risks/${encodeURIComponent(riskId)}/evidence${suffix}`;
const reasonOf = (reply: Reply) => ((reply.body.error as Json | undefined)?.details as Json | undefined)?.reason;

function form(name: string, text: string, noteId?: string): FormData {
  const data = new FormData();
  data.append("file", new Blob([Buffer.from(text, "utf8")], { type: "text/plain" }), name);
  if (noteId) data.append("noteId", noteId);
  return data;
}

function expectStatus(reply: Reply, status: number, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 400)}`);
}

function expectRefusal(reply: Reply, status: number, reason: string | undefined, label: string): void {
  expectStatus(reply, status, label);
  assert.equal(reasonOf(reply), reason, `${label}_REASON ${reply.text.slice(0, 300)}`);
}

async function rows(h: Harness, uid: string, riskId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => (backend.documents(uid as never) as unknown as { findMany: (q: Json) => Promise<Json[]> })
    .findMany({ filters: { risk: { documentId: { $eq: riskId } } }, sort: ["id:asc"] }));
}

async function setRisk(h: Harness, riskId: string, data: Json): Promise<void> {
  await h.withBackendFixture(async (backend) => (backend.documents(RISK_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: riskId, data }));
}

async function persisted(h: Harness, riskId: string): Promise<unknown> {
  return { evidence: await rows(h, EVIDENCE_UID, riskId), history: (await rows(h, HISTORY_UID, riskId)).length, files: await h.listAttachmentStorageFiles() };
}

let counter = 0;
function fixture(h: Harness, options: { controlOwner?: string } = {}): Promise<ReleasedTrackedAssessment> {
  counter += 1;
  return seedReleasedTrackedAssessment(h, { label: `evidence ${counter}`, ...options });
}

test("Jane, the risk owner and Bob each upload evidence through Phase 14's pipeline, recorded as evidence-added after the baseline (D-18, D-19)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  for (const [identity, part] of [[h.identities.owner, "treatment-owner"], [h.identities.riskOwner, "risk-owner"], [h.identities.analyst, "security-analyst"]] as const) {
    const { result, events } = await captureSecurityEvents(() => call(h, identity, "POST", evidencePath(f.treatRiskId), form(`restore-test-${part}.txt`, `Restore test passed, by the ${part}.\n`)));
    expectStatus(result, 201, `UPLOAD_${part}`);
    const data = result.body.data as Json;
    assert.equal(data.uploaderPart, part, `UPLOADER_PART_${part}`);
    assert.equal(data.scanStatus, "clean", `SCAN_${part}`);
    assert.equal(data.fileType, "txt", `TYPE_${part}`);
    assert.equal(events.filter(({ event }) => event.event === "attachment.uploaded" && event.attachmentId === data.id).length, 1, `ONE_UPLOADED_LINE_${part}`);
  }
  const history = await rows(h, HISTORY_UID, f.treatRiskId);
  const kinds = history.map((row) => row.kind);
  assert.equal(kinds.filter((kind) => kind === "evidence-added").length, 3, `THREE_ADDED ${kinds.join(",")}`);
  assert.ok(kinds.indexOf("release-baseline") < kinds.indexOf("evidence-added"), "BASELINE_FIRST");
  const listed = await call(h, h.identities.owner, "GET", evidencePath(f.treatRiskId));
  expectStatus(listed, 200, "LIST");
  assert.equal((listed.body.data as Json[]).length, 3, "LISTED");
  assert.deepEqual((listed.body.meta as Json).limits, { maxBytes: 26_214_400, maxActive: 20, active: 3 }, "LIMITS");
  // Evidence never reaches the AI: the type holds no AI fact.
  assert.equal(Object.keys((listed.body.data as Json[])[0]).some((key) => key.toLowerCase().includes("ai")), false, "AI_FACT");
});

test("the risk's people and Bob download a clean file with its digest checked and Phase 14's headers; Maya and a file on another risk get 404 (D-18, D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const other = await fixture(h);
  const uploaded = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("evidence.txt", "The restore worked.\n"));
  expectStatus(uploaded, 201, "UPLOAD");
  const id = (uploaded.body.data as Json).id as string;
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.executiveApprover, h.identities.analyst]) {
    const response = await h.request({ path: evidencePath(f.treatRiskId, `/${id}/content`), identity });
    assert.equal(response.status, 200, `DOWNLOAD_${identity}`);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("utf8"), "The restore worked.\n", `BYTES_${identity}`);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff", "NOSNIFF");
    assert.equal(response.headers.get("cache-control"), "no-store", "NO_STORE");
  }
  const maya = await call(h, h.identities.otherRequestor, "GET", evidencePath(f.treatRiskId, `/${id}/content`));
  const missing = await call(h, h.identities.otherRequestor, "GET", evidencePath("no-such-risk", `/${id}/content`));
  expectStatus(maya, 404, "MAYA");
  assert.deepEqual(maya.body, missing.body, "MAYA_NOT_THE_MISSING_BODY");
  expectStatus(await call(h, h.identities.analyst, "GET", evidencePath(other.treatRiskId, `/${id}/content`)), 404, "OTHER_RISK");
  expectRefusal(await call(h, h.identities.owner, "GET", evidencePath(f.acceptRiskId)), 403, "NOT_RISK_PERSON", "NO_PART_LIST");
  expectStatus(await call(h, h.identities.serviceAnalystAgent, "GET", evidencePath(f.treatRiskId)), 403, "SERVICE_IDENTITY");
});

test("uploads are refused to a control owner or executive approver, before release, on an accepted or closed risk, and for Phase 14's file rules, with nothing stored (D-18, D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const before = await persisted(h, f.treatRiskId);
  expectRefusal(await call(h, h.identities.executiveApprover, "POST", evidencePath(f.treatRiskId), form("a.txt", "x\n")), 403, "TREATMENT_ACT_NOT_PERMITTED", "APPROVER");
  expectRefusal(await call(h, h.identities.otherRequestor, "POST", evidencePath(f.treatRiskId), form("a.txt", "x\n")), 404, undefined, "MAYA");
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("empty.txt", "")), 400, "ATTACHMENT_EMPTY", "EMPTY");
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("script.exe", "MZ\n")), 415, "ATTACHMENT_TYPE_NOT_ALLOWED", "TYPE");
  expectStatus(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("a.txt", "x\n", "no-such-note")), 400, "UNKNOWN_NOTE");
  expectRefusal(await call(h, h.identities.riskOwner, "POST", evidencePath(f.acceptRiskId), form("a.txt", "x\n")), 409, "TREATMENT_NOT_TRACKED", "ACCEPTED");
  assert.deepEqual(await persisted(h, f.treatRiskId), before, "REFUSALS_STORED_SOMETHING");
  await setRisk(h, f.treatRiskId, { closureDate: "2026-11-29", closureReason: "Closed for the test" });
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("a.txt", "x\n")), 409, "ATTACHMENTS_CLOSED", "CLOSED");
});

test("an upload names a progress note on its risk", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const note = await call(h, h.identities.owner, "POST", `/api/v1/risks/${f.treatRiskId}/treatment/notes`, { text: "Attached the restore report." });
  expectStatus(note, 201, "NOTE");
  const noteId = (note.body.data as Json).id as string;
  const uploaded = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("report.txt", "Report\n", noteId));
  expectStatus(uploaded, 201, "UPLOAD_WITH_NOTE");
  assert.equal((uploaded.body.data as Json).progressNoteId, noteId, "NOTE_LINKED");
});

test("Jane removes her own file and restores it, Bob removes anyone's, the risk owner may not remove Jane's, and closure ends both (D-18)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const uploaded = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("jane.txt", "Jane's file\n"));
  const id = (uploaded.body.data as Json).id as string;
  const removal = (removed: boolean) => ({ data: { removed } });
  const before = await persisted(h, f.treatRiskId);
  expectRefusal(await call(h, h.identities.riskOwner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(true)), 403, "TREATMENT_ACT_NOT_PERMITTED", "RISK_OWNER_REMOVES");
  assert.deepEqual(await persisted(h, f.treatRiskId), before, "REFUSED_REMOVAL_CHANGED");
  const removed = await call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(true));
  expectStatus(removed, 200, "JANE_REMOVES");
  assert.ok((removed.body.data as Json).removedAt, "REMOVED_AT");
  assert.equal((removed.body.data as Json).canRestore, true, "CAN_RESTORE");
  expectRefusal(await call(h, h.identities.analyst, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(false)), 403, "NOT_REMOVER", "BOB_RESTORES_JANES_REMOVAL");
  const restored = await call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(false));
  expectStatus(restored, 200, "JANE_RESTORES");
  assert.equal((restored.body.data as Json).removedAt, null, "RESTORED");
  expectStatus(await call(h, h.identities.analyst, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(true)), 200, "BOB_REMOVES");
  const kinds = (await rows(h, HISTORY_UID, f.treatRiskId)).map((row) => String(row.kind));
  assert.deepEqual(kinds.filter((kind) => kind.startsWith("evidence-")), ["evidence-added", "evidence-removed", "evidence-restored", "evidence-removed"], "EVIDENCE_ROWS");
  expectStatus(await call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), { removed: true }), 400, "BAD_BODY");
  await setRisk(h, f.treatRiskId, { closureDate: "2026-11-29", closureReason: "Closed for the test" });
  expectRefusal(await call(h, h.identities.analyst, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), removal(false)), 409, "ATTACHMENTS_CLOSED", "CLOSED_RESTORE");
});

test("BA-03: refusals follow 404, 403, 400, 409: a reader who may not upload or remove is 403 even with an invalid body, and an unknown note is 400 before the active limit's 409", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const noFile = new FormData();
  noFile.append("noteId", "no-such-note");
  expectRefusal(await call(h, h.identities.executiveApprover, "POST", evidencePath(f.treatRiskId), noFile), 403, "TREATMENT_ACT_NOT_PERMITTED", "APPROVER_INVALID_UPLOAD");
  expectRefusal(await call(h, h.identities.otherRequestor, "POST", evidencePath(f.treatRiskId), noFile), 404, undefined, "MAYA_INVALID_UPLOAD");
  const janes = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("janes.txt", "Jane's file\n"));
  expectStatus(janes, 201, "JANES_UPLOAD");
  const id = (janes.body.data as Json).id as string;
  for (const [identity, label] of [[h.identities.riskOwner, "RISK_OWNER"], [h.identities.executiveApprover, "APPROVER"]] as const) {
    expectRefusal(await call(h, identity, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), { data: { removed: "yes" } }), 403, "TREATMENT_ACT_NOT_PERMITTED", `${label}_INVALID_REMOVAL`);
  }
  expectStatus(await call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), { data: { removed: "yes" } }), 400, "JANE_INVALID_REMOVAL");
  for (let index = 1; index < 20; index += 1) {
    expectStatus(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form(`file-${index}.txt`, `File ${index}\n`)), 201, `UPLOAD_${index}`);
  }
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("one-more.txt", "x\n")), 409, "ATTACHMENT_LIMIT_REACHED", "AT_THE_LIMIT");
  expectStatus(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("one-more.txt", "x\n", "no-such-note")), 400, "UNKNOWN_NOTE_AT_THE_LIMIT");
});

test("BA-11: an uploader who now holds only a control owner's part reads their file without Remove, as the removal refuses them (D-13, D-18; X-62)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, { controlOwner: h.users.owner });
  const uploaded = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("handover.txt", "Before the handover\n"));
  expectStatus(uploaded, 201, "UPLOAD");
  const id = (uploaded.body.data as Json).id as string;
  assert.equal((uploaded.body.data as Json).canRemove, true, "UPLOADER_MAY_REMOVE");
  await setRisk(h, f.treatRiskId, { treatmentOwner: h.users.otherRequestor });
  const listed = await call(h, h.identities.owner, "GET", evidencePath(f.treatRiskId));
  expectStatus(listed, 200, "LIST_AS_CONTROL_OWNER");
  const file = (listed.body.data as Json[]).find((entry) => entry.id === id) as Json;
  expectRefusal(await call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${id}/removal`), { data: { removed: true } }), 403, "TREATMENT_ACT_NOT_PERMITTED", "CONTROL_OWNER_REMOVES");
  assert.equal(file.canRemove, false, "CAN_REMOVE_OFFERED");
  const bob = (await call(h, h.identities.analyst, "GET", evidencePath(f.treatRiskId))).body.data as Json[];
  assert.equal((bob.find((entry) => entry.id === id) as Json).canRemove, true, "BOB_MAY_REMOVE");
});

/*
 * BX-06 (D-18; Phase 14 D-10, D-13, D-21, D-23; cross-cutting check 6): the evidence holder's own screening gate. A
 * quarantined or blocked file is never served, stored bytes that no longer match their digest are refused, the size and
 * lifetime limits hold per risk, and a re-scan releases a clean file or blocks an infected one and deletes its bytes.
 */
type RescanOutcome = "released" | "blocked" | "still-pending" | "gone";
type StubVerdict = { kind: "clean"; engine: string } | { kind: "infected"; engine: string; detection: string } | { kind: "not-scanned"; engine: string; cause: "error" };
type CompiledEvidenceService = {
  rescanPendingTreatmentEvidence: (input: { strapi: unknown; evidenceId: string; scanner?: { name: string; scan: (bytes: Uint8Array) => Promise<StubVerdict> } }) => Promise<RescanOutcome>;
};
// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose dist holds the service Strapi loaded.
const strapiDir = path.resolve(__dirname, "..", "..", "..");
const evidenceService = () => require(path.join(strapiDir, "dist", "src", "api", "csrm-treatment-evidence", "services", "treatment-evidence.js")) as CompiledEvidenceService;
const stubScanner = (verdict: StubVerdict) => ({ name: "stub", scan: async () => verdict });

async function storedEvidence(h: Harness, evidenceId: string): Promise<Json> {
  const record = await h.withBackendFixture(async (backend) => (backend.documents(EVIDENCE_UID as never) as unknown as { findOne: (q: Json) => Promise<Json | null> })
    .findOne({ documentId: evidenceId, populate: { file: { fields: ["id"] } } }));
  assert.ok(record, "EVIDENCE_GONE");
  return record;
}

async function uploadEvidence(h: Harness, riskId: string, name: string, text: string): Promise<{ id: string; fileId: number }> {
  const uploaded = await call(h, h.identities.owner, "POST", evidencePath(riskId), form(name, text));
  expectStatus(uploaded, 201, `UPLOAD_${name}`);
  const id = (uploaded.body.data as Json).id as string;
  const file = (await storedEvidence(h, id)).file as Json | null;
  assert.equal(typeof file?.id, "number", `NO_STORED_FILE_${name}`);
  return { id, fileId: file?.id as number };
}

async function downloadRefusal(h: Harness, riskId: string, evidenceId: string, forbidden: string): Promise<{ status: number; reason: unknown }> {
  const response = await h.request({ path: evidencePath(riskId, `/${evidenceId}/content`), identity: h.identities.analyst });
  const body = Buffer.from(await response.arrayBuffer()).toString("utf8");
  assert.equal(body.includes(forbidden), false, "REFUSED_DOWNLOAD_SENT_THE_BYTES");
  if (response.status === 200) return { status: 200, reason: undefined };
  return { status: response.status, reason: (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason };
}

test("BX-06: a quarantined or blocked evidence file is refused at the download, and stored bytes overwritten on disk are ATTACHMENT_INTEGRITY_FAILED (D-18; Phase 14 D-21, D-23)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const text = "Restore test report: every backup restored.\n";
  const { id, fileId } = await uploadEvidence(h, f.treatRiskId, "report.txt", text);
  await h.updateFixtureDocument(EVIDENCE_UID as never, id, { scanStatus: "pending", scanCheckedAt: null, scanAttempts: 1 });
  assert.deepEqual(await downloadRefusal(h, f.treatRiskId, id, text), { status: 409, reason: "ATTACHMENT_QUARANTINED" }, "PENDING_SERVED");
  await h.updateFixtureDocument(EVIDENCE_UID as never, id, { scanStatus: "blocked", scanDetection: "Win.Test.Fake" });
  assert.deepEqual(await downloadRefusal(h, f.treatRiskId, id, text), { status: 409, reason: "ATTACHMENT_BLOCKED" }, "BLOCKED_SERVED");
  await h.updateFixtureDocument(EVIDENCE_UID as never, id, { scanStatus: "clean", scanDetection: null });
  const record = await h.findUploadFileRecord(fileId);
  assert.ok(record && typeof record.hash === "string" && typeof record.ext === "string", "NO_PLUGIN_FILE_RECORD");
  const tampered = "Restore test report: nothing was restored at all.\n";
  writeFileSync(path.join(h.attachmentStorageDirectory(), `${record.hash}${record.ext}`), tampered);
  assert.deepEqual(await downloadRefusal(h, f.treatRiskId, id, tampered), { status: 409, reason: "ATTACHMENT_INTEGRITY_FAILED" }, "TAMPERED_SERVED");
});

test("BX-06: a file over 25 MB is 413 ATTACHMENT_TOO_LARGE, and the 61st file a risk ever held is 409 ATTACHMENT_LIFETIME_LIMIT_REACHED with 19 active (D-18; Phase 14 D-10)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const large = new FormData();
  large.append("file", new Blob([Buffer.alloc(26_214_401, 0x61)], { type: "text/plain" }), "large.txt");
  const before = await persisted(h, f.treatRiskId);
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), large), 413, "ATTACHMENT_TOO_LARGE", "TOO_LARGE");
  assert.deepEqual(await persisted(h, f.treatRiskId), before, "TOO_LARGE_STORED");
  const removal = (evidenceId: string) => call(h, h.identities.owner, "PUT", evidencePath(f.treatRiskId, `/${evidenceId}/removal`), { data: { removed: true } });
  let last = "";
  for (let round = 0; round < 3; round += 1) {
    const ids: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      const uploaded = await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form(`r${round}-${index}.txt`, `Round ${round} file ${index}\n`));
      expectStatus(uploaded, 201, `UPLOAD_${round}_${index}`);
      ids.push((uploaded.body.data as Json).id as string);
    }
    if (round < 2) for (const evidenceId of ids) expectStatus(await removal(evidenceId), 200, `REMOVE_${round}`);
    last = ids[0];
  }
  expectStatus(await removal(last), 200, "REMOVE_ONE_OF_THE_LAST_ROUND");
  const listed = await call(h, h.identities.owner, "GET", evidencePath(f.treatRiskId));
  assert.equal(((listed.body.meta as Json).limits as Json).active, 19, "ACTIVE_BEFORE_THE_LIFETIME_LIMIT");
  const atLimit = await persisted(h, f.treatRiskId);
  expectRefusal(await call(h, h.identities.owner, "POST", evidencePath(f.treatRiskId), form("one-more.txt", "x\n")), 409, "ATTACHMENT_LIFETIME_LIMIT_REACHED", "LIFETIME");
  assert.deepEqual(await persisted(h, f.treatRiskId), atLimit, "LIFETIME_REFUSAL_STORED");
});

test("BX-06: a re-scan releases a quarantined clean file, keeps an unscanned one pending with one more attempt, and blocks an infected one, deleting its bytes (D-18; Phase 14 D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const service = evidenceService();
  const rescan = (evidenceId: string, verdict: StubVerdict) => h.withBackendFixture((strapi) => service.rescanPendingTreatmentEvidence({ strapi, evidenceId, scanner: stubScanner(verdict) }));
  const clean = await uploadEvidence(h, f.treatRiskId, "clean.txt", "Clean report\n");
  const infected = await uploadEvidence(h, f.treatRiskId, "infected.txt", "Infected report\n");
  for (const { id } of [clean, infected]) await h.updateFixtureDocument(EVIDENCE_UID as never, id, { scanStatus: "pending", scanCheckedAt: null, scanAttempts: 1 });

  assert.equal(await rescan(clean.id, { kind: "not-scanned", engine: "stub", cause: "error" }), "still-pending", "NOT_SCANNED_RELEASED");
  assert.deepEqual([(await storedEvidence(h, clean.id)).scanStatus, (await storedEvidence(h, clean.id)).scanAttempts], ["pending", 2], "NOT_SCANNED_ATTEMPT");
  assert.deepEqual(await downloadRefusal(h, f.treatRiskId, clean.id, "Clean report"), { status: 409, reason: "ATTACHMENT_QUARANTINED" }, "STILL_PENDING_SERVED");
  assert.equal(await rescan(clean.id, { kind: "clean", engine: "stub" }), "released", "CLEAN_NOT_RELEASED");
  assert.equal((await storedEvidence(h, clean.id)).scanStatus, "clean", "CLEAN_STATUS");
  const served = await h.request({ path: evidencePath(f.treatRiskId, `/${clean.id}/content`), identity: h.identities.analyst });
  assert.equal(served.status, 200, "RELEASED_NOT_SERVED");
  assert.equal(Buffer.from(await served.arrayBuffer()).toString("utf8"), "Clean report\n", "RELEASED_BYTES");
  assert.equal(await rescan(clean.id, { kind: "infected", engine: "stub", detection: "Win.Test.Late" }), "gone", "A_RELEASED_FILE_RESCANNED");

  const record = await h.findUploadFileRecord(infected.fileId);
  const storedName = `${String(record?.hash)}${String(record?.ext)}`;
  assert.ok((await h.listAttachmentStorageFiles()).includes(storedName), "INFECTED_BYTES_NOT_STORED");
  assert.equal(await rescan(infected.id, { kind: "infected", engine: "stub", detection: "Win.Test.Fake" }), "blocked", "INFECTED_NOT_BLOCKED");
  const blocked = await storedEvidence(h, infected.id);
  assert.deepEqual([blocked.scanStatus, blocked.scanDetection, blocked.file ?? null], ["blocked", "Win.Test.Fake", null], "BLOCKED_RECORD");
  assert.equal((await h.listAttachmentStorageFiles()).includes(storedName), false, "INFECTED_BYTES_KEPT");
  assert.equal(await h.findUploadFileRecord(infected.fileId), null, "INFECTED_FILE_RECORD_KEPT");
  assert.deepEqual(await downloadRefusal(h, f.treatRiskId, infected.id, "Infected report"), { status: 409, reason: "ATTACHMENT_BLOCKED" }, "BLOCKED_SERVED");
});
