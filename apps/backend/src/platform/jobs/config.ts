export type JobRunnerConfig = Readonly<{ pollMs: number; leaseMs: number; attemptMs: number; maxAttempts: number }>;
type Environment = Readonly<Record<string, string | undefined>>;

export function readJobRunnerConfig(environment: Environment = process.env): JobRunnerConfig {
  function integer(key: string, fallback: number, min: number, max: number): number {
    const raw = environment[key];
    if (raw !== undefined && !/^[0-9]+$/.test(raw)) throw new Error("JOB_CONFIG_INVALID");
    const value = raw === undefined ? fallback : Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error("JOB_CONFIG_INVALID");
    return value;
  }
  const config = {
    pollMs: integer("IDAMBOX_JOB_POLL_MS", 5000, 100, 60000),
    leaseMs: integer("IDAMBOX_JOB_LEASE_MS", 60000, 1000, 600000),
    attemptMs: integer("IDAMBOX_JOB_ATTEMPT_MS", 30000, 100, 300000),
    maxAttempts: integer("IDAMBOX_JOB_MAX_ATTEMPTS", 10, 1, 100),
  };
  if (config.leaseMs < config.attemptMs + Math.max(1000, Math.ceil(config.attemptMs / 4))) {
    throw new Error("JOB_CONFIG_INVALID");
  }
  return Object.freeze(config);
}
