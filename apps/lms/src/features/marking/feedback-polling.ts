/**
 * Single-flight status checks (UI7-08): every five seconds only while wanted, visible and not paused; the next check is
 * scheduled only after the previous one settles, so there is never an overlap or a catch-up burst. Hidden, paused or
 * stopped pollers hold no timer.
 */
export type FeedbackPollerOptions = {
  /** One status read; resolves to whether checks should continue (false on terminal, null, refusal or error). */
  check: () => Promise<boolean>;
  visible: () => boolean;
  intervalMs?: number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
};

export function createFeedbackPoller(options: FeedbackPollerOptions) {
  const interval = options.intervalMs ?? 5000;
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? (timer => clearTimeout(timer as ReturnType<typeof setTimeout>));
  let wanted = false, paused = false, stopped = false, inFlight = false;
  let timer: unknown;
  const cancel = () => { if (timer !== undefined) { clearTimer(timer); timer = undefined; } };
  const schedule = () => {
    cancel();
    if (stopped || !wanted || paused || inFlight || !options.visible()) return;
    timer = setTimer(tick, interval);
  };
  async function tick() {
    timer = undefined;
    if (stopped || !wanted || paused || inFlight || !options.visible()) return;
    inFlight = true;
    let more = false;
    try { more = await options.check(); } catch { more = false; }
    finally { inFlight = false; }
    if (!more) wanted = false;
    schedule();
  }
  return {
    /** Active work exists: begin waiting for the next interval. */
    start() { wanted = true; schedule(); },
    /** No active work (terminal, null, refusal, reset): hold no timer. */
    halt() { wanted = false; cancel(); },
    pause() { paused = true; cancel(); },
    resume() { paused = false; schedule(); },
    /** Visibility changed: hidden pauses implicitly; visible resumes waiting a full interval, never immediately. */
    visibilityChanged() { if (options.visible()) schedule(); else cancel(); },
    stop() { stopped = true; wanted = false; cancel(); },
    get state() { return { wanted, paused, inFlight, scheduled: timer !== undefined }; },
  };
}
export type FeedbackPoller = ReturnType<typeof createFeedbackPoller>;
