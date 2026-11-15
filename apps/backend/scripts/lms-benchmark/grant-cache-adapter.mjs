/*
 * Benchmark adapter for the cached, app-scoped loader (LMS plans 01-07 and 01-11):
 *   node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after ... --adapter=apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs
 *
 * The measured loader is admitEffectiveGrants, so its mandatory account read (one per call, hit or miss) is counted
 * inside the loader's SQL, never hidden. There is no separate outside-loader admission, so `admit` is not exported.
 * `cold-miss` clears this instance's cache first; `warm-hit` follows a priming call; `repeated-in-request` runs inside
 * a request scope, where the second call is a cache hit (the request memo shares a load only between overlapping calls).
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
// The runtime process runs from the disposable backend copy (runtime.mjs changes into it before loading this module).
const compiled = (module) => require(path.join(process.cwd(), 'dist', 'src', module));

export const seamModule = 'src/platform/effective-grants.js';
export const seamExport = 'admitEffectiveGrants';

export function resetCache(strapi) {
  compiled('platform/grant-cache.js').grantCacheFor(strapi).clear();
}

export function withRequest(_strapi, work) {
  return work();
}
