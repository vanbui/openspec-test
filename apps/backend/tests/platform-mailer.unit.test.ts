import assert from "node:assert/strict";
import test from "node:test";
import { createMailer } from "../src/platform/mailer/service";
import { readMailConfig, type MailEnvironment } from "../src/platform/mailer/config";
import type { EmailContext, EmailMessage, EmailResult, EmailTransport, ResolvedEmailMessage } from "../src/platform/mailer/contracts";

const message: EmailMessage = { to: "reader@example.test", subject: "Welcome", html: "<p>Hello</p>", text: "Hello" };
const environment = { NODE_ENV: "test", IDAMBOX_MAIL_FROM: "Platform <sender@example.test>" };

test("composed mail resolves its sender through the injected stub and reports simulation", async () => {
  const sent: EmailMessage[] = [];
  const transport: EmailTransport = { name: "stub", async send(value) {
    sent.push(value);
    return { ok: true, provider: "stub" };
  } };
  const mailer = createMailer({ environment, transport });
  assert.deepEqual(await mailer.send(message, { application: "lms" }), { ok: true, provider: "stub" });
  assert.deepEqual(sent, [{ ...message, from: "Platform <sender@example.test>" }]);
  assert.equal(Object.isFrozen(sent[0]), true);
  assert.equal(message.from, undefined);
  assert.deepEqual(await createMailer({ environment }).send(message), { ok: true, provider: "stub" });
});

test("only development and test default to stub; explicit configuration is nonfatal and uses approved keys", async () => {
  for (const NODE_ENV of ["development", "test"]) {
    assert.equal(readMailConfig({ NODE_ENV }).provider, "stub");
  }
  for (const NODE_ENV of [undefined, "production", "staging"]) {
    assert.deepEqual(readMailConfig({ NODE_ENV }), { provider: "unconfigured", errorName: "MAIL_NOT_CONFIGURED" });
  }
  assert.deepEqual(await createMailer({ environment: { ...environment, NODE_ENV: "production", IDAMBOX_MAIL_PROVIDER: "stub" } }).send(message),
    { ok: true, provider: "stub" });
  assert.deepEqual(await createMailer({ environment: { NODE_ENV: "test", EMAIL_FROM: "legacy@example.test" } }).send(message),
    { ok: false, provider: "stub", errorName: "MAIL_NOT_CONFIGURED" });
});

test("missing or invalid configuration never reaches a transport or reports success", async () => {
  let calls = 0;
  const transport: EmailTransport = { name: "resend", async send() { calls++; return { ok: true, provider: "resend" }; } };
  const real = { NODE_ENV: "production", IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_FROM: "sender@example.test", IDAMBOX_MAIL_API_KEY: "fixture-key" };
  const invalid: MailEnvironment[] = [
    { ...real, IDAMBOX_MAIL_PROVIDER: undefined }, { ...real, IDAMBOX_MAIL_PROVIDER: "unknown-private-value" },
    { ...real, IDAMBOX_MAIL_PROVIDER: "" }, { ...real, IDAMBOX_MAIL_API_KEY: undefined },
    { ...real, IDAMBOX_MAIL_API_KEY: "   " }, { ...real, IDAMBOX_MAIL_API_KEY: "fixture\r\nkey" },
    { ...real, IDAMBOX_MAIL_FROM: undefined }, { ...real, IDAMBOX_MAIL_FROM: "bad-address" },
    { ...real, IDAMBOX_MAIL_FROM: "sender@example.test\r\nBcc: other@example.test" },
  ];
  for (const config of invalid) {
    const result = await createMailer({ environment: config, transport }).send(message);
    assert.equal(result.ok, false);
    assert.equal(result.errorName, "MAIL_NOT_CONFIGURED");
    assert.doesNotMatch(JSON.stringify(result), /fixture|private-value|@|Bcc/);
  }
  assert.equal(calls, 0);
  // A complete Resend configuration now composes the Resend transport (08-13); prove it with an HTTP double only.
  let posts = 0;
  const http = async () => { posts++; return { status: 200, body: { getReader: () => { let sent = false; return {
    async read() { if (sent) return { done: true }; sent = true; return { done: false, value: new TextEncoder().encode('{"id":"fixture"}') }; },
    async cancel() {}, releaseLock() {} }; } } }; };
  assert.deepEqual(await createMailer({ environment: real, http }).send(message), { ok: true, provider: "resend", statusCode: 200 });
  assert.equal(posts, 1);
  assert.deepEqual(await createMailer({ environment }).send(message), { ok: true, provider: "stub" });
  assert.deepEqual(await createMailer({ environment, transport }).send(message),
    { ok: false, provider: "stub", errorName: "MAIL_NOT_CONFIGURED" });
});

test("invalid addresses, injected headers and malformed runtime messages are refused before transport", async () => {
  let calls = 0;
  const transport: EmailTransport = { name: "stub", async send() { calls++; return { ok: true, provider: "stub" }; } };
  const mailer = createMailer({ environment, transport });
  const invalid: unknown[] = [null, undefined, {}, { ...message, to: 42 }, { ...message, html: null }, { ...message, text: undefined },
    { ...message, subject: null }];
  for (const address of ["", "broken", "a@@example.test", ".a@example.test", "a..b@example.test", "a.@example.test",
    "a@-example.test", "a@example..test", "a@example.test,b@example.test", "a@example.test\n", "a@example.test\r",
    "a@example.test\0", "a b@example.test", `${"a".repeat(65)}@example.test`, "a@例子.test"]) {
    invalid.push({ ...message, to: address }, { ...message, from: address });
  }
  for (const subject of ["Hello\rBcc: other@example.test", "Hello\nBcc: other@example.test", "Hello\0", "é".repeat(500)]) {
    invalid.push({ ...message, subject });
  }
  for (const value of invalid) {
    assert.deepEqual(await mailer.send(value as EmailMessage), { ok: false, provider: "stub", errorName: "MAIL_INVALID_MESSAGE" });
  }
  assert.equal(calls, 0);
});

