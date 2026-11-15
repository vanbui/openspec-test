/** Bound concurrent private image actions; cancelled queued work never starts. */
const limit = 3;
let active = 0;
const waiting: Array<() => void> = [];
export function imageAdmission(signal: AbortSignal): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      const index = waiting.indexOf(start);
      if (index >= 0) waiting.splice(index, 1);
      reject(new Error('Image loading cancelled'));
    };
    const start = () => {
      signal.removeEventListener('abort', abort);
      if (signal.aborted) { abort(); return; }
      active++;
      let released = false;
      resolve(() => { if (released) return; released = true; active--; waiting.shift()?.(); });
    };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    if (active < limit) start(); else waiting.push(start);
  });
}
