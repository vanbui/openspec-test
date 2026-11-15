import assert from "node:assert/strict";
import test from "node:test";

import { CsrmAiProviderError, requestJsonCompletion, type CsrmAiOperationConfig, type WritingCompletionOptions } from "../src/csrm/openai-compatible-client";

// An injected fetch: no socket, no external service. Each case scripts one provider response.
type Scripted = { status?: number; body?: unknown; raw?: string; headers?: Record<string, string>; chunks?: string[]; hang?: boolean };
type Seen = { url: string; headers: Headers; body: Record<string, unknown>; signal: AbortSignal | null | undefined };
const SECRET_ESSAY = "Learner essay text that must never be logged";
const SECRET_OUTPUT = "Provider output text that must never be logged";

async function withFetch<T>(script: Scripted | ((call: number) => Scripted), run: (seen: Seen[]) => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  const seen: Seen[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const current = typeof script === "function" ? script(seen.length) : script;
    seen.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")), signal: init?.signal });
    if (current.hang) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
      });
    }
    const headers = { "content-type": "application/json", ...(current.headers ?? {}) };
    if (current.chunks) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({ start(controller) { for (const chunk of current.chunks!) controller.enqueue(encoder.encode(chunk)); controller.close(); } });
      return new Response(stream, { status: current.status ?? 200, headers });
    }
    return new Response(current.raw ?? JSON.stringify(current.body), { status: current.status ?? 200, headers });
  }) as typeof fetch;
  try { return await run(seen); } finally { globalThis.fetch = original; }
}

/** Diagnostics would be on for CSRM (development runtime, transcripts enabled): the writing branch must still log nothing. */
async function withLogSpy<T>(run: (lines: string[]) => Promise<T>): Promise<T> {
  const original = globalThis.strapi;
  const env = { NODE_ENV: process.env.NODE_ENV, CSRM_ENVIRONMENT: process.env.CSRM_ENVIRONMENT };
  const lines: string[] = [];
  const sink = (...args: unknown[]) => { lines.push(args.map(String).join(" ")); };
  globalThis.strapi = { log: { info: sink, warn: sink, error: sink, debug: sink } } as never;
  process.env.NODE_ENV = "development"; process.env.CSRM_ENVIRONMENT = "development";
  try { return await run(lines); } finally {
    globalThis.strapi = original;
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
}

const config = (patch: Partial<CsrmAiOperationConfig> = {}): CsrmAiOperationConfig => ({
  baseURL: "https://writing.example.test/v1", apiKey: "test-key", model: "writer", maxOutputTokens: 2000, requestTimeoutMs: 20_000,
  structuredOutputMode: true, providerLabel: "openai-compatible", reasoningEffort: "", completionTranscriptDiagnostics: true, ...patch,
});
const writing = (patch: Partial<WritingCompletionOptions> = {}): WritingCompletionOptions => ({
  signal: new AbortController().signal, deadline: Date.now() + 30_000, temperature: 0.3, maxResponseBytes: 4096, ...patch,
});
const completion = (content: unknown, extra: { finish_reason?: string; refusal?: string | null } = {}) => ({
  id: "c1", object: "chat.completion", created: 0, model: "writer",
  choices: [{ index: 0, finish_reason: extra.finish_reason ?? "stop", message: { role: "assistant", content, refusal: extra.refusal ?? null } }],
});
const call = (options: WritingCompletionOptions = writing(), operation = config()) => requestJsonCompletion({
  config: operation, systemPrompt: "system", userPrompt: JSON.stringify({ studentWork: SECRET_ESSAY }),
  schemaName: "lms_writing_feedback", jsonSchema: { type: "object", additionalProperties: false }, writing: options,
});
async function failsWith(code: string, promise: Promise<unknown>) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof CsrmAiProviderError);
    assert.equal(error.code, code);
    assert.equal(error.diagnostic, undefined, "writing errors carry no diagnostic");
    for (const forbidden of [SECRET_ESSAY, SECRET_OUTPUT, "writing.example.test", "writer"]) assert.equal(error.message.includes(forbidden), false);
    return true;
  });
}

test("a writing call sends temperature and a strict schema, keeps authorization, and returns parsed JSON", async () => {
  await withLogSpy(async lines => withFetch({ body: completion(JSON.stringify({ feedback: SECRET_OUTPUT })) }, async seen => {
    assert.deepEqual(await call(), { feedback: SECRET_OUTPUT });
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.body.temperature, 0.3);
    assert.deepEqual(seen[0]!.body.response_format, { type: "json_schema", json_schema: { name: "lms_writing_feedback", strict: true, schema: { type: "object", additionalProperties: false } } });
    assert.equal("reasoning_effort" in seen[0]!.body, false);
    assert.equal(seen[0]!.headers.get("authorization"), "Bearer test-key");
    assert.ok(seen[0]!.signal, "the caller's signal reaches the transport");
    assert.deepEqual(lines, [], "no diagnostic sink is reached");
  }));
});

test("an unkeyed local service gets no authorization header", async () => {
  await withFetch({ body: completion("{\"feedback\":\"ok\"}") }, async seen => {
    await call(writing(), config({ apiKey: "", baseURL: "http://127.0.0.1:8000/v1" }));
    assert.equal(seen[0]!.headers.get("authorization"), null);
  });
});

