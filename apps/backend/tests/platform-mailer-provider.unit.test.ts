import assert from "node:assert/strict";
import test from "node:test";
import { createResendTransport, MAIL_RESPONSE_LIMIT_BYTES, MAIL_TIMEOUT_MS, type MailHttp } from "../src/platform/mailer/resend-transport";
import { createMailer, stubEmailTransport } from "../src/platform/mailer/service";
import { fetchMailHttp } from "../src/platform/mailer/fetch-http";
import type { ResolvedEmailMessage } from "../src/platform/mailer/contracts";

const message: ResolvedEmailMessage = { from: "sender@example.test", to: "reader@example.test", subject: "Hello", html: "<p>Hello</p>", text: "Hello" };
const environment = { NODE_ENV: "production", IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_FROM: message.from, IDAMBOX_MAIL_API_KEY: "fixture-key" };
const secret = "fixture-key reader@example.test private-provider-body";

function response(body = '{"id":"fixture-id"}', status = 200) {
  let reads = 0, cancelled = 0, released = 0;
  const chunks = [Buffer.from(body, "utf8")];
  return {
    status, body: { getReader: () => ({
      async read() { reads++; const value = chunks.shift(); return value === undefined ? { done: true } : { done: false, value }; },
      async cancel() { cancelled++; }, releaseLock() { released++; },
    }) },
    stats: () => ({ reads, cancelled, released }),
  };
}

