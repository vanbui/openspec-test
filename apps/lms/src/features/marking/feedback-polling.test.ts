import { describe, expect, it, vi } from 'vitest';
import { createFeedbackPoller } from './feedback-polling';

function harness(results: boolean[] = []) {
  const timers: { run: () => void; ms: number; id: number }[] = [];
  let visible = true, id = 0, inFlight = 0, maxInFlight = 0;
  const pending: ((value: boolean) => void)[] = [];
  const check = vi.fn(() => new Promise<boolean>(resolve => {
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    pending.push(value => { inFlight--; resolve(value); });
  }));
  const poller = createFeedbackPoller({ check, visible: () => visible, setTimer: (run, ms) => { const timer = { run, ms, id: ++id }; timers.push(timer); return timer; },
    clearTimer: timer => { const index = timers.indexOf(timer as typeof timers[number]); if (index >= 0) timers.splice(index, 1); } });
  const fire = async () => { const timer = timers.shift(); timer?.run(); await Promise.resolve(); };
  const settle = async (value = results.shift() ?? true) => { pending.shift()?.(value); for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return { poller, check, timers, fire, settle, setVisible: (value: boolean) => { visible = value; poller.visibilityChanged(); }, max: () => maxInFlight };
}

describe('single-flight visible status checks', () => {
  it('waits five seconds, never overlaps and schedules only after settlement', async () => {
    const h = harness();
    h.poller.start();
    expect(h.timers.map(t => t.ms)).toEqual([5000]);
    await h.fire();
    expect(h.check).toHaveBeenCalledTimes(1);
    expect(h.timers).toHaveLength(0);
    h.poller.start(); h.poller.resume();
    expect(h.timers).toHaveLength(0);
    await h.settle(true);
    expect(h.timers.map(t => t.ms)).toEqual([5000]);
    expect(h.max()).toBe(1);
  });
  it('stops on a terminal, null, refused or failed check and holds no timer', async () => {
    const h = harness();
    h.poller.start(); await h.fire(); await h.settle(false);
    expect(h.timers).toHaveLength(0);
    expect(h.poller.state.wanted).toBe(false);
  });
  it('pauses on Pause updates and when hidden, without a catch-up burst on return', async () => {
    const h = harness();
    h.poller.start(); h.poller.pause();
    expect(h.timers).toHaveLength(0);
    h.poller.resume();
    expect(h.timers).toHaveLength(1);
    h.setVisible(false);
    expect(h.timers).toHaveLength(0);
    h.setVisible(true); h.setVisible(true);
    expect(h.timers).toHaveLength(1);
    expect(h.check).not.toHaveBeenCalled();
  });
  it('stop ends everything, including a late settlement', async () => {
    const h = harness();
    h.poller.start(); await h.fire(); h.poller.stop(); await h.settle(true);
    expect(h.timers).toHaveLength(0);
    h.poller.start();
    expect(h.timers).toHaveLength(0);
  });
});
