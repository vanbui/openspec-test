import assert from "node:assert/strict";
import { test } from "node:test";
import { bootExamRuntime } from "./helpers/lms-exam-runtime";

// 08-13 (review A-CR-01): with IDAMBOX_MAIL_PROVIDER=resend and no injected mailer, an exam-link send goes through the
// Resend transport over the runtime fetch. Only an HTTP double answers; every other URL hits the runtime's network trap.
const RESEND_URL = "https://api.resend.com/emails";
const KEY = "test-only-key";

test("an exam link is delivered through the resend wiring with no injected mailer", { timeout: 300_000 }, async () => {
  const runtime = await bootExamRuntime("exam_link_mail");
  const savedEnv = { provider: process.env.IDAMBOX_MAIL_PROVIDER, from: process.env.IDAMBOX_MAIL_FROM, key: process.env.IDAMBOX_MAIL_API_KEY };
  const trap = globalThis.fetch;
  const posts: { url: string; headers: Record<string, string>; body: string }[] = [];
  const otherUrls: string[] = [];
  let providerStatus = 200;
  const output: string[] = [];
  const write = { out: process.stdout.write.bind(process.stdout), err: process.stderr.write.bind(process.stderr) };
  try {
    Object.assign(process.env, { IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_FROM: "sender@example.test", IDAMBOX_MAIL_API_KEY: KEY });
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url !== RESEND_URL) { otherUrls.push(url); return trap(input, init); }
      posts.push({ url, headers: { ...(init?.headers as Record<string, string>) }, body: String(init?.body) });
      return new Response(providerStatus === 200 ? '{"id":"fixture-id"}' : "{}", { status: providerStatus });
    }) as typeof fetch;
    process.stdout.write = ((chunk: unknown, ...rest: unknown[]) => { output.push(String(chunk)); return (write.out as (...a: unknown[]) => boolean)(chunk, ...rest); }) as typeof process.stdout.write;
    process.stderr.write = ((chunk: unknown, ...rest: unknown[]) => { output.push(String(chunk)); return (write.err as (...a: unknown[]) => boolean)(chunk, ...rest); }) as typeof process.stderr.write;

    const { assignment } = await runtime.make();
    const sent = await runtime.service.issueExamLink(runtime.host, assignment.documentId, 1);
    assert.deepEqual(Object.keys(sent.data).sort(), ["expiresAt", "sendCount", "sentAt"]);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].headers.Authorization, `Bearer ${KEY}`);
    const payload = JSON.parse(posts[0].body) as { to: string[]; subject: string; text: string; html: string };
    assert.equal(payload.subject, "Your IdamBox LMS test link");
    assert.equal(payload.to.length, 1);
    const first = payload.text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
    assert.ok(payload.html.includes(`/exam/${first}`));
    assert.equal(posts[0].body.includes(KEY), false);
    assert.equal((await runtime.request("GET", "/session", first)).status, 200);

    // A provider failure returns 503 after commit: the new link is valid and the earlier unredeemed one is expired.
    providerStatus = 500;
    await assert.rejects(runtime.service.issueExamLink(runtime.host, assignment.documentId, 1), { status: 503 });
    assert.equal(posts.length, 2);
    const second = JSON.parse(posts[1].body).text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1] as string;
    assert.notEqual(second, first);
    assert.equal((await runtime.request("GET", "/session", second)).status, 200);
    assert.equal((await runtime.request("GET", "/session", first)).status, 404);

    // The trap still refuses any other destination.
    await assert.rejects(globalThis.fetch("https://example.test/elsewhere"), /LMS_TEST_NETWORK_FORBIDDEN/);
    assert.deepEqual(otherUrls, ["https://example.test/elsewhere"]);
    for (const line of output) for (const secret of [KEY, first, second]) assert.equal(line.includes(secret), false);
  } finally {
    process.stdout.write = write.out; process.stderr.write = write.err;
    globalThis.fetch = trap;
    for (const [name, value] of [["IDAMBOX_MAIL_PROVIDER", savedEnv.provider], ["IDAMBOX_MAIL_FROM", savedEnv.from], ["IDAMBOX_MAIL_API_KEY", savedEnv.key]] as const) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    await runtime.close();
  }
});

test("Admin placement send uses platform Resend wiring once and keeps stub contact unverified", { timeout: 300_000 }, async () => {
  let runtime: Awaited<ReturnType<typeof bootExamRuntime>> | undefined;
  let f: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  const previous = { provider: process.env.IDAMBOX_MAIL_PROVIDER, from: process.env.IDAMBOX_MAIL_FROM, key: process.env.IDAMBOX_MAIL_API_KEY };
  const trap = globalThis.fetch;
  try {
    runtime = await bootExamRuntime("admin_exam_mail");
    const { adminExamFixture } = await import("./helpers/lms-admin-exam-fixture");
    f = await adminExamFixture(runtime.host);
    const { assignment, lead } = await f.make(), actor = await f.actor(), body = f.input(assignment);
    const posts: string[] = [];
    Object.assign(process.env, { IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_FROM: "sender@example.test", IDAMBOX_MAIL_API_KEY: KEY });
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input instanceof Request ? input.url : input) !== RESEND_URL) return trap(input, init);
      posts.push(String(init?.body)); return new Response('{"id":"fixture-only"}', { status: 200 });
    }) as typeof fetch;
    const sent = await f.service.sendAdminPlacementLink(runtime.host, actor, assignment.documentId, body);
    assert.deepEqual(sent, { data: { assignmentId: assignment.documentId, delivery: "sent" } });
    assert.deepEqual(await f.service.sendAdminPlacementLink(runtime.host, actor, assignment.documentId, body), sent);
    assert.equal(posts.length, 1);
    const token = (JSON.parse(posts[0]) as { text: string }).text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
    assert.equal((await runtime.request("GET", "/session", token)).status, 200);
    assert.equal(JSON.stringify(sent).includes(token), false);
    assert.deepEqual((await f.read(lead.documentId)).pendingContacts, lead.pendingContacts);
    process.env.IDAMBOX_MAIL_PROVIDER = "stub";
    const other = await f.make();
    assert.equal((await f.service.sendAdminPlacementLink(runtime.host, actor, other.assignment.documentId, f.input(other.assignment))).data.delivery, "not-configured");
    assert.deepEqual((await f.read(other.lead.documentId)).pendingContacts, other.lead.pendingContacts);
    assert.equal(posts.length, 1);
  } finally {
    globalThis.fetch = trap;
    f?.restore(); await runtime?.close();
    for (const [key, value] of [["IDAMBOX_MAIL_PROVIDER", previous.provider], ["IDAMBOX_MAIL_FROM", previous.from], ["IDAMBOX_MAIL_API_KEY", previous.key]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