test("compatible request serializes only supported fields through explicit HTTP and never retries", async () => {
  const requests: { url: string; init: Parameters<MailHttp>[1] }[] = [];
  const http: MailHttp = async (url, init) => { requests.push({ url, init }); return response(); };
  const transport = createResendTransport({ apiKey: "fixture-key", http });
  assert.equal(requests.length, 0);
  const mailer = createMailer({ environment, transport });
  assert.deepEqual(await mailer.send(message, { application: "lms" }), { ok: true, provider: "resend", statusCode: 200 });
  assert.equal(requests.length, 1);
  const { url, init } = requests[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "error");
  assert.deepEqual(init.headers, { Authorization: "Bearer fixture-key", "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(init.body), { ...message, to: [message.to] });
  assert.equal(init.signal.aborted, false);
  assert.deepEqual(await mailer.send(message), { ok: true, provider: "resend", statusCode: 200 });
  assert.equal(requests.length, 2);
});

test("missing configuration and invalid messages make zero HTTP calls", async () => {
  let calls = 0;
  const http: MailHttp = async () => { calls++; return response(); };
  for (const apiKey of [undefined, "", "  ", "fixture\r\nkey"]) {
    assert.deepEqual(await createResendTransport({ apiKey, http }).send(message),
      { ok: false, provider: "resend", errorName: "MAIL_NOT_CONFIGURED" });
  }
  const transport = createResendTransport({ apiKey: "fixture-key", http });
  for (const value of [{ ...message, to: "bad" }, { ...message, subject: "Hello\nBcc: bad" },
    { ...message, text: "a".repeat(1_048_577) }]) {
    assert.deepEqual(await transport.send(value), { ok: false, provider: "resend", errorName: "MAIL_INVALID_MESSAGE" });
  }
  // Resend without a usable key or sender is unconfigured before any HTTP, even with the default fetch adapter.
  for (const broken of [{ ...environment, IDAMBOX_MAIL_API_KEY: "" }, { ...environment, IDAMBOX_MAIL_API_KEY: "test-only\nkey" }, { ...environment, IDAMBOX_MAIL_FROM: undefined }]) {
    assert.deepEqual(await createMailer({ environment: broken, http }).send({ ...message, from: undefined }),
      { ok: false, provider: "resend", errorName: "MAIL_NOT_CONFIGURED" });
  }
  assert.deepEqual(await createMailer({ environment: { ...environment, IDAMBOX_MAIL_API_KEY: "" }, transport }).send(message),
    { ok: false, provider: "resend", errorName: "MAIL_NOT_CONFIGURED" });
  assert.equal(calls, 0);
});

test("HTTP rejection and invalid statuses return sanitized failures without reading provider errors", async () => {
  for (const status of [301, 400, 401, 422, 429, 500, 503, NaN, 99, 600, 200.5]) {
    let calls = 0;
    const reply = response(secret, status);
    const result = await createResendTransport({ apiKey: "fixture-key", http: async () => { calls++; return reply; } }).send(message);
    const valid = Number.isInteger(status) && status >= 100 && status <= 599;
    assert.deepEqual(result, { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", ...(valid ? { statusCode: status } : {}) });
    assert.deepEqual(reply.stats(), { reads: 0, cancelled: 1, released: 1 });
    assert.equal(calls, 1);
    assert.doesNotMatch(JSON.stringify(result), /fixture|@|private-provider-body/);
  }
});

test("success requires a nonempty id in bounded JSON; malformed and missing bodies fail closed", async () => {
  for (const body of ["", secret, "{", "null", "[]", "{}", '{"id":42}', '{"id":" "}', '{"error":"private-provider-body"}']) {
    const result = await createResendTransport({ apiKey: "fixture-key", http: async () => response(body) }).send(message);
    assert.deepEqual(result, { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", statusCode: 200 });
  }
  assert.deepEqual(await createResendTransport({ apiKey: "fixture-key", http: async () => ({ status: 204, body: null }) }).send(message),
    { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", statusCode: 204 });
  assert.deepEqual(await createResendTransport({ apiKey: "fixture-key", http: async () => response('{"id":"fixture","private":"private-provider-body"}', 202) }).send(message),
    { ok: true, provider: "resend", statusCode: 202 });
});

test("response cap counts UTF-8 bytes and cancels overflow without further reads", async () => {
  const prefix = '{"id":"é"}';
  const exact = prefix + " ".repeat(MAIL_RESPONSE_LIMIT_BYTES - Buffer.byteLength(prefix));
  assert.equal(Buffer.byteLength(exact), 65_536);
  const accepted = response(exact);
  assert.deepEqual(await createResendTransport({ apiKey: "fixture-key", http: async () => accepted }).send(message),
    { ok: true, provider: "resend", statusCode: 200 });
  assert.deepEqual(accepted.stats(), { reads: 2, cancelled: 0, released: 1 });
  const overflow = response(exact + " ");
  assert.deepEqual(await createResendTransport({ apiKey: "fixture-key", http: async () => overflow }).send(message),
    { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", statusCode: 200 });
  assert.deepEqual(overflow.stats(), { reads: 1, cancelled: 1, released: 1 });
});

test("multi-chunk responses enforce the cumulative byte cap and parse across chunk boundaries", async () => {
  for (const overflow of [false, true]) {
    const chunks = overflow ? [Buffer.alloc(32_768, 32), Buffer.alloc(32_769, 32)]
      : [Buffer.from('{"i'), Buffer.from('d":"ok"}')];
    let cancelled = false;
    const http: MailHttp = async () => ({ status: 200, body: { getReader: () => ({
      async read() { const value = chunks.shift(); return value ? { done: false, value } : { done: true }; },
      async cancel() { cancelled = true; }, releaseLock() {},
    }) } });
    const result = await createResendTransport({ apiKey: "fixture-key", http }).send(message);
    assert.equal(result.ok, !overflow);
    assert.equal(cancelled, overflow);
  }
});

test("network and reader exceptions are sanitized and cleanup cannot replace the result", async () => {
  const clients: MailHttp[] = [
    async () => { throw new Error(secret); },
    async () => ({ status: 200, body: { getReader: () => ({
      async read() { throw new Error(secret); }, async cancel() { throw new Error(secret); }, releaseLock() { throw new Error(secret); },
    }) } }),
  ];
  for (const [index, http] of clients.entries()) {
    let calls = 0;
    const result = await createResendTransport({ apiKey: "fixture-key", http: async (...args) => { calls++; return http(...args); } }).send(message);
    assert.deepEqual(result, { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", ...(index ? { statusCode: 200 } : {}) });
    assert.equal(calls, 1);
    assert.doesNotMatch(JSON.stringify(result), /fixture|@|private-provider-body/);
  }
});

test("fixed deadline bounds an HTTP client that ignores abort", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal: AbortSignal | undefined;
  let calls = 0, settled = false;
  const http: MailHttp = async (_url, init) => { calls++; signal = init.signal; return new Promise(() => undefined); };
  const pending = createResendTransport({ apiKey: "fixture-key", http }).send(message).then((result) => { settled = true; return result; });
  assert.equal(MAIL_TIMEOUT_MS, 10_000);
  t.mock.timers.tick(9_999);
  await Promise.resolve();
  assert.equal(settled, false);
  t.mock.timers.tick(1);
  assert.deepEqual(await pending, { ok: false, provider: "resend", errorName: "MAIL_TIMEOUT" });
  assert.equal(signal?.aborted, true);
  assert.equal(calls, 1);
});

test("deadline includes stalled body reads and does not wait for cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal: AbortSignal | undefined;
  let reading = false, cancelled = false;
  const http: MailHttp = async (_url, init) => {
    signal = init.signal;
    return { status: 200, body: { getReader: () => ({
      async read() { reading = true; return new Promise(() => undefined); },
      async cancel() { cancelled = true; return new Promise(() => undefined); }, releaseLock() {},
    }) } };
  };
  const pending = createResendTransport({ apiKey: "fixture-key", http }).send(message);
  await Promise.resolve();
  assert.equal(reading, true);
  t.mock.timers.tick(MAIL_TIMEOUT_MS);
  assert.deepEqual(await pending, { ok: false, provider: "resend", errorName: "MAIL_TIMEOUT", statusCode: 200 });
  assert.equal(cancelled, true);
  assert.equal(signal?.aborted, true);
});

test("concurrent calls capture sender and recipient independently before awaiting HTTP", async () => {
  const requests: Parameters<MailHttp>[1][] = [];
  const finish: (() => void)[] = [];
  const http: MailHttp = async (_url, init) => {
    requests.push(init);
    await new Promise<void>((resolve) => finish.push(resolve));
    return response();
  };
  const transport = createResendTransport({ apiKey: "fixture-key", http });
  const first = { ...message, to: "first@example.test", from: "first-sender@example.test" };
  const pending = transport.send(first, { application: "lms" });
  first.to = "mutated@example.test";
  const second = transport.send({ ...message, to: "second@example.test", from: "second-sender@example.test" }, { application: "csrm" });
  finish[1]();
  finish[0]();
  assert.equal((await Promise.all([pending, second])).every((result) => result.ok), true);
  assert.deepEqual(requests.map((request) => JSON.parse(request.body)), [
    { ...message, to: ["first@example.test"], from: "first-sender@example.test" },
    { ...message, to: ["second@example.test"], from: "second-sender@example.test" },
  ]);
  assert.notEqual(requests[0].signal, requests[1].signal);
});

test("createMailer composes the Resend transport over injected HTTP, and creation never calls HTTP", async () => {
  const requests: Parameters<MailHttp>[] = [];
  const http: MailHttp = async (...args) => { requests.push(args); return response(); };
  const mailer = createMailer({ environment, http });
  for (const provider of ["stub", "resend", "unconfigured"]) createMailer({ environment: { ...environment, IDAMBOX_MAIL_PROVIDER: provider }, http });
  assert.equal(requests.length, 0);
  const result = await mailer.send(message, { application: "lms" });
  assert.deepEqual(result, { ok: true, provider: "resend", statusCode: 200 });
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], "https://api.resend.com/emails");
  assert.equal(requests[0][1].headers.Authorization, "Bearer fixture-key");
  assert.equal(JSON.stringify(result).includes("fixture-key"), false);
});

test("without injected HTTP the Resend transport uses the runtime fetch looked up at call time", async () => {
  const original = globalThis.fetch;
  const seen: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), init: init ?? {} });
    return new Response('{"id":"fixture-id"}', { status: 200 });
  }) as typeof fetch;
  try {
    assert.deepEqual(await createMailer({ environment }).send(message), { ok: true, provider: "resend", statusCode: 200 });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, "https://api.resend.com/emails");
    assert.equal(seen[0].init.redirect, "error");
    assert.ok(seen[0].init.signal instanceof AbortSignal);
    assert.equal(seen[0].init.method, "POST");
  } finally { globalThis.fetch = original; }
  assert.equal(globalThis.fetch, original);
  assert.equal(typeof fetchMailHttp, "function");
});

test("stub, unconfigured and explicit transports behave as before; failures never echo private values", async () => {
  let calls = 0;
  const http: MailHttp = async () => { calls++; return response(); };
  assert.deepEqual(await createMailer({ environment: { NODE_ENV: "test" }, http }).send(message), { ok: true, provider: "stub" });
  assert.deepEqual(await createMailer({ environment: { NODE_ENV: "production" }, http }).send(message), { ok: false, provider: "unconfigured", errorName: "MAIL_NOT_CONFIGURED" });
  assert.deepEqual(await createMailer({ environment: { ...environment, IDAMBOX_MAIL_PROVIDER: "stub" }, http }).send(message), { ok: true, provider: "stub" });
  const explicit = { name: "resend" as const, async send() { return { ok: true, provider: "resend" as const, statusCode: 202 }; } };
  assert.deepEqual(await createMailer({ environment, transport: explicit, http }).send(message), { ok: true, provider: "resend", statusCode: 202 });
  assert.equal(calls, 0);
  assert.equal(stubEmailTransport.name, "stub");
  const failing: MailHttp = async () => response("private-provider-body", 500);
  const failed = await createMailer({ environment, http: failing }).send(message);
  assert.equal(failed.ok, false);
  for (const value of secret.split(" ").concat([message.subject, message.text])) assert.equal(JSON.stringify(failed).includes(value), false);
});
