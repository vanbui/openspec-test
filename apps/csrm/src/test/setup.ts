import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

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

afterEach(() => {
  cleanup();
});
