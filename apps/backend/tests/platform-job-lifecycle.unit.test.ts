import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { Core } from "@strapi/strapi";
import { startJobWorker, stopJobWorker } from "../src/platform/jobs/lifecycle";
import type { JobRunResult } from "../src/platform/jobs/runner";

const env = { IDAMBOX_JOB_POLL_MS: "100", IDAMBOX_JOB_LEASE_MS: "1100", IDAMBOX_JOB_ATTEMPT_MS: "100" };
function fixture() {
  const logs: string[] = [];
  return { host: { log: { warn: (code: string) => logs.push(code) } } as unknown as Core.Strapi, logs };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test("stalled attempt drains within one lease, stays registered, and releases only after settlement", async () => {
  const { host, logs } = fixture();
  const entered = deferred<AbortSignal>();
  const stalled = deferred<JobRunResult>();
  let calls = 0;
  const runner = { runOne: async (signal?: AbortSignal) => {
    calls++; entered.resolve(signal!); return stalled.promise;
  } };
  const keepAlive = setInterval(() => {}, 1000);
  try {
    assert.equal(startJobWorker(host, env, { runner }), true);
    assert.equal(startJobWorker(host, env, { runner }), false);
    const signal = await entered.promise;
    await delay(150);
    assert.equal(calls, 1);
    const before = Date.now();
    await stopJobWorker(host);
    assert.ok(Date.now() - before < 1600);
    assert.equal(signal.aborted, true);
    assert.deepEqual(logs, ["JOB_SHUTDOWN_TIMEOUT"]);
    assert.equal(startJobWorker(host, env, { runner }), false);
    stalled.resolve({ status: "lost-authority" });
    await delay(0);
    assert.equal(startJobWorker(host, env, { runner: { runOne: async () => ({ status: "idle" }) } }), true);
    await stopJobWorker(host);
  } finally { stalled.resolve({ status: "idle" }); await stopJobWorker(host); clearInterval(keepAlive); }
});

for (const status of ["idle", "deferred", "exhausted", "completed"] as const) {
  test(`${status} waits a poll interval without overlap and stop cancels scheduling`, async () => {
    const { host } = fixture();
    const entered = deferred<void>();
    let calls = 0;
    const keepAlive = setInterval(() => {}, 1000);
    try {
      startJobWorker(host, env, { runner: { runOne: async () => { calls++; entered.resolve(); return { status }; } } });
      await entered.promise;
      await delay(30);
      assert.equal(calls, 1);
      await delay(110);
      assert.equal(calls, 2);
      await stopJobWorker(host);
      await delay(130);
      assert.equal(calls, 2);
      await stopJobWorker(host);
    } finally { await stopJobWorker(host); clearInterval(keepAlive); }
  });
}

test("rejections and throwing loggers never escape; logs use a fixed sanitized code", async () => {
  const { host, logs } = fixture();
  const entered = deferred<void>();
  const keepAlive = setInterval(() => {}, 1000);
  try {
    startJobWorker(host, env, { runner: { runOne: async () => {
      entered.resolve(); throw new Error("private-payload recipient token provider-body");
    } } });
    await entered.promise;
    await delay(0);
    await stopJobWorker(host);
    assert.deepEqual(logs, ["JOB_RUNNER_FAILED"]);
    startJobWorker(host, env, { runner: { runOne: () => { throw new Error("private-sync-body"); } } });
    await delay(130);
    await stopJobWorker(host);
    host.log.warn = () => { throw new Error("private-logger-body"); };
    assert.equal(startJobWorker(host, env, { runner: { runOne: async () => { throw new Error("private"); } } }), true);
    await delay(130);
    await stopJobWorker(host);
  } finally { await stopJobWorker(host); clearInterval(keepAlive); }
});

test("invalid configuration is refused before registration; stop before start is harmless", async () => {
  const { host } = fixture();
  await stopJobWorker(host);
  assert.throws(() => startJobWorker(host, { IDAMBOX_JOB_POLL_MS: "private" }), /^Error: JOB_CONFIG_INVALID$/);
  assert.equal(startJobWorker(host, env, { runner: { runOne: async () => ({ status: "idle" }) } }), true);
  await stopJobWorker(host);
});
