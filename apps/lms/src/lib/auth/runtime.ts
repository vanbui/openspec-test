import 'server-only';
import { enabledFlag } from './configuration';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';

export type RuntimeMode = 'oidc' | 'development' | 'unavailable';

/** Keep this literal compilation-time read: runtime NODE_ENV cannot enable a production bridge. */
export function resolveRuntimeMode(env: NodeJS.ProcessEnv, compiledFor: string | undefined = process.env.NODE_ENV): RuntimeMode {
  const oidc = enabledFlag(env.LMS_AUTH_OIDC_ENABLED);
  const development = enabledFlag(env.LMS_DEV_IDENTITY);
  if (oidc && development) return 'unavailable';
  if (compiledFor !== env.NODE_ENV || !['development', 'production'].includes(compiledFor ?? '')) return 'unavailable';
  if (oidc) return 'oidc';
  if (!development || env.LMS_ENVIRONMENT !== 'development') return 'unavailable';
  if (compiledFor === 'development') return 'development';
  return isAttestedRuntime(env) ? 'development' : 'unavailable';
}
