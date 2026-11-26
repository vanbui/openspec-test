import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { openPrivateLocalStream } from "../src/platform/files/private-local-provider";
import { openSignedRangeStream } from "../src/platform/files/send-stored-file";

/* Quick task 261119-cxl (D-02): streaming reads for the LMS video upload, local and through a signed S3 URL. */

const BYTES = Buffer.from(Array.from({ length: 20 }, (_, index) => 97 + index));
const SIGNED = "https://bucket.s3.example/object?X-Amz-Signature=abc";

/** A body that counts pulls and cancellation, delivered in 4-byte pieces. */
function countedBody(bytes: Buffer) {
  const counters = { pulls: 0, cancelled: false };
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      counters.pulls++;
      if (offset >= bytes.length) { controller.close(); return; }
      controller.enqueue(new Uint8Array(bytes.subarray(offset, offset + 4)));
      offset += 4;
    },
    cancel() { counters.cancelled = true; },
  }, { highWaterMark: 0 });
  return { stream, counters };
}

function fakeHttp(status: number, headers: Record<string, string>, bytes = BYTES) {
  const calls: { url: string; headers: Record<string, string>; redirect: string }[] = [];
  const body = countedBody(bytes);
  const http = async (url: URL, init: { headers: Record<string, string>; redirect: "error" }) => {
    calls.push({ url: String(url), headers: init.headers, redirect: init.redirect });
    return new Response(body.stream, { status, headers });
  };
  return { http, calls, counters: body.counters };
}

const read = async (body: AsyncIterable<Uint8Array>) => {
  const chunks: Buffer[] = [];
  for await (const chunk of body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
};

test("a 206 range is parsed, the request asks for the range without redirects, and the body is consumed lazily", async () => {
  const fake = fakeHttp(206, { "content-range": "bytes 8-19/20" }, BYTES.subarray(8));
  const opened = await openSignedRangeStream({ url: SIGNED, start: 8, maxBytes: 20, http: fake.http });
  assert.equal(opened.size, 20);
  assert.deepEqual(fake.calls, [{ url: SIGNED, headers: { range: "bytes=8-" }, redirect: "error" }]);
  assert.equal(fake.counters.pulls, 0, "nothing is read before the caller consumes the body");
  assert.deepEqual(await read(opened.body), BYTES.subarray(8));
  assert.ok(fake.counters.pulls >= 3);
});

test("a 200 is accepted only from offset 0 with a bounded length", async () => {
  const whole = fakeHttp(200, { "content-length": "20" });
  const opened = await openSignedRangeStream({ url: SIGNED, start: 0, maxBytes: 20, http: whole.http });
  assert.equal(opened.size, 20);
  assert.deepEqual(await read(opened.body), BYTES);
  const ignoredRange = fakeHttp(200, { "content-length": "20" });
  await assert.rejects(openSignedRangeStream({ url: SIGNED, start: 8, maxBytes: 20, http: ignoredRange.http }),
    (error: Error) => error.message === "STORAGE_READ_FAILED");
  assert.equal(ignoredRange.counters.cancelled, true, "a refused body is cancelled");
  const unbounded = fakeHttp(200, {});
  await assert.rejects(openSignedRangeStream({ url: SIGNED, start: 0, maxBytes: 20, http: unbounded.http }),
    (error: Error) => error.message === "STORAGE_READ_FAILED");
});

test("an oversize total, a mismatched range start, an error status, an http URL and an unsigned URL are refused", async () => {
  const cases: [string, number, Record<string, string>, number, string][] = [
    [SIGNED, 206, { "content-range": "bytes 0-20/21" }, 0, "STORAGE_READ_FAILED"],
    [SIGNED, 206, { "content-range": "bytes 4-19/20" }, 8, "STORAGE_READ_FAILED"],
    [SIGNED, 206, { "content-range": "bytes */20" }, 8, "STORAGE_READ_FAILED"],
    [SIGNED, 403, {}, 0, "STORAGE_READ_FAILED"],
    ["http://bucket.s3.example/object?X-Amz-Signature=abc", 206, { "content-range": "bytes 0-19/20" }, 0, "STORAGE_URL_INSECURE"],
    ["https://bucket.s3.example/object", 206, { "content-range": "bytes 0-19/20" }, 0, "STORAGE_URL_UNSIGNED"],
  ];
  for (const [url, status, headers, start, code] of cases) {
    const fake = fakeHttp(status, headers);
    await assert.rejects(openSignedRangeStream({ url, start, maxBytes: 20, http: fake.http }),
      (error: Error) => error.message === code && !error.message.includes("bucket"), `${status} ${JSON.stringify(headers)}`);
    if (code !== "STORAGE_READ_FAILED") assert.equal(fake.calls.length, 0, "no request leaves for a refused URL");
  }
  await assert.rejects(openSignedRangeStream({ url: SIGNED, start: 0, maxBytes: 20, http: async () => { throw new Error(`network ${SIGNED}`); } }),
    (error: Error) => error.message === "STORAGE_READ_FAILED");
});

test("openPrivateLocalStream honours the start offset and reports a missing file with a closed code", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "platform-storage-stream-"));
  try {
    await writeFile(path.join(directory, "clip_0a1b2c3d4e.mp4"), BYTES);
    const opened = await openPrivateLocalStream(directory, { hash: "clip_0a1b2c3d4e", ext: ".mp4" }, { start: 5, maxBytes: 100 });
    assert.equal(opened.size, 20);
    assert.deepEqual(await read(opened.body), BYTES.subarray(5));
    const end = await openPrivateLocalStream(directory, { hash: "clip_0a1b2c3d4e", ext: ".mp4" }, { start: 20, maxBytes: 100 });
    assert.deepEqual(await read(end.body), Buffer.alloc(0));
    await assert.rejects(openPrivateLocalStream(directory, { hash: "missing_0a1b2c3d4e", ext: ".mp4" }, { start: 0, maxBytes: 100 }),
      (error: Error) => error.message === "STORAGE_FILE_MISSING" && !error.message.includes(directory));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
