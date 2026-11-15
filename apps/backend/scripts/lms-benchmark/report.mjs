/*
 * Report generation for docs/performance/lms-go-no-go.md. The report is built from raw evidence whose digests
 * the run manifest records. Existing report text, including any operator decision and its evidence binding,
 * is always preserved; each generation appends one snapshot. The generator never assigns GO, NO-GO or
 * implementation acceptance, and never promotes smoke, failed, dirty, unattested or incomplete runs.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { digest, repositoryRoot, runPath } from './catalogue.mjs';
import { protocol, summary } from './measure.mjs';

const CONDITIONS = ['base', 'synthetic'];
const LOADER_ACTORS = ['jane.doe@idambox.com', 'bob.doe@idambox.com'];
/** Generated text never contains a GO or NO-GO decision string; only an operator writes one. */
const GENERATED_DECISION = /Decision:\s*`?\s*(?:NO-)?GO\b/i;
const EQUIVALENT_PATHS =[['uncached-fresh', 'cold-miss'], ['uncached-warm', 'warm-hit'], ['uncached-repeated-in-request', 'repeated-in-request']];

export const REPORT_HEADER = `# LMS go/no-go evidence

Decision: PENDING

- Operator: PENDING
- Decision date: PENDING
- Approved conditions: PENDING
- Measured revision: PENDING
- Evidence digest: PENDING

