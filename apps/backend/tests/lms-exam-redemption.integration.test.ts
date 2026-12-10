import { placementFixture } from "./helpers/lms-placement-fixture";
import assert from "node:assert/strict";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootExamRuntime, ATTEMPT, TOKEN, ASSIGNMENT, type ExamRow } from "./helpers/lms-exam-runtime";

bothEngines("public exam redemption", async (dialect, t) => {
  const runtime = await bootExamRuntime("exam_redemption", dialect);
  try {
    const { host, service, make, issue, request, ok } = runtime;
    const start = (token: string) => request("POST", "/attempt", token, { data: {} });
    const stored = (token: string) => host.db.query(TOKEN).findOne({ where: { tokenHash: service.hashExamToken(token) } }) as Promise<ExamRow>;
    const dead = async (response: Response) => {
      const body = await response.json(); assert.equal(response.status, 404, JSON.stringify(body));
      assert.deepEqual(body, { data: null, error: { status: 404, name: "NotFoundError", message: "Exam link unavailable." } });
    };
    // P8-10: no exam response carries a correct answer, score, percentage or explanation, before or after submit.
    const RESULT_KEYS = /^(isCorrect|correct\w*|score|\w*Score|percentage|explanation|feedback|ai\w+|tutor\w+)$/;
    const noResults = (value: unknown, at = "data"): void => {
      if (Array.isArray(value)) { value.forEach((item, index) => noResults(item, `${at}[${index}]`)); return; }
      if (!value || typeof value !== "object") return;
      for (const [key, nested] of Object.entries(value)) {
        assert.equal(RESULT_KEYS.test(key), false, `result field ${at}.${key} leaked`);
        noResults(nested, `${at}.${key}`);
      }
    };

    for (const type of ["MODULE", "ENTRANCE"] as const) await t.test(`${type}: session, concurrent start, resume, replace, submit and death`, async () => {
      const { test, question, assignment } = await make(type, type === "ENTRANCE" ? null : 3600);
      const token = await issue(assignment.documentId), before = await stored(token);
      const session = await ok(await request("GET", "/session", token), "LmsExamSessionResponse");
      assert.equal(session.data.test.documentId, test.documentId); assert.equal(session.data.attempt, null);
      noResults(session);
      assert.equal((await stored(token)).usedAt, null);
      const results = await Promise.all([start(token), start(token)]);
      const first = await ok(results[0], "LmsStartOnlineTestAttemptResponse"), second = await ok(results[1], "LmsStartOnlineTestAttemptResponse");
      assert.equal(first.data.documentId, second.data.documentId);
      noResults(first); noResults(second);
      assert.equal(await host.db.query(ATTEMPT).count({ where: { onlineTest: { documentId: test.documentId } } }), 1);
      const redeemed = await stored(token), now = new Date(String(redeemed.usedAt));
      assert.equal(new Date(String(redeemed.expiresAt)).toISOString(), serviceWindow(before, now, type === "ENTRANCE" ? 10800000 : 4200000));
      await ok(await start(token), "LmsStartOnlineTestAttemptResponse");
      assert.equal(new Date(String((await stored(token)).expiresAt)).toISOString(), new Date(String(redeemed.expiresAt)).toISOString());
      const answers = [{ questionId: question.documentId, selectedOptionIndices: [0] }];
      await ok(await request("PUT", "/attempt", token, { data: { answers } }), "LmsSaveOnlineTestAttemptResponse");
      const resumed = await ok(await request("GET", "/session", token), "LmsExamSessionResponse");
      assert.deepEqual(resumed.data.attempt.answers[0].selectedOptionIndices, [0]);
      noResults(resumed);
      const replaced = await ok(await request("PUT", "/attempt", token, { data: { answers: [] } }), "LmsSaveOnlineTestAttemptResponse");
      assert.deepEqual(replaced.data.answers, []);
      noResults(replaced);
      const submitted = await ok(await request("POST", "/attempt/submit", token, { data: {} }), "LmsExamSubmitResponse");
      assert.deepEqual(Object.keys(submitted.data).sort(), ["attemptStatus", "submittedAt"]);
      assert.equal(submitted.data.attemptStatus, "SUBMITTED");
      noResults(submitted);
      assert.ok(Date.parse(String((await stored(token)).expiresAt)) <= Date.now());
      for (const [method, suffix, body] of [["GET", "/session", undefined], ["POST", "/attempt", { data: {} }],
        ["PUT", "/attempt", { data: { answers: [] } }], ["POST", "/attempt/submit", { data: {} }]] as const) await dead(await request(method, suffix, token, body));
    });

    await t.test("missing, malformed, unknown, expired, revoked, superseded and invalid assignments are identical", async () => {
      for (const token of [undefined, "malformed", service.newExamToken()]) await dead(await request("GET", "/session", token));
      const superseded = await make(), old = await issue(superseded.assignment.documentId);
      await issue(superseded.assignment.documentId); await dead(await request("GET", "/session", old));
      const revoked = await make(), revokedToken = await issue(revoked.assignment.documentId);
      await service.revokeAssignment(host, revoked.assignment.documentId, 1); await dead(await request("GET", "/session", revokedToken));
      const expired = await make(), expiredToken = await issue(expired.assignment.documentId), row = await stored(expiredToken);
      await host.db.connection(host.db.metadata.get(TOKEN).tableName).where({ id: row.id }).update({ expires_at: new Date(Date.now() - 1000).toISOString() });
      await dead(await request("GET", "/session", expiredToken));
      const invalid = await make(), invalidToken = await issue(invalid.assignment.documentId);
      // Simulate a missing parent in the disposable database; ordinary assignment writes keep parents fixed.
      await host.db.connection(host.db.metadata.get(ASSIGNMENT).tableName).where({ id: invalid.assignment.id }).delete();
      await dead(await request("GET", "/session", invalidToken));
    });

    await t.test("strict input cannot supply another test, attempt, student or result", async () => {
      const one = await make(), two = await make(), token = await issue(one.assignment.documentId);
      for (const data of [{ testId: two.test.documentId }, { student: runtime.student.documentId }, { attemptId: two.test.documentId }, { score: 100 }]) {
        assert.equal((await request("POST", "/attempt", token, { data })).status, 400);
      }
      assert.equal((await request("GET", `/session?testId=${two.test.documentId}`, token)).status, 400);
      assert.equal((await request("GET", "/session", `${token},${token}`)).status, 400);
      for (const body of [{}, { data: {}, extra: true }, { data: { answers: [] } }, []]) {
        assert.equal((await request("POST", "/attempt", token, body)).status, 400);
      }
      await ok(await start(token), "LmsStartOnlineTestAttemptResponse");
      await dead(await request("PUT", "/attempt", token, { data: { answers: [{ questionId: two.question.documentId, selectedOptionIndices: [0] }] } }));
      assert.equal(await host.db.query(ATTEMPT).count({ where: { onlineTest: { documentId: two.test.documentId } } }), 0);
    });

    await t.test("expired attempt clock on save remains 409 without extending the token", async () => {
      const fixture = await make("MODULE", 60), token = await issue(fixture.assignment.documentId);
      const started = await ok(await start(token), "LmsStartOnlineTestAttemptResponse");
      const row = await host.db.query(ATTEMPT).findOne({ where: { documentId: started.data.documentId } }) as ExamRow;
      await host.db.connection(host.db.metadata.get(ATTEMPT).tableName).where({ id: row.id }).update({ started_at: new Date(Date.now() - 61000).toISOString() });
      assert.equal((await request("PUT", "/attempt", token, { data: { answers: [] } })).status, 409);
    });

    await t.test("withdrawal makes the row-linked placement token unusable over HTTP and leaves unrelated links valid", async () => {
      // Shared with the runtime's ENTRANCE issuance: a second lifecycle fixture would collide on its fixed keys.
      const f = await runtime.lifecycle();
      {
        const row = await f.waitlist(), linked = await placementFixture(runtime.host, f, row);
        const unrelated = await placementFixture(runtime.host, f, row, { linked: false });
        await runtime.ok(await runtime.request("GET", "/session", linked.clear), "LmsExamSessionResponse");
        await f.lifecycle.withdrawAdminEnrolment(runtime.host, await f.actor("withdraw"), row.documentId, f.input(await f.read(row.documentId)));
        await dead(await runtime.request("GET", "/session", linked.clear));
        await dead(await runtime.request("POST", "/attempt", linked.clear, { data: {} }));
        await runtime.ok(await runtime.request("GET", "/session", unrelated.clear), "LmsExamSessionResponse");
      }
    });
    await t.test("token and address limiter buckets refuse abuse with Retry-After", async limiterTest => {
      const instant = Date.now();
      limiterTest.mock.method(Date, "now", () => instant);
      const token = service.newExamToken();
      let limited: Response | undefined;
      for (let i = 0; i < 121; i++) {
        const response = await request("GET", "/session", token);
        if (response.status === 429) { limited = response; break; }
        assert.equal(response.status, 404); await response.arrayBuffer();
      }
      assert.ok(limited); assert.ok(Number(limited.headers.get("Retry-After")) > 0);
      assert.equal((await limited.text()).includes(token), false);
      let addressLimited = false;
      for (let i = 0; i < 241; i++) {
        const response = await request("GET", "/session", service.newExamToken());
        await response.arrayBuffer();
        if (response.status === 429) { addressLimited = true; break; }
        assert.equal(response.status, 404);
      }
      assert.equal(addressLimited, true);
    });
  } finally { await runtime.close(); }
});