test("refusal, truncation, empty and invalid content fail closed without logging", async () => {
  await withLogSpy(async lines => {
    const cases: [string, unknown][] = [
      ["refusal with content", completion(JSON.stringify({ feedback: SECRET_OUTPUT }), { refusal: "I cannot help with that." })],
      ["truncated but parseable", completion(JSON.stringify({ feedback: SECRET_OUTPUT }), { finish_reason: "length" })],
      ["content filter", completion(JSON.stringify({ feedback: SECRET_OUTPUT }), { finish_reason: "content_filter" })],
      ["empty content", completion("   ")],
      ["null content", completion(null)],
      ["invalid JSON", completion(`{"feedback": "${SECRET_OUTPUT}"`)],
      ["no choices", { ...completion("{}"), choices: [] }],
    ];
    for (const [name, body] of cases) await withFetch({ body }, async () => failsWith("PROVIDER_OUTPUT_INVALID", call()).catch(error => { throw new Error(`${name}: ${String(error)}`); }));
    assert.deepEqual(lines, []);
  });
});

test("provider statuses map to sanitized codes with exactly one request (no hidden retries)", async () => {
  await withLogSpy(async lines => {
    for (const [status, code] of [[401, "PROVIDER_AUTH_ERROR"], [403, "PROVIDER_AUTH_ERROR"], [429, "PROVIDER_RATE_LIMITED"], [500, "PROVIDER_OUTPUT_INVALID"], [503, "PROVIDER_OUTPUT_INVALID"], [400, "PROVIDER_OUTPUT_INVALID"]] as const) {
      await withFetch({ status, raw: JSON.stringify({ error: { message: SECRET_OUTPUT } }) }, async seen => {
        await failsWith(code, call());
        assert.equal(seen.length, 1, `status ${status}`);
      });
    }
    assert.deepEqual(lines, []);
  });
});

test("an oversized response is refused by declared length or while streaming", async () => {
  const big = JSON.stringify(completion(JSON.stringify({ feedback: "x".repeat(5000) })));
  await withFetch({ raw: big, headers: { "content-length": String(Buffer.byteLength(big)) } }, async () => failsWith("PROVIDER_OUTPUT_INVALID", call()));
  // No declared length: the counting stream stops at the bound.
  const half = Math.floor(big.length / 2);
  await withFetch({ chunks: [big.slice(0, half), big.slice(half)] }, async () => failsWith("PROVIDER_OUTPUT_INVALID", call()));
  // Within the bound, chunked delivery still parses.
  const small = JSON.stringify(completion("{\"feedback\":\"ok\"}"));
  await withFetch({ chunks: [small.slice(0, 10), small.slice(10)] }, async () => assert.deepEqual(await call(), { feedback: "ok" }));
});

test("caller cancellation and an exhausted deadline fail as timeouts", async () => {
  const controller = new AbortController();
  await withFetch({ hang: true }, async seen => {
    const pending = call(writing({ signal: controller.signal }));
    await new Promise(resolve => setTimeout(resolve, 20));
    controller.abort();
    await failsWith("PROVIDER_TIMEOUT", pending);
    assert.equal(seen.length, 1);
  });
  await withFetch({ body: completion("{}") }, async seen => {
    await failsWith("PROVIDER_TIMEOUT", call(writing({ deadline: Date.now() + 4_000 })));
    const aborted = new AbortController(); aborted.abort();
    await failsWith("PROVIDER_TIMEOUT", call(writing({ signal: aborted.signal })));
    assert.equal(seen.length, 0, "no request is sent without budget");
  });
  // The request timeout is bounded by the remaining deadline minus the settlement allowance.
  await withFetch({ hang: true }, async () => {
    const started = Date.now();
    await failsWith("PROVIDER_TIMEOUT", call(writing({ deadline: Date.now() + 5_150 })));
    assert.ok(Date.now() - started < 2_000);
  });
});

test("calls without writing options keep the existing CSRM request shape and diagnostics", async () => {
  await withLogSpy(async lines => withFetch({ body: completion("{\"ok\":true}") }, async seen => {
    const result = await requestJsonCompletion({ config: config({ reasoningEffort: "low" }), systemPrompt: "s", userPrompt: "u", schemaName: "csrm", jsonSchema: { type: "object" } });
    assert.deepEqual(result, { ok: true });
    assert.equal("temperature" in seen[0]!.body, false);
    assert.equal(seen[0]!.body.reasoning_effort, "low");
    assert.equal(seen[0]!.body.max_tokens, 2000);
    assert.ok(lines.some(line => line.includes("csrm.ai.completion.prompt")), "CSRM diagnostics still fire when enabled in development");
  }));
  // CSRM keeps accepting a non-stop finish exactly as before.
  await withFetch({ body: completion("{\"ok\":true}", { finish_reason: "length" }) }, async () => {
    const original = globalThis.strapi;
    globalThis.strapi = { log: { info: () => undefined } } as never;
    try {
      assert.deepEqual(await requestJsonCompletion({ config: config({ completionTranscriptDiagnostics: false }), systemPrompt: "s", userPrompt: "u", schemaName: "csrm", jsonSchema: {} }), { ok: true });
    } finally { globalThis.strapi = original; }
  });
});
