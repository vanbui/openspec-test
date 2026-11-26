import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/*
 * findBy* and waitFor give up after 1s by default. Under a full parallel run (and
 * more so beside the Strapi suite) a re-render can take longer than that, and the
 * test fails on a missing element instead of on any assertion. This matches the
 * headroom testTimeout already has in vitest.config.ts; it does not change what
 * any test asserts.
 */
configure({ asyncUtilTimeout: 5_000 });

// jsdom does not implement browser scrolling; individual tests can replace this when they assert scroll behavior.
if (typeof Element !== 'undefined') Element.prototype.scrollIntoView ??= () => {};

afterEach(async () => {
  cleanup();
  /*
   * 18-REVIEW WG-19 (18-17 finding 5's flake): a success toast keeps its own 5s timer and document listeners, ended by
   * its dismissal, which no Toaster delivers in most tests; a test that ends inside the 5s left the timer armed past
   * jsdom's teardown (`ReferenceError: window is not defined`). The toast pauses while the page is hidden, so the page
   * reads hidden once after each test, and the focus moves the cleanup made (each a 0ms re-check) run while it does.
   * A node-environment test has no document.
   */
  if (typeof document === 'undefined') return;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
  if (!vi.isFakeTimers()) await new Promise((resolve) => setTimeout(resolve, 0));
  delete (document as { hidden?: boolean }).hidden;
});