function serviceWindow(token: ExamRow, now: Date, window: number) {
  return new Date(Math.min(Date.parse(String(token.expiresAt)) + window, now.getTime() + window)).toISOString();
}

bothEngines("Admin-issued placement capability: independent login, expiry, replacement and revocation", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootExamRuntime>> | undefined;
  let f: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootExamRuntime("admin_exam_redemption", dialect);
    const { adminExamFixture } = await import("./helpers/lms-admin-exam-fixture");
    f = await adminExamFixture(runtime.host);
    const fixture = f, { host, request } = runtime, actor = await f.actor();
    const { assignment, lead } = await f.make();
    let token = "";
    const mailer = { send: async (message: { text: string }) => { token = message.text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1]; return { ok: true as const, provider: "resend" as const }; } };
    const send = (row: typeof assignment) => fixture.service.sendAdminPlacementLink(host, actor, row.documentId, fixture.input(row), { mailer });
    await t.test("actual token admits public session; expired token refuses; replacement resumes one attempt", async () => {
      await send(assignment);
      const first = token;
      assert.equal((await request("GET", "/session", first)).status, 200);
      const started = await runtime!.ok(await request("POST", "/attempt", first, { data: {} }), "LmsStartOnlineTestAttemptResponse");
      const stored = await host.db.query(TOKEN).findOne({ where: { tokenHash: fixture.tokens.hashExamToken(first) } });
      await host.db.transaction(async ({ trx }) => fixture.tokens.expireExamToken(host, trx, assignment.id, stored.id, new Date(Date.now() - 1000)));
      assert.equal((await request("GET", "/session", first)).status, 404);
      // Only the send timestamp is advanced through fixture SQL; production resend still enforces its cooldown.
      await fixture.inject(ASSIGNMENT, assignment, { sentAt: new Date(Date.now() - 61_000).toISOString() });
      const current = await host.db.query(ASSIGNMENT).findOne({ where: { id: assignment.id } });
      await send(current); assert.notEqual(token, first);
      const resumed = await runtime!.ok(await request("POST", "/attempt", token, { data: {} }), "LmsStartOnlineTestAttemptResponse");
      assert.equal(resumed.data.documentId, started.data.documentId);
      await fixture.lifecycle.withdrawAdminEnrolment(host, await fixture.lifecycleActor("withdraw"), lead.documentId, fixture.lifecycleInput(await fixture.read(lead.documentId)));
      assert.equal((await request("GET", "/session", token)).status, 404);
      assert.equal((await request("POST", "/attempt", token, { data: {} })).status, 404);
    });
  } finally { f?.restore(); await runtime?.close(); }
});
