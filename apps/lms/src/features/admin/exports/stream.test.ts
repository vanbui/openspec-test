// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { cancelledExport, collectExportBytes, interruptedExport, validateExportStream } from './stream';

describe('export byte validation', () => {
  it.each([false, true])('checks the byte cap independently of optional length (%s)', async declared => {
    const cancel = vi.fn(); let index = 0;
    const source = new ReadableStream<Uint8Array>({ pull(c) { c.enqueue(new Uint8Array(index++ === 0 ? [1, 2] : [3])); }, cancel }, { highWaterMark: 0 });
    await expect(collectExportBytes(validateExportStream(source, { byteCap: 2, ...(declared ? { contentLength: 3 } : {}) }))).rejects.toBe(interruptedExport);
    expect(cancel).toHaveBeenCalledOnce();
  });
  it('delivers several delayed chunks on demand and waits for checked EOF', async () => {
    let release = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    let pulls = 0;
    const source = new ReadableStream<Uint8Array>({
      async pull(controller) {
        pulls++;
        if (pulls === 1) controller.enqueue(new Uint8Array([1, 2]));
        else if (pulls === 2) { await gate; controller.enqueue(new Uint8Array([3])); }
        else if (pulls === 3) controller.enqueue(new Uint8Array([4, 5]));
        else controller.close();
      },
    }, { highWaterMark: 0 });
    const reader = validateExportStream(source, { contentLength: 5 }).getReader();
    expect(pulls).toBe(0);
    expect((await reader.read()).value).toEqual(new Uint8Array([1, 2]));
    let settled = false;
    const next = reader.read().then(value => { settled = true; return value; });
    await Promise.resolve(); expect(settled).toBe(false);
    release(); expect((await next).value).toEqual(new Uint8Array([3]));
    expect((await reader.read()).value).toEqual(new Uint8Array([4, 5]));
    expect(await reader.read()).toEqual({ done: true, value: undefined });
    expect(source.locked).toBe(false);
  });

  it.each([
    { chunks: [], length: undefined },
    { chunks: [[]], length: undefined },
    { chunks: [[1]], length: 2 },
    { chunks: [[1], [2]], length: 3 },
    { chunks: [[1], [2, 3]], length: 2 },
    { chunks: [[1, 2, 3]], length: 2 },
  ])('refuses empty, short and oversize bodies (%#)', async ({ chunks, length }) => {
    const cancel = vi.fn(); let index = 0;
    const stream = validateExportStream(new ReadableStream<Uint8Array>({
      pull(controller) {
        if (index < chunks.length) controller.enqueue(new Uint8Array(chunks[index++]!));
        else controller.close();
      }, cancel,
    }, { highWaterMark: 0 }), { contentLength: length });
    await expect(new Response(stream).arrayBuffer()).rejects.toBe(interruptedExport);
  });

  it('accepts a nonempty body without a length and does not truncate', async () => {
    const source = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } });
    expect(new Uint8Array(await new Response(validateExportStream(source)).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('cancels an oversize source before exposing its excess chunk', async () => {
    let index = 0; const cancel = vi.fn(), cancelUpstream = vi.fn();
    const source = new ReadableStream<Uint8Array>({
      pull(c) { c.enqueue(new Uint8Array(index++ === 0 ? [1] : [2, 3])); }, cancel,
    }, { highWaterMark: 0 });
    const reader = validateExportStream(source, { contentLength: 2, cancelUpstream }).getReader();
    expect((await reader.read()).value).toEqual(new Uint8Array([1]));
    await expect(reader.read()).rejects.toBe(interruptedExport);
    expect(cancel).toHaveBeenCalledOnce(); expect(cancelUpstream).toHaveBeenCalledOnce();
  });

  it('detaches abort handling on successful EOF', async () => {
    const abort = new AbortController(), cancelUpstream = vi.fn();
    const source = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array([1])); c.close(); } });
    await new Response(validateExportStream(source, { signal: abort.signal, cancelUpstream })).arrayBuffer();
    abort.abort(); expect(cancelUpstream).not.toHaveBeenCalled(); expect(source.locked).toBe(false);
  });

  it('sanitizes a failure after the first chunk and cancels the request', async () => {
    let index = 0; const cancelUpstream = vi.fn();
    const source = new ReadableStream<Uint8Array>({ pull(c) {
      if (index++ === 0) c.enqueue(new Uint8Array([1])); else c.error(new Error('private upstream details'));
    } }, { highWaterMark: 0 });
    const reader = validateExportStream(source, { cancelUpstream }).getReader();
    expect((await reader.read()).value).toEqual(new Uint8Array([1]));
    await expect(reader.read()).rejects.toBe(interruptedExport);
    expect(cancelUpstream).toHaveBeenCalledOnce();
  });

  it.each([false, true])('aborts before/after the first chunk (received=%s)', async first => {
    const abort = new AbortController(), cancel = vi.fn(), cancelUpstream = vi.fn();
    let index = 0;
    const source = new ReadableStream<Uint8Array>({ pull(c) { if (index++ === 0) c.enqueue(new Uint8Array([1])); }, cancel }, { highWaterMark: 0 });
    if (!first) abort.abort(new Error('private reason'));
    const reader = validateExportStream(source, { signal: abort.signal, cancelUpstream }).getReader();
    if (first) {
      await reader.read();
      const pending = reader.read();
      abort.abort(new Error('private reason'));
      await expect(pending).rejects.toBe(cancelledExport);
    } else await expect(reader.read()).rejects.toBe(cancelledExport);
    expect(cancel).toHaveBeenCalledWith(undefined);
    expect(cancelUpstream).toHaveBeenCalledOnce();
  });

  it('cancels upstream without waiting for slow teardown or forwarding a private reason', async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {})), cancelUpstream = vi.fn();
    const source = new ReadableStream<Uint8Array>({ cancel }, { highWaterMark: 0 });
    await validateExportStream(source, { cancelUpstream }).cancel('private downstream details');
    expect(cancel).toHaveBeenCalledWith(undefined); expect(cancelUpstream).toHaveBeenCalledOnce();
  });

  it('rejects a non-byte chunk without exposing it', async () => {
    const source = new ReadableStream<Uint8Array>({ start(c) {
      // Simulate an upstream transport violating its byte contract.
      c.enqueue('private' as unknown as Uint8Array);
    } });
    await expect(new Response(validateExportStream(source)).arrayBuffer()).rejects.toBe(interruptedExport);
  });
});
