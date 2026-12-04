#!/usr/bin/env node
// Reports Codex CLI usage-limit headroom for unattended orchestration.
//
// `codex exec --json` does not stream rate-limit data, but every Codex session
// (exec, TUI, IDE) records `token_count` events carrying `rate_limits` in its
// rollout file under `$CODEX_HOME/sessions` (default `~/.codex/sessions`).
// Limits are account-wide, so the newest snapshot from any session is the
// current reading.
//
// Usage:
//   node scripts/codex-usage.mjs                 # newest snapshot from any session
//   node scripts/codex-usage.mjs --thread <id>   # snapshot from one session's rollout
//   node scripts/codex-usage.mjs --run <file>    # also inspect a `codex exec --json` log
//   node scripts/codex-usage.mjs --json          # machine-readable output
//
// Exit codes: 0 ok, 10 start no new run, 11 wrap up and hand over, 2 no data.
// Thresholds: CODEX_STOP_PERCENT (default 90), CODEX_HANDOFF_PERCENT (default 95).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STOP = Number(process.env.CODEX_STOP_PERCENT ?? 90);
const HANDOFF = Number(process.env.CODEX_HANDOFF_PERCENT ?? 95);
const EXIT = { ok: 0, 'no-new-run': 10, handoff: 11, unknown: 2 };

function parseArgs(argv) {
  const args = { json: false, thread: undefined, run: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--thread') args.thread = argv[++i];
    else if (arg === '--run') args.run = argv[++i];
    else if (arg === '-h' || arg === '--help') {
      console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 18).join('\n'));
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return args;
}

function readLines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function parse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

function rolloutFiles(sessionsDir) {
  if (!fs.existsSync(sessionsDir)) return [];
  return fs
    .readdirSync(sessionsDir, { recursive: true })
    .map(String)
    .filter((name) => path.basename(name).startsWith('rollout-') && name.endsWith('.jsonl'))
    .map((name) => {
      const file = path.join(sessionsDir, name);
      return { file, mtime: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function lastSnapshot(file) {
  const lines = readLines(file);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (!lines[i].includes('"rate_limits"')) continue;
    const event = parse(lines[i]);
    const limits = event?.payload?.rate_limits;
    if (event?.payload?.type === 'token_count' && limits) {
      return { file, timestamp: event.timestamp, limits };
    }
  }
  return undefined;
}

function findSnapshot(sessionsDir, thread) {
  const files = rolloutFiles(sessionsDir).filter(({ file }) => !thread || file.includes(thread));
  for (const { file } of files.slice(0, 50)) {
    const snapshot = lastSnapshot(file);
    if (snapshot) return snapshot;
  }
  return undefined;
}

function describeWindow(name, window, nowSeconds) {
  if (!window || typeof window.used_percent !== 'number') return undefined;
  const reset = typeof window.resets_at === 'number' ? window.resets_at : undefined;
  const hasReset = reset !== undefined && reset <= nowSeconds;
  return {
    name,
    windowMinutes: window.window_minutes,
    usedPercent: hasReset ? 0 : window.used_percent,
    recordedPercent: window.used_percent,
    resetsAt: reset ? new Date(reset * 1000).toISOString() : undefined,
    hasReset,
  };
}

function inspectRun(file) {
  const lines = readLines(file);
  const result = { file, threadId: undefined, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, turnFailed: false, limitError: undefined };
  for (const line of lines) {
    const event = parse(line);
    if (!event) continue;
    if (event.type === 'thread.started') result.threadId = event.thread_id;
    if (event.type === 'turn.completed' && event.usage) {
      result.inputTokens += event.usage.input_tokens ?? 0;
      result.cachedInputTokens += event.usage.cached_input_tokens ?? 0;
      result.outputTokens += event.usage.output_tokens ?? 0;
    }
    if (event.type === 'turn.failed') result.turnFailed = true;
    const message = event.message ?? event.error?.message ?? '';
    if ((event.type === 'error' || event.type === 'turn.failed') && /usage limit|rate limit/i.test(message)) {
      result.limitError = message;
    }
  }
  return result;
}

function decide(windows, snapshot, run) {
  if (run?.limitError || snapshot?.limits?.rate_limit_reached_type) return 'handoff';
  if (windows.length === 0) return 'unknown';
  const highest = Math.max(...windows.map((w) => w.usedPercent));
  if (highest >= HANDOFF) return 'handoff';
  if (highest >= STOP) return 'no-new-run';
  return 'ok';
}

const args = parseArgs(process.argv.slice(2));
const codexHome = process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex');
const run = args.run ? inspectRun(args.run) : undefined;
// Limits are account-wide, so the newest snapshot from any session wins unless a thread is named.
const snapshot = findSnapshot(path.join(codexHome, 'sessions'), args.thread);
const nowSeconds = Date.now() / 1000;
const windows = snapshot
  ? [describeWindow('primary', snapshot.limits.primary, nowSeconds), describeWindow('secondary', snapshot.limits.secondary, nowSeconds)].filter(Boolean)
  : [];
const status = decide(windows, snapshot, run);

const report = {
  status,
  thresholds: { stopPercent: STOP, handoffPercent: HANDOFF },
  snapshot: snapshot ? { file: snapshot.file, recordedAt: snapshot.timestamp, reachedType: snapshot.limits.rate_limit_reached_type ?? null } : null,
  windows,
  run: run ?? null,
};

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  if (!snapshot) console.log('No Codex rate-limit snapshot found; run a small Codex task first, or treat usage as unknown.');
  else console.log(`Snapshot recorded ${snapshot.timestamp} (${snapshot.file})`);
  for (const w of windows) {
    const hours = w.windowMinutes ? `${Math.round(w.windowMinutes / 60)}h` : '?';
    const reset = w.hasReset ? `window reset since snapshot (was ${w.recordedPercent}%)` : `resets ${w.resetsAt}`;
    console.log(`${w.name.padEnd(9)} ${hours.padStart(4)} window: ${String(w.usedPercent).padStart(5)}% used, ${reset}`);
  }
  if (run) {
    console.log(`Run ${run.file}: thread ${run.threadId ?? '?'}, input ${run.inputTokens} (cached ${run.cachedInputTokens}), output ${run.outputTokens}`);
    if (run.limitError) console.log(`Run hit the usage limit: ${run.limitError}`);
    else if (run.turnFailed) console.log('Run ended with turn.failed (not a usage-limit error).');
  }
  console.log(`STATUS=${status}`);
}
process.exit(EXIT[status]);
