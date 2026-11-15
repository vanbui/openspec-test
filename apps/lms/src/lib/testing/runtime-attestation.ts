import 'server-only';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { z } from 'zod';

export const ATTESTATION_MAX_AGE_MS = 60 * 60 * 1000;
const payload = z.object({ nonce: z.string().uuid(), createdAt: z.iso.datetime() }).strict();

/** Existing bridge evidence names are retained; the parent is repository-local TMPDIR. */
export function isAttestedRuntime(env: NodeJS.ProcessEnv, now = Date.now()): boolean {
  const root = env.CSRM_E2E_RUNTIME_ROOT;
  const file = env.CSRM_E2E_RUNTIME_ATTESTATION_PATH;
  const nonce = env.CSRM_E2E_RUNTIME_NONCE;
  if (!root || !file || !nonce) return false;
  const parent = resolve(tmpdir(), 'csrm-playwright-e2e');
  const temporaryRelative = relative(resolve(process.cwd(), '.tmp'), parent);
  if (temporaryRelative.startsWith('..') || isAbsolute(temporaryRelative)) return false;
  const child = relative(parent, resolve(root));
  if (!child || child.startsWith('..') || isAbsolute(child) || dirname(resolve(file)) !== resolve(root)) return false;
  try {
    // Validate every ancestor as well as the final evidence file.
    for (let path = resolve(file); ; path = dirname(path)) {
      if (lstatSync(path).isSymbolicLink() || realpathSync(path) !== path) return false;
      if (path === dirname(path)) break;
    }
    const evidence = payload.parse(JSON.parse(readFileSync(file, 'utf8')));
    const createdAt = Date.parse(evidence.createdAt);
    return evidence.nonce === nonce && createdAt <= now && now - createdAt < ATTESTATION_MAX_AGE_MS;
  } catch { return false; }
}
