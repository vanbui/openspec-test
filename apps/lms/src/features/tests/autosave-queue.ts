import type { Failure, Result } from '@/features/shell/result';
import type { AnswerSnapshot } from './answer-snapshot';
export type SaveFailure = Failure | { status: 'conflict' };
export type SaveOutcome = Result<AnswerSnapshot> | { status: 'conflict' };
export type QueueState = { desired: AnswerSnapshot; accepted: AnswerSnapshot; revision: number; acceptedRevision: number; saving: boolean; failure?: SaveFailure };
export function createAutosaveQueue(initial: AnswerSnapshot, save: (snapshot: AnswerSnapshot, revision: number) => Promise<SaveOutcome>, changed: (state: QueueState) => void, now = Date.now) {
  let state: QueueState = { desired: initial, accepted: initial, revision: 0, acceptedRevision: 0, saving: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flight: Promise<boolean> | undefined;
  let cancelled = false;
  const publish = (patch: Partial<QueueState>) => { state = { ...state, ...patch }; changed(state); };
  const clear = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
  const terminal = () => state.failure && ['expired', 'refused', 'not-found', 'conflict'].includes(state.failure.status);
  const limited = () => state.failure?.status === 'rate-limited' && state.failure.retryAt !== undefined && now() < state.failure.retryAt;
  async function drain(): Promise<boolean> {
    clear();
    if (flight) { await flight; return !cancelled && !state.failure ? drain() : false; }
    if (cancelled || terminal() || limited()) return false;
    if (state.revision === state.acceptedRevision) return true;
    const snapshot = state.desired, revision = state.revision;
    publish({ saving: true, failure: undefined });
    flight = (async () => {
      let result: SaveOutcome;
      try { result = await save(snapshot, revision); } catch { result = { status: 'unavailable', reason: 'network' }; }
      // Acknowledgments may update accepted work, never desired work. Cancellation prevents further writes.
      if (result.status === 'available') publish({ accepted: result.data, acceptedRevision: revision, saving: false });
      else publish({ failure: result, saving: false });
      return result.status === 'available';
    })();
    const success = await flight; flight = undefined;
    if (!success || cancelled) return false;
    return drain();
  }
  return {
    getState: () => state,
    edit(snapshot: AnswerSnapshot) {
      if (cancelled || terminal()) return;
      publish({ desired: snapshot, revision: state.revision + 1 }); clear();
      timer = setTimeout(() => { void drain(); }, 1000);
    },
    flush: drain,
    cancel() { cancelled = true; clear(); },
  };
}
export type AutosaveQueue = ReturnType<typeof createAutosaveQueue>;
