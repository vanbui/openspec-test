import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PHASE = '.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner';
export const MANIFEST = 'docs/contract-gaps/lms-platform-packages-approval.md';
export const RECORDS = ['jobs', 'keycloak-transition', 'web-packages', 'delivery']
  .map(name => `docs/contract-gaps/lms-platform-${name}.md`);
export const CONTROLS = ['scripts/lms/verify-phase2-contract-batch.mjs', 'scripts/lms/verify-phase2-contract-batch.test.mjs'];
// The undeployed outbox schema is a covered deletion in 02-13, not a no-change input.
// IdamBoxUser has no inverse outbox relation and remains byte-identical.
export const NO_CHANGE = ['apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json'];
// Drift is judged on the batch's contract surface only, so unrelated repository work
// (for example a merge from the default branch) does not invalidate the batch.
const SURFACE_PREFIXES = ['packages/', 'apps/backend/src/api/', 'apps/backend/src/platform/', 'docs/references/'];
const SURFACE_FILES = ['pnpm-workspace.yaml', 'pnpm-lock.yaml'];
const MUTABLE = [MANIFEST, `${PHASE}/02-01-SUMMARY.md`, '.planning/workstreams/lms/STATE.md'];
const HEX = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
export const sha256 = value => createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
const same = (a, b) => canonical(a) === canonical(b);
function need(ok, message) { if (!ok) throw new Error(message); }
function safePath(path) {
  need(typeof path === 'string' && path.length > 0 && !path.startsWith('/') && !path.includes('\\')
    && !path.split('/').some(part => part === '..' || part === '.' || part === '') && !path.startsWith('.git/'), 'Unsafe repository path');
}
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export function parseManifest(text) {
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)];
  need(blocks.length === 1, 'Expected exactly one manifest JSON block');
  return JSON.parse(blocks[0][1]);
}
export function immutable(batch) {
  const { approval, reviewedRevision, progress, ...frozen } = batch;
  return frozen;
}
export function taskPaths(text, task) {
  const tasks = [...text.matchAll(/<task\s[^>]*>[\s\S]*?<\/task>/g)];
  const files = tasks[task - 1]?.[0].match(/<files>([^<]+)<\/files>/)?.[1];
  need(files, 'Unknown task file scope');
  return files.split(',').map(path => path.trim());
}
export function planPaths(text) {
  const section = text.split('files_modified:')[1]?.split('autonomous:')[0];
  need(section, 'Missing plan file inventory');
  return [...section.matchAll(/^  - "([^"]+)"$/gm)].map(match => match[1]);
}