test("UTF-8 recipient, sender, subject and combined body limits accept exact boundaries and reject overflow", async () => {
  let calls = 0;
  const transport: EmailTransport = { name: "stub", async send() { calls++; return { ok: true, provider: "stub" }; } };
  const mailer = createMailer({ environment, transport });
  const mailbox = `${"é".repeat(152)} <a@example.test>`;
  assert.equal(Buffer.byteLength(mailbox, "utf8"), 321);
  const exactMailbox = `${"é".repeat(151)}x <a@example.test>`;
  assert.equal(Buffer.byteLength(exactMailbox, "utf8"), 320);
  assert.deepEqual(await mailer.send({ ...message, to: exactMailbox, from: exactMailbox, subject: "é".repeat(499),
    html: "é".repeat(524_287), text: "ab" }), { ok: true, provider: "stub" });
  for (const value of [{ ...message, to: mailbox }, { ...message, from: mailbox },
    { ...message, subject: "é".repeat(499) + "a" },
    { ...message, html: "é".repeat(524_287), text: "abc" },
    { ...message, html: "a".repeat(1_048_577), text: "" },
    { ...message, html: "", text: "a".repeat(1_048_577) }]) {
    assert.deepEqual(await mailer.send(value), { ok: false, provider: "stub", errorName: "MAIL_INVALID_MESSAGE" });
  }
  assert.equal(calls, 1);
});

test("concurrent sends retain immutable sender, recipient and consumer application context", async () => {
  const sent: { message: ResolvedEmailMessage; context?: EmailContext }[] = [];
  const transport: EmailTransport = { name: "stub", async send(value, context) {
    await Promise.resolve();
    sent.push({ message: value, context });
    return { ok: true, provider: "stub" };
  } };
  const mutableEnvironment = { ...environment };
  const mailer = createMailer({ environment: mutableEnvironment, transport });
  mutableEnvironment.IDAMBOX_MAIL_FROM = "changed@example.test";
  const first = { ...message, to: "first@example.test", from: "first-sender@example.test" };
  const context: { application: "lms" | "csrm" } = { application: "lms" };
  const pending = mailer.send(first, context);
  first.to = "mutated@example.test";
  context.application = "csrm";
  const results = await Promise.all([pending, mailer.send({ ...message, to: "second@example.test" }, { application: "csrm" })]);
  assert.equal(results.every((result) => result.ok && result.provider === "stub"), true);
  assert.deepEqual(sent, [
    { message: { ...message, to: "first@example.test", from: "first-sender@example.test" }, context: { application: "lms" } },
    { message: { ...message, to: "second@example.test", from: "Platform <sender@example.test>" }, context: { application: "csrm" } },
  ]);
  assert.equal(sent.every((entry) => Object.isFrozen(entry.message) && Object.isFrozen(entry.context)), true);
  assert.deepEqual(await createMailer({ environment: { NODE_ENV: "test" } }).send({ ...message, from: "override@example.test" }),
    { ok: true, provider: "stub" });
});

test("injected real transport results are closed, sanitized and never retried", async () => {
  const real = { ...environment, IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_API_KEY: "fixture-key" };
  let calls = 0;
  let outcome: unknown = { ok: true, provider: "resend", statusCode: 202, body: "private-body", apiKey: "fixture-key" };
  const transport: EmailTransport = { name: "resend", async send() { calls++; return outcome as EmailResult; } };
  const mailer = createMailer({ environment: real, transport });
  assert.deepEqual(await mailer.send(message), { ok: true, provider: "resend", statusCode: 202 });
  outcome = { ok: false, provider: "resend", errorName: "MAIL_TIMEOUT", statusCode: 504 };
  assert.deepEqual(await mailer.send(message), { ok: false, provider: "resend", errorName: "MAIL_TIMEOUT", statusCode: 504 });
  outcome = { ok: false, provider: "resend", errorName: "reader@example.test private-body fixture-key", statusCode: 429 };
  assert.deepEqual(await mailer.send(message), { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED", statusCode: 429 });
  const malformed: unknown[] = [null, {}, { ok: "yes", provider: "resend" }, { ok: true, provider: "stub" },
    { ok: true, provider: "reader@example.test" }, { ok: true, provider: "resend", statusCode: 500 },
    { ok: true, provider: "resend", errorName: "MAIL_PROVIDER_FAILED" },
    ...[NaN, Infinity, 99, 600, 200.5, "202"].map((statusCode) => ({ ok: false, provider: "resend", statusCode }))];
  for (const value of malformed) {
    outcome = value;
    assert.deepEqual(await mailer.send(message), { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED" });
  }
  assert.equal(calls, 3 + malformed.length);
  let throws = 0;
  const throwing: EmailTransport = { name: "resend", async send() { throws++; throw new Error("reader@example.test private-body fixture-key"); } };
  assert.deepEqual(await createMailer({ environment: real, transport: throwing }).send(message),
    { ok: false, provider: "resend", errorName: "MAIL_PROVIDER_FAILED" });
  assert.equal(throws, 1);
});
