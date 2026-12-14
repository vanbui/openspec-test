export const interruptedExport = 'Export download interrupted.';
export const cancelledExport = 'Export download cancelled.';

/**
 * Server-side validation for the bounded byte action; no stream crosses the action.
 * Demand-driven reads validate chunks, the byte cap and successful EOF before collection
 * returns complete bytes. Framework serialization and browser Blob allocations add copies;
 * the byte cap is not a process-memory or concurrency bound.
 */
export function validateExportStream(source: ReadableStream<Uint8Array>, options: {
  contentLength?: number;
  byteCap?: number;
  signal?: AbortSignal;
  cancelUpstream?: () => void;
} = {}): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let terminal = false;
  let received = 0;
  let abort = () => {};
  const detach = () => options.signal?.removeEventListener('abort', abort);
  const cancel = () => {
    options.cancelUpstream?.();
    // Do not await cancellation: upstream teardown may wait on another body branch.
    void reader.cancel().catch(() => {}).finally(() => reader.releaseLock());
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      abort = () => {
        if (terminal) return;
        terminal = true; detach(); cancel(); controller.error(cancelledExport);
      };
      options.signal?.addEventListener('abort', abort, { once: true });
      if (options.signal?.aborted) abort();
    },
    async pull(controller) {
      try {
        const part = await reader.read();
        if (terminal) return;
        if (part.done) {
          if (received === 0 || (options.contentLength !== undefined && received !== options.contentLength)) throw interruptedExport;
          terminal = true; detach(); reader.releaseLock(); controller.close(); return;
        }
        if (!(part.value instanceof Uint8Array)) throw interruptedExport;
        const next = received + part.value.byteLength;
        if (!Number.isSafeInteger(next) || (options.byteCap !== undefined && next > options.byteCap) || (options.contentLength !== undefined && next > options.contentLength)) throw interruptedExport;
        received = next;
        controller.enqueue(part.value);
      } catch {
        if (terminal) return;
        terminal = true; detach(); cancel(); controller.error(interruptedExport);
      }
    },
    cancel() {
      if (terminal) return;
      terminal = true; detach(); cancel();
    },
  }, { highWaterMark: 0 });
}

/** Collect only a validated server-side stream; failures discard all partial chunks. */
export async function collectExportBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      chunks.push(part.value);
      total += part.value.byteLength;
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return bytes;
  } finally { chunks.length = 0; reader.releaseLock(); }
}