// read/readAt/diff/ancestor are read-only adapters. Tests inject safe in-memory revisions.
export function verify(batch, io, mode, plan) {
  need(['pending', 'approved', 'implementation'].includes(mode), 'Unknown mode');
  need(batch.version === 1 && batch.batch === 'lms-phase2-02-01', 'Unknown batch');
  need(COMMIT.test(batch.baselineHead) && COMMIT.test(batch.baselineTree), 'Invalid baseline revision/tree');
  need(io.tree(batch.baselineHead) === batch.baselineTree, 'Baseline tree mismatch');
  need(same(batch.initialWorkingTree, {}), 'This batch requires the recorded clean initial working tree');
  need(same(Object.keys(batch.records).sort(), [...RECORDS].sort()), 'Expected exactly four records');
  for (const path of RECORDS) {
    need(HEX.test(batch.records[path]), 'Invalid record digest');
    const bytes = io.read(path);
    need(bytes !== null && sha256(bytes) === batch.records[path], `Missing or changed record: ${path}`);
    const text = bytes.toString();
    need(['csrm', 'lms', 'iam'].every(app => text.includes(app)) && text.includes('pending whole-batch approval'), `Incomplete record: ${path}`);
  }
  need(same(Object.keys(batch.controlDigests).sort(), [...CONTROLS].sort()), 'Missing verifier controls');
  for (const path of CONTROLS) need(sha256(io.read(path) ?? '') === batch.controlDigests[path], `Changed verifier control: ${path}`);
  const plans = Array.from({ length: 16 }, (_, index) => `02-${String(index + 3).padStart(2, '0')}`);
  need(same(Object.keys(batch.coverage).sort(), plans), 'Incomplete plan coverage');
  const paths = new Set(NO_CHANGE);
  for (const id of plans) {
    const scope = batch.coverage[id];
    const original = io.read(`${PHASE}/${id}-PLAN.md`);
    need(original !== null && sha256(original) === batch.planDigests[id], `Changed plan contract: ${id}`);
    need(same(Object.keys(scope).sort(), planPaths(original.toString()).sort()), `Incomplete affected paths: ${id}`);
    for (const [path, records] of Object.entries(scope)) {
      safePath(path); paths.add(path);
      need(records.length > 0 && new Set(records).size === records.length, 'Invalid record coverage');
      for (const record of records) need(RECORDS.includes(record) && io.read(record).toString().includes(`\`${path}\``), `Uncovered path: ${path}`);
    }
  }
  need(same(Object.keys(batch.baselineFiles).sort(), [...paths].sort()), 'Incomplete baseline files');
  for (const path of paths) {
    const value = batch.baselineFiles[path];
    need(value === null || HEX.test(value), `Invalid baseline digest: ${path}`);
    const initial = io.readAt(batch.baselineHead, path);
    need(value === (initial === null ? null : sha256(initial)), `Baseline file mismatch: ${path}`);
  }
  const a = batch.approval;
  if (mode === 'pending') {
    need(batch.reviewedRevision === 'PENDING_REVIEW_COMMIT' || COMMIT.test(batch.reviewedRevision), 'Invalid reviewed revision placeholder');
    need(same(a, { operator: 'pending', date: 'pending', decision: 'pending', wholeBatch: false, recordDigestsConfirmed: 'pending' }), 'Pending mode refuses synthetic or partial approval');
    need(batch.progress.length === 0, 'Pending batch cannot have implementation progress');
  } else {
    need(COMMIT.test(batch.reviewedRevision), 'Reviewed revision pending; approval cannot pass');
    need(a.decision === 'APPROVE' && typeof a.operator === 'string' && a.operator.trim().length > 0
      && !/pending|unknown|placeholder/i.test(a.operator) && date(a.date) && a.wholeBatch === true
      && same(a.recordDigestsConfirmed, batch.records), 'Missing complete operator approval');
    need(io.ancestor(batch.baselineHead, batch.reviewedRevision) && io.ancestor(batch.reviewedRevision, io.head), 'Reviewed revision is not in current ancestry');
    const reviewed = parseManifest(io.readAt(batch.reviewedRevision, MANIFEST)?.toString() ?? '');
    need(same(immutable(batch), immutable(reviewed)), 'Material contract/baseline amendment requires renewed review');
    for (const path of [...RECORDS, ...CONTROLS]) {
      need(sha256(io.readAt(batch.reviewedRevision, path) ?? '') === (batch.records[path] ?? batch.controlDigests[path]), `Reviewed bytes mismatch: ${path}`);
    }
  }
  const committedManifest = io.readAt(io.head, MANIFEST);
  if (mode !== 'pending' && committedManifest !== null) {
    const recorded = parseManifest(committedManifest.toString()).progress;
    need(Array.isArray(recorded) && same(batch.progress.slice(0, recorded.length), recorded), 'Progress must append to committed observations');
  }
  if (mode === 'approved') return { mode, records: RECORDS.length, status: 'approval verified; implementation tree not required to equal baseline' };
  if (mode === 'implementation') need(plans.includes(plan), 'Unknown implementation plan');
  const expected = { ...batch.baselineFiles };
  // An approved amendment re-reviews the batch after progress exists; observations then chain
  // from the earlier reviewed revision, which must lie between the baseline and the current one.
  // Pending batches hold no progress, so only an approved batch has a base to check.
  const progressBase = mode === 'pending' ? batch.reviewedRevision : batch.progressBase ?? batch.reviewedRevision;
  if (mode !== 'pending') need(COMMIT.test(progressBase) && io.ancestor(batch.baselineHead, progressBase)
    && io.ancestor(progressBase, batch.reviewedRevision), 'Invalid progress base');
  let lastRevision = progressBase;
  let lastRank = 0;
  const covered = new Set([...NO_CHANGE, ...Object.values(batch.coverage).flatMap(paths => Object.keys(paths))]);
  const onSurface = path => covered.has(path) || SURFACE_FILES.includes(path) || SURFACE_PREFIXES.some(prefix => path.startsWith(prefix));
  const reviewed = (review, diffSha256) => review?.decision === 'compatible' && typeof review.operator === 'string' && review.operator.trim()
    && !/pending|unknown|placeholder/i.test(review.operator) && date(review.date)
    && typeof review.acceptedBehavior === 'string' && review.acceptedBehavior.trim().length >= 20
    && review.diffSha256 === diffSha256;
  // An approved merge from the default branch re-anchors the surface files it brought in. It must be a
  // two-parent merge on top of the recorded progress whose surface files equal the merged branch's bytes.
  // Reviewed corrections may follow it, each a single commit that brings merged code onto the batch's
  // approved contracts; they change only files the merge brought in or the batch covers.
  const integrations = batch.integrations ?? [];
  need(Array.isArray(integrations) && integrations.every((item, index) => Number.isInteger(item?.afterSequence)
    && item.afterSequence >= (integrations[index - 1]?.afterSequence ?? 0) && item.afterSequence <= batch.progress.length), 'Invalid integrations');
  let nextIntegration = 0;
  const digestAt = (rev, path) => { const bytes = io.readAt(rev, path); return bytes === null ? null : sha256(bytes); };
  const integrate = ({ revision, firstParent, source, files, diffSha256, contractReview, corrections = [] }) => {
    need([revision, firstParent, source].every(value => COMMIT.test(value)) && same(io.parents(revision), [firstParent, source])
      && io.ancestor(lastRevision, firstParent) && io.ancestor(revision, io.head), 'Integration revision ancestry mismatch');
    const patch = io.diff(firstParent, revision);
    const paths = patch.paths.filter(path => onSurface(path) || Object.hasOwn(expected, path)).sort();
    need(diffSha256 === sha256(patch.bytes) && paths.length > 0 && files && same(paths, Object.keys(files).sort()), 'Integration diff mismatch');
    need(reviewed(contractReview, diffSha256), 'Explicit integration review required');
    for (const path of paths) {
      safePath(path);
      const observation = files[path];
      const baseline = io.readAt(batch.baselineHead, path);
      const anchored = Object.hasOwn(expected, path) ? expected[path] : baseline === null ? null : sha256(baseline);
      need(observation.before === anchored && observation.before === digestAt(firstParent, path)
        && observation.after === digestAt(revision, path) && observation.after === digestAt(source, path), `Unexplained integration change: ${path}`);
      expected[path] = observation.after;
    }
    lastRevision = revision;
    need(Array.isArray(corrections), 'Invalid integration corrections');
    for (const correction of corrections) {
      need(COMMIT.test(correction?.parent) && COMMIT.test(correction.revision) && same(io.parents(correction.revision), [correction.parent])
        && io.ancestor(lastRevision, correction.parent) && io.ancestor(correction.revision, io.head), 'Correction revision ancestry mismatch');
      const fix = io.diff(correction.parent, correction.revision);
      need(correction.diffSha256 === sha256(fix.bytes) && fix.paths.length > 0 && correction.files
        && same([...fix.paths].sort(), Object.keys(correction.files).sort()), 'Correction diff mismatch');
      need(reviewed(correction.contractReview, correction.diffSha256), 'Explicit correction review required');
      for (const [path, observation] of Object.entries(correction.files)) {
        safePath(path);
        need((Object.hasOwn(files, path) || covered.has(path)) && !NO_CHANGE.includes(path), `Unapproved correction path: ${path}`);
        const baseline = io.readAt(batch.baselineHead, path);
        const anchored = Object.hasOwn(expected, path) ? expected[path] : baseline === null ? null : sha256(baseline);
        need(observation.before === anchored && observation.before === digestAt(correction.parent, path)
          && observation.after === digestAt(correction.revision, path), `Unexplained correction change: ${path}`);
        expected[path] = observation.after;
      }
      lastRevision = correction.revision;
    }
  };
  for (const [index, event] of batch.progress.entries()) {
    while (integrations[nextIntegration]?.afterSequence === index) integrate(integrations[nextIntegration++]);
    need(event.sequence === index + 1 && plans.includes(event.plan) && Number.isInteger(event.task) && event.task > 0
      && ['completed', 'in-progress'].includes(event.status), 'Invalid sequenced progress');
    const rank = Number(event.plan.slice(3)) * 1000 + event.task;
    need(rank >= lastRank && (event.status !== 'in-progress' || index === batch.progress.length - 1), 'Nonserial progress');
    need(Number(event.plan.slice(3)) <= Number(plan.slice(3)), 'Progress belongs to a later plan');
    need(COMMIT.test(event.parent) && COMMIT.test(event.revision) && event.parent !== event.revision
      && io.ancestor(lastRevision, event.parent) && io.ancestor(event.revision, io.head), 'Progress revision ancestry mismatch');
    const taskScope = taskPaths(io.read(`${PHASE}/${event.plan}-PLAN.md`).toString(), event.task);
    const patch = io.diff(event.parent, event.revision);
    need(event.diffSha256 === sha256(patch.bytes) && patch.paths.length > 0
      && same([...patch.paths].sort(), Object.keys(event.files).sort()), 'Observed diff mismatch');
    need(reviewed(event.contractReview, event.diffSha256), 'Explicit behavior review required; path membership is insufficient');
    for (const [path, observation] of Object.entries(event.files)) {
      safePath(path);
      need(Object.hasOwn(batch.coverage[event.plan], path) && taskScope.includes(path) && !NO_CHANGE.includes(path), `Unapproved progress path: ${path}`);
      const before = io.readAt(event.parent, path), after = io.readAt(event.revision, path);
      const beforeDigest = before === null ? null : sha256(before), afterDigest = after === null ? null : sha256(after);
      need(observation.before === expected[path] && observation.before === beforeDigest && observation.after === afterDigest,
        `Unexplained overlapping change: ${path}`);
      expected[path] = observation.after;
    }
    lastRevision = event.revision; lastRank = rank;
  }
  while (nextIntegration < integrations.length) integrate(integrations[nextIntegration++]);
  // Include changed/deleted tracked files and new untracked files. Ignored runtime evidence is not a contract input.
  for (const path of new Set([...io.changed(batch.baselineHead), ...Object.keys(expected)])) {
    safePath(path);
    if ([...RECORDS, ...CONTROLS, ...MUTABLE].includes(path)) continue;
    if (!onSurface(path) && !Object.hasOwn(expected, path)) continue;
    const bytes = io.read(path), actual = bytes === null ? null : sha256(bytes);
    const baseline = io.readAt(batch.baselineHead, path);
    const wanted = Object.hasOwn(expected, path) ? expected[path] : baseline === null ? null : sha256(baseline);
    need(actual === wanted, `Unlisted or unexplained working-tree drift: ${path}`);
  }
  return { mode, records: RECORDS.length, progress: batch.progress.length,
    status: mode === 'pending' ? 'pending approval; no implementation authorized' : `scoped pre-task drift check passed for ${plan}` };
}