Only an operator edits the decision fields above. The generator appends evidence snapshots below and never
records GO, NO-GO or implementation acceptance. Only an explicit operator GO on the decision line, naming
operator, date, conditions, measured revision and evidence digest, unlocks plan 01-02 (01-RUNBOOK.md,
"Blocking approvals"). NO-GO, PENDING, missing or ambiguous entries stop the migration. A passing budget is
not a decision.
`;

const isFrozen = (expected, row) => expected.some((want) => row?.route === want.route && row?.actor === want.actor);

/**
 * The route/actor pairs the web record measured outside the frozen set (web-routes.json), as "actor route" labels in
 * record order. The spec may measure more routes than the frozen set; those are reported, never counted as evidence
 * or as incompleteness, so the comparison with a baseline stays like-for-like.
 */
export function webRecordsOutsideFrozenSet(records, expected) {
  if (!Array.isArray(records)) return [];
  return records.filter((row) => !isFrozen(expected, row)).map((row) => `${row?.actor ?? '(no actor)'} ${row?.route ?? '(no route)'}`);
}

/**
 * Every reason a web record cannot count as standing-gate evidence; empty when it is complete. Each frozen route/actor
 * pair must appear exactly once with five samples; pairs outside the frozen set are not judged here.
 */
export function validateWebRecords(records, expected, { finishedAt, exitCode }) {
  const reasons = [];
  if (exitCode !== 0) reasons.push(`Web spec command exit status ${exitCode}, not 0`);
  if (!Array.isArray(records) || records.length === 0) return [...reasons, 'Web record is empty or not a list'];
  const finished = Date.parse(finishedAt ?? '');
  if (!Number.isFinite(finished)) reasons.push('Benchmark run has no finish time to prove the web record is fresh');
  for (const want of expected) {
    const rows = records.filter((r) => r?.route === want.route && r?.actor === want.actor);
    const label = `${want.actor} ${want.route}`;
    if (rows.length !== 1) { reasons.push(`${label}: ${rows.length} records, exactly 1 required`); continue; }
    const [row] = rows;
    const measured = Date.parse(row.measuredAt ?? '');
    if (!Number.isFinite(measured) || !(measured > finished)) reasons.push(`${label}: record is not newer than the benchmark run (stale or undated)`);
    if (row.sampleCount !== 5 || !Array.isArray(row.samples) || row.samples.length !== 5) reasons.push(`${label}: five samples required`);
    if (row.budget?.deliveredJsBytes !== want.deliveredJsBytes || row.budget?.ttfbMs !== 500 || row.budget?.lcpMs !== 2500) reasons.push(`${label}: budget differs from the unchanged spec`);
    for (const [metric, limit] of [['deliveredJsBytes', want.deliveredJsBytes], ['ttfbMs', 500], ['lcpMs', 2500]]) {
      if (typeof row[metric] !== 'number' || !Number.isFinite(row[metric])) reasons.push(`${label}: ${metric} median not measured`);
      else if (row[metric] > limit) reasons.push(`${label}: ${metric} median ${row[metric]} breaches budget ${limit}`);
    }
    if (typeof row.browserVersion !== 'string' || !row.browserVersion) reasons.push(`${label}: browser version missing`);
    if (!Array.isArray(row.firstSampleAssets) || row.firstSampleAssets.length === 0) reasons.push(`${label}: first-sample assets missing`);
  }
  return reasons;
}

/**
 * Every reason a run cannot count as go/no-go evidence. raw maps a raw-file path to { value } or { reason };
 * without it the raw samples are reported as unverified.
 */
export function incompleteness(run, raw) {
  const reasons = [];
  if (run?.version !== 1 || run?.kind !== 'lms-benchmark-run') return ['Missing or unsupported run manifest'];
  if (run.mode !== 'full') reasons.push('Smoke run: correctness evidence only, never measurement evidence');
  if (run.status !== 'success') reasons.push(`Run status ${run.status}${run.failure ? ` (${run.failure})` : ''}`);
  if (run.quietHost?.attested !== true) reasons.push('Quiet host not attested (busy or unattested host)');
  if (run.dirty !== false) reasons.push('Working tree had uncommitted changes; evidence is not bound to a committed revision');
  if (run.protocol?.version !== protocol.version) reasons.push('Protocol version differs from the current harness');
  if (run.web?.complete !== true) reasons.push('Unchanged web performance evidence missing or incomplete');
  if (!run.fixtureDigest) reasons.push('Fixture digest missing');
  for (const condition of CONDITIONS) {
    const repetitions = run.conditions?.[condition] ?? [];
    if (repetitions.length !== protocol.full.repetitions) reasons.push(`${condition}: ${repetitions.length} of ${protocol.full.repetitions} fresh repetitions`);
    if (condition === 'synthetic' && repetitions.length && !run.syntheticDigest) reasons.push('synthetic: catalogue digest missing');
    for (const row of repetitions) {
      if (row.build?.status !== 'success' || !Number.isFinite(row.build?.ms)) reasons.push(`${condition}: clean admin build missing or failed`);
      if (!Number.isFinite(row.build?.peakRssMiB)) reasons.push(`${condition}: admin build root-process peak RSS unavailable`);
      if (!Number.isFinite(row.bootMs)) reasons.push(`${condition}: boot time missing`);
      if (!Number.isFinite(row.memory?.steadyRssMiB) || !Number.isFinite(row.memory?.peakRssMiB)) reasons.push(`${condition}: steady or peak RSS missing`);
      for (const kind of ['loader', 'http', 'memory']) {
        const entry = row.raw?.[kind];
        const loaded = entry && raw?.[entry.path];
        if (!loaded) { reasons.push(`${condition}: ${kind} raw samples unverified`); continue; }
        if (loaded.reason) { reasons.push(`${condition}: ${kind} raw samples ${loaded.reason}`); continue; }
        if (kind === 'loader') {
          const actors = Object.keys(loaded.value ?? {});
          if (LOADER_ACTORS.some((actor) => !actors.includes(actor)) || actors.length !== LOADER_ACTORS.length) reasons.push(`${condition}: loader actors incomplete`);
          for (const series of Object.values(loaded.value ?? {})) {
            if (Object.keys(series).length !== 3) reasons.push(`${condition}: loader paths missing`);
            if (Object.values(series).some((samples) => samples.length !== protocol.full.samples)) reasons.push(`${condition}: loader samples incomplete`);
          }
        }
        if (kind === 'http') {
          const operations = Object.values(loaded.value ?? {});
          if (operations.length !== 3 || operations.some((samples) => samples.length !== protocol.full.samples)) reasons.push(`${condition}: HTTP samples incomplete`);
        }
      }
    }
  }
  return [...new Set(reasons)];
}

const fixed = (value, places = 2) => (Number.isFinite(value) ? value.toFixed(places) : 'INCOMPLETE');
const stats = (values, places) => {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0 || finite.length !== values.length) return { n: finite.length, p50: 'INCOMPLETE', p95: 'INCOMPLETE', range: 'INCOMPLETE' };
  const s = summary(finite);
  return { n: s.n, p50: fixed(s.p50, places), p95: fixed(s.p95, places), range: `${fixed(Math.min(...finite), places)}–${fixed(Math.max(...finite), places)}` };
};

function conditionTables(run, raw, condition) {
  const repetitions = run.conditions?.[condition] ?? [];
  if (repetitions.length === 0) return `#### ${condition}\n\nINCOMPLETE: condition not measured.\n`;
  const lines = [`#### ${condition}`, ''];
  lines.push('Boot, build and memory (per fresh repetition):', '', '| Metric | n | p50 | p95 | range |', '| --- | ---: | ---: | ---: | ---: |');
  const metric = (label, values, places = 2) => { const s = stats(values, places); lines.push(`| ${label} | ${s.n} | ${s.p50} | ${s.p95} | ${s.range} |`); };
  metric('Compile, ms', repetitions.map((r) => r.compileMs));
  metric('Boot to health, ms', repetitions.map((r) => r.bootMs));
  metric('Clean admin build, ms', repetitions.map((r) => (r.build?.status === 'success' ? r.build.ms : NaN)));
  metric('Admin build root-process peak RSS, MiB', repetitions.map((r) => r.build?.peakRssMiB ?? NaN), 1);
  metric('Backend steady RSS, MiB', repetitions.map((r) => r.memory?.steadyRssMiB ?? NaN), 1);
  metric('Backend peak RSS (seeding included), MiB', repetitions.map((r) => r.memory?.peakRssMiB ?? NaN), 1);
  metric('Backend boot peak RSS, MiB', repetitions.map((r) => r.memory?.bootPeakRssMiB ?? NaN), 1);
  const loaded = (kind) => repetitions.map((r) => raw[r.raw?.[kind]?.path]?.value).filter(Boolean);
  const loaders = loaded('loader');
  lines.push('', 'Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):', '',
    '| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  if (loaders.length !== repetitions.length) lines.push('| INCOMPLETE | raw loader samples missing or altered | | | | | | | |');
  for (const actor of LOADER_ACTORS) {
    for (const label of repetitions[0].loaderPathLabels ?? []) {
      const samples = loaders.flatMap((value) => value?.[actor]?.[label] ?? []);
      const ms = stats(samples.map((s) => s.ms));
      const sql = stats(samples.map((s) => s.roundTrips), 0);
      const control = samples.length ? Math.max(...samples.map((s) => s.queries.filter((q) => q.transactionControl).length)) : 'INCOMPLETE';
      lines.push(`| ${actor} | ${label} | ${ms.n} | ${ms.p50} | ${ms.p95} | ${sql.p50} | ${sql.p95} | ${sql.range} | ${control} |`);
    }
  }
  const admissions = loaders.flatMap((value) => Object.values(value ?? {}).flatMap((series) => Object.values(series).flat())).filter((s) => s.admission);
  lines.push('', `Outside-loader identity/revocation admission: ${admissions.length ? `${stats(admissions.map((s) => s.admission.roundTrips), 0).p50} SQL p50 per admission` : (repetitions[0].admission ?? 'not recorded')}.`);
  const http = loaded('http');
  lines.push('', 'HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):', '',
    '| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  if (http.length !== repetitions.length) lines.push('| INCOMPLETE: raw HTTP samples missing or altered | | | | | | | | | | |');
  for (const operation of Object.keys(http[0] ?? {})) {
    const samples = http.flatMap((value) => value[operation] ?? []);
    const loaderSql = samples.map((s) => s.loaderCalls.reduce((t, c) => t + c.roundTrips, 0));
    const ms = stats(samples.map((s) => s.ms));
    const lsql = stats(loaderSql, 0);
    const osql = stats(samples.map((s) => s.outsideLoader.roundTrips), 0);
    lines.push(`| ${operation} | ${ms.n} | ${ms.p50} | ${ms.p95} | ${stats(samples.map((s) => s.loaderCalls.length), 0).p50} | ${lsql.p50} | ${lsql.p95} | ${stats(samples.map((s) => s.identity.roundTrips), 0).p50} | ${osql.p50} | ${osql.p95} | ${stats(samples.map((s) => s.totalRoundTrips), 0).p50} |`);
  }
  lines.push('', 'Other SQL covers record reads and projection; identity SQL is the guarded development identity lookup in the route authentication strategy.');
  return `${lines.join('\n')}\n`;
}

function runSection(title, id, run, raw) {
  if (!id) return `### ${title}\n\nPENDING: no run supplied.\n`;
  const reasons = incompleteness(run, raw);
  const lines = [`### ${title}: ${id}`, ''];
  if (run.mode !== 'full') {
    lines.push('> **SMOKE RUN: NOT MEASUREMENT EVIDENCE.** These figures prove wiring, attribution and populated responses only.',
      '> They cannot satisfy the go/no-go gate and must not be quoted as baseline measurements.', '');
  }
  lines.push(`Evidence status: ${reasons.length ? 'INCOMPLETE' : 'COMPLETE (subject to operator review)'}`, '');
  for (const reason of reasons) lines.push(`- INCOMPLETE: ${reason}`);
  lines.push('', `- Stage/mode/catalogue: ${run.stage} / ${run.mode} / ${run.catalogue}; status ${run.status}`,
    `- Revision: ${run.revision}${run.dirty ? ' (working tree dirty)' : ''}; source tree digest ${run.treeDigest}`,
    `- Started ${run.startedAt}; finished ${run.finishedAt ?? 'INCOMPLETE'}`,
    `- Host: ${run.host?.cpu} x${run.host?.logicalCpus}, ${fixed((run.host?.ramBytes ?? NaN) / 1073741824, 1)} GiB RAM, ${run.host?.os} ${run.host?.release} (${run.host?.architecture})`,
    `- Quiet host attested: ${run.quietHost?.attested ? 'yes' : 'NO'}; idle CPU samples: ${(run.quietHost?.samples ?? []).map((s) => `${s.idlePercent}% at ${s.at}`).join(', ') || 'none'}`,
    `- Versions: Node ${run.versions?.node}; ${run.versions?.pnpm}; ${run.versions?.backend}; ${run.versions?.database}; SQLite ${[...new Set(Object.values(run.conditions ?? {}).flat().map((r) => r.databaseVersion))].join(', ') || 'INCOMPLETE'}`,
    `- Flags: ${Object.entries(run.flags ?? {}).filter(([k]) => /KEYCLOAK|SEED|ENABLED|DEV_IDENTITY|NODE_ENV|ENVIRONMENT|DATABASE_CLIENT|identityTransport/.test(k)).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    `- Fixture digest (logical CSRM fixtures): ${run.fixtureDigest ?? 'INCOMPLETE'}; synthetic catalogue digest: ${run.syntheticDigest ?? 'n/a'}`,
    `- Synthetic catalogue: ${run.synthetic ? `${run.synthetic.contentTypes} generated content types, ${run.synthetic.functions} Functions, ${run.synthetic.functionApis} FunctionAPIs on ${run.synthetic.application}; second-application role holders ${run.synthetic.secondRoleHolders.join(', ')}` : 'not run'}`,
    `- Adapter: ${run.adapter ? `${run.adapter.path} (${run.adapter.sha256})` : 'none (current two-argument loader, uncached)'}`,
    `- Commands: ${(run.commands ?? []).map((c) => `\`${c.command}\` exit ${c.exitCode ?? 'INCOMPLETE'}`).join('; ')}`,
    `- Raw evidence: \`apps/backend/.tmp/lms-benchmark/${id}/\` (manifest.json and ${run.rawFiles?.length ?? 0} digest-bound raw files)`, '');
  for (const condition of CONDITIONS) lines.push(conditionTables(run, raw, condition));
  return lines.join('\n');
}

function webSection(id, run) {
  if (!id) return '';
  const latest = run.web?.attempts?.at(-1);
  if (!latest) return `- ${id}: PENDING. No web record captured. Command: \`pnpm --filter @idambox/csrm test:e2e --project=desktop e2e/performance.spec.ts\`, then capture-web.\n`;
  const outside = latest.outsideFrozenSet ?? [];
  return `- ${id}: ${latest.complete ? 'COMPLETE' : 'INCOMPLETE'} (attempt ${latest.attempt}, exit ${latest.exitCode}, revision ${latest.revision}, record ${latest.sha256}, spec ${latest.specDigest}, copy \`${latest.copy}\`)${latest.reasons.length ? `\n${latest.reasons.map((r) => `  - INCOMPLETE: ${r}`).join('\n')}` : ''}${outside.length ? `\n${outside.map((pair) => `  - Measured, outside the frozen set: ${pair}`).join('\n')}` : ''}\n`;
}

function deltaSection(before, beforeRaw, after, afterRaw) {
  if (!after) return 'PENDING: no after-implementation run supplied. Deltas and implementation acceptance remain PENDING.\n';
  const blockers = [];
  if (before.protocol?.version !== after.protocol?.version) blockers.push('protocol versions differ');
  if (before.fixtureDigest !== after.fixtureDigest) blockers.push('logical CSRM fixtures differ');
  if (before.syntheticDigest !== after.syntheticDigest) blockers.push('synthetic catalogues differ');
  if (before.mode !== after.mode) blockers.push('modes differ');
  const lines = [blockers.length ? `NOT COMPARABLE: ${blockers.join('; ')}.` : 'Equivalent workloads only; a warm comparison never stands in for a cold one.', '',
    '| Condition | Actor | Before path | After path | SQL p50 before | SQL p50 after | ms p50 before | ms p50 after |', '| --- | --- | --- | --- | ---: | ---: | ---: | ---: |'];
  for (const condition of CONDITIONS) {
    const series = (run, raw) => (run.conditions?.[condition] ?? []).map((r) => raw[r.raw?.loader?.path]?.value).filter(Boolean);
    const b = series(before, beforeRaw);
    const a = series(after, afterRaw);
    for (const actor of LOADER_ACTORS) for (const [beforePath, afterPath] of EQUIVALENT_PATHS) {
      // Either run may be uncached (uncached-*) or cached (cold-miss, ...); the pair names one equivalent workload.
      const pick = (values) => values.flatMap((v) => v?.[actor]?.[beforePath] ?? v?.[actor]?.[afterPath] ?? []);
      const bs = pick(b);
      const as = pick(a);
      lines.push(`| ${condition} | ${actor} | ${beforePath} | ${afterPath} | ${stats(bs.map((s) => s.roundTrips), 0).p50} | ${stats(as.map((s) => s.roundTrips), 0).p50} | ${stats(bs.map((s) => s.ms)).p50} | ${stats(as.map((s) => s.ms)).p50} |`);
    }
  }
  lines.push('', 'Implementation acceptance: PENDING operator review. The generator does not accept ADR 0007.');
  return `${lines.join('\n')}\n`;
}

async function loadRun(id) {
  if (!id) return { run: undefined, raw: {}, text: '' };
  const file = path.join(runPath(id), 'manifest.json');
  let text;
  try { text = await readFile(file, 'utf8'); } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Run ${id} has no manifest at ${path.relative(repositoryRoot, file)}`);
    throw error;
  }
  const run = JSON.parse(text);
  const raw = {};
  for (const entry of run.rawFiles ?? []) {
    const target = path.resolve(repositoryRoot, entry.path);
    const inside = path.relative(runPath(id), target);
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) { raw[entry.path] = { reason: 'outside the run root' }; continue; }
    try {
      const content = await readFile(target, 'utf8');
      raw[entry.path] = digest(content) === entry.sha256 ? { value: JSON.parse(content) } : { reason: 'altered since the run (digest mismatch)' };
    } catch { raw[entry.path] = { reason: 'missing' }; }
  }
  return { run, raw, text };
}

/** Renders one snapshot. It never contains a line beginning "Decision:". */
export function renderSnapshot({ beforeId, before, beforeRaw, afterId, after, afterRaw, key, generatedAt, reads }) {
  const body = [
    `## Evidence snapshot ${generatedAt}`,
    '',
    `Snapshot key: ${key}`,
    `Before run: ${beforeId}; after run: ${afterId ?? 'PENDING'}. Operator decision: not assigned by the report generator.`,
    '',
    '### Frozen reads and fixtures',
    '',
    ...reads.reads.map((r) => `- \`${r.operation}\` as ${r.actor}, no query; assertion ${r.assertion}${r.fixtureKey ? `, fixture ${r.fixtureKey}` : ''}`),
    '- Seeds (identical in both conditions): seed-csrm-data, seed-assessment-workflow (RiskType reference data), seed-assessment-navigation-lifecycle, seed-risk-register-workflow; generated documentIds are resolved per run from stable keys.',
    '',
    '### Protocol',
    '',
    ...Object.entries(protocol).filter(([k]) => typeof protocol[k] === 'string').map(([k, v]) => `- ${k}: ${v}`),
    `- full: ${protocol.full.repetitions} fresh boot/build repetitions per condition, ${protocol.full.warmups} warm-ups, ${protocol.full.samples} measured calls per actor/operation/path`,
    `- smoke: ${protocol.smoke.repetitions} boot per condition, no admin build, ${protocol.smoke.warmups} warm-ups, ${protocol.smoke.samples} samples (never evidence)`,
    `- SQL rule: ${Object.entries(protocol.queryRule).map(([k, v]) => `${k}: ${v}`).join('; ')}`,
    '- The brief\'s estimated 8-10 round trips is an estimate, never a measurement.',
    '',
    runSection('Before (baseline)', beforeId, before, beforeRaw),
    runSection('After (implementation)', afterId, after, afterRaw),
    '### Web standing gate',
    '',
    'Unchanged `apps/csrm/e2e/performance.spec.ts` on its production-build runtime; five samples per route; median budgets 300000 delivered JS bytes (route overrides 500000 questionnaire, 460000 review), 500 ms TTFB, 2500 ms LCP. A breach blocks completion.',
    '',
    webSection(beforeId, before) + (afterId ? webSection(afterId, after) : ''),
    '### Boot, build and memory tradeoffs',
    '',
    'Reported for operator judgment only; no numeric startup, build or memory ceiling is set. Compare the base and synthetic tables above.',
    '',
    '### Deltas and implementation acceptance',
    '',
    deltaSection(before, beforeRaw, after, afterRaw),
  ];
  const text = `${body.join('\n')}\n`;
  if (/^Decision:/m.test(text) || GENERATED_DECISION.test(text)) throw new Error('Snapshot must not contain a decision');
  return text;
}

export async function generateReport({ before, after, output, now = () => new Date() }) {
  if (!before) throw new Error('A before run id is required');
  let existing = '';
  try { existing = await readFile(output, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const b = await loadRun(before);
  const a = await loadRun(after);
  const reads = JSON.parse(await readFile(new URL('./reads.json', import.meta.url), 'utf8'));
  const key = digest([b.text, a.text, Object.keys(b.raw).sort(), Object.keys(a.raw).sort()]);
  if (existing.includes(`Snapshot key: ${key}`)) return { appended: false, text: existing };
  const snapshot = renderSnapshot({ beforeId: before, before: b.run, beforeRaw: b.raw, afterId: after, after: a.run, afterRaw: a.raw, key, generatedAt: now().toISOString(), reads });
  // Preserve every byte of the previous report, including any operator decision and evidence binding.
  if (!existing && GENERATED_DECISION.test(REPORT_HEADER)) throw new Error('Generated header must not contain a decision');
  const prefix = existing || REPORT_HEADER;
  const text = `${prefix}${prefix.endsWith('\n') ? '' : '\n'}\n${snapshot}`;
  await writeFile(output, text);
  return { appended: true, text };
}