export function repositoryIO(root) {
  const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const read = path => {
    safePath(path);
    const full = resolve(root, path);
    if (!existsSync(full)) return null;
    need(!lstatSync(full).isSymbolicLink() && !relative(root, realpathSync(full)).startsWith('..'), 'Refusing external/symbolic input');
    return readFileSync(full);
  };
  const readAt = (rev, path) => {
    need(COMMIT.test(rev), 'Invalid revision'); safePath(path);
    const listing = git(['ls-tree', '-z', rev, '--', path]).toString();
    if (!listing) return null;
    need(listing.startsWith('100644 ') || listing.startsWith('100755 '), 'Refusing non-file revision input');
    return git(['show', `${rev}:${path}`]);
  };
  const names = args => git(args).toString().split('\0').filter(Boolean);
  return { read, readAt, head: git(['rev-parse', 'HEAD']).toString().trim(),
    tree: rev => { need(COMMIT.test(rev), 'Invalid revision'); return git(['rev-parse', `${rev}^{tree}`]).toString().trim(); },
    parents: rev => { need(COMMIT.test(rev), 'Invalid revision'); return git(['rev-list', '--parents', '-n', '1', rev]).toString().trim().split(' ').slice(1); },
    ancestor: (a, b) => { try { git(['merge-base', '--is-ancestor', a, b]); return true; } catch { return false; } },
    changed: rev => [...names(['diff', '--name-only', '--no-renames', '-z', rev, '--']), ...names(['ls-files', '--others', '--exclude-standard', '-z'])],
    diff: (parent, revision) => ({ paths: names(['diff', '--name-only', '--no-renames', '-z', parent, revision, '--']),
      bytes: git(['diff', '--binary', '--no-ext-diff', '--no-textconv', '--no-renames', parent, revision, '--']) }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    need((args.length === 1 && ['--pending', '--approved'].includes(args[0]))
      || (args.length === 2 && args[0] === '--implementation' && /^02-\d{2}$/.test(args[1])),
    'Usage: --pending | --approved | --implementation 02-NN');
    const root = process.cwd();
    const io = repositoryIO(root);
    const batch = parseManifest(io.read(MANIFEST).toString());
    console.log(JSON.stringify(verify(batch, io, args[0].slice(2), args[1])));
  } catch (error) {
    // Never print git stderr, file contents or environment values.
    console.error(`Contract batch refused: ${error.message}`);
    process.exitCode = 1;
  }
}
