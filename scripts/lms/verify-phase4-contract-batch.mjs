import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PHASE = '.planning/workstreams/lms/phases/04-lms-endpoints-and-the-openapi-contract';
export const MANIFEST = 'docs/contract-gaps/lms-endpoints-approval.md';
export const RECORDS = ['endpoint-contract', 'endpoint-scope-media', 'writing-transitions', 'attempt-grading', 'practice-progress-api', 'public-enrolment-api', 'endpoint-verification']
  .map(name => `docs/contract-gaps/lms-${name}.md`);
export const CONTROLS = ['scripts/lms/verify-phase4-contract-batch.mjs', 'scripts/lms/verify-phase4-contract-batch.test.mjs'];
export const BATCH = 'lms-phase4-04-01';
// Plans 04-02..04-17 implement the batch; 04-01 prepares it and is not an implementation plan.
export const PLANS = Array.from({ length: 16 }, (_, index) => `04-${String(index + 2).padStart(2, '0')}`);
// Historical accepted records and controls, platform identity schemas and CSRM grants remain immutable.
export const NO_CHANGE = [
  ...['idambox-user', 'application', 'role', 'function', 'function-api', 'idambox-job']
    .map(name => `apps/backend/src/api/${name}/content-types/${name}/schema.json`),
  'docs/references/idambox-csrm-role-function-api-catalogue.json',
  'apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json',
  'docs/contract-gaps/lms-domain-model-approval.md',
  'apps/backend/src/api/csrm-current-user/routes/access.ts',
  'scripts/lms/verify-phase3-contract-batch.mjs',
  'scripts/lms/verify-phase3-contract-batch.test.mjs',
  ...['jdl', 'academic-content', 'writing-tests', 'practice-people-audit', 'seeds-people', 'record-scope', 'invariants-indexes']
    .map(name => `docs/contract-gaps/lms-domain-${name}.md`),
];
// Drift is judged on the batch's contract surface only, so unrelated repository work
// (for example a merge from the default branch) does not invalidate the batch.
const SURFACE_PREFIXES = ['apps/backend/src/api/', 'apps/backend/src/components/', 'apps/backend/src/lms/', 'apps/backend/src/bootstrap/',
  'apps/backend/src/policies/', 'apps/backend/src/keycloak/', 'apps/backend/src/platform/', 'apps/backend/types/generated/',
  'docs/references/', 'docker/keycloak/import/', 'apps/backend/tests/', 'apps/backend/src/iam/', 'packages/online-test-grading/', 'scripts/lms/', 'apps/csrm/src/lib/api/generated/'];
const SURFACE_FILES = ['apps/backend/src/index.ts', 'apps/backend/.env.example', 'apps/backend/package.json', 'pnpm-lock.yaml'];
const MUTABLE = [MANIFEST, ...['01', ...PLANS.map(id => id.slice(3))].map(id => `${PHASE}/04-${id}-SUMMARY.md`)];
const HEX = /^[a-f0-9]{64}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const WORDS = [/\bcsrm\b/, /\blms\b/, /\biam\b/];
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
const same = (a, b) => canonical(a) === canonical(b);
function need(ok, message) { if (!ok) throw new Error(message); }
export function safePath(path) {
  need(typeof path === 'string' && path.length > 0 && !path.startsWith('/') && !/^[A-Za-z]:/.test(path) && path !== '.git' && !path.includes('\\')
    && !path.split('/').some(part => part === '..' || part === '.' || part === '') && !path.startsWith('.git/'), 'Unsafe repository path');
}
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const attributed = operator => typeof operator === 'string' && operator.trim().length > 0 && !/pending|unknown|placeholder/i.test(operator);
export function parseManifest(text) {
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)];
  need(blocks.length === 1, 'Expected exactly one manifest JSON block');
  // A parse error would quote manifest bytes; report a fixed message instead.
  try { return JSON.parse(blocks[0][1]); } catch { throw new Error('Invalid manifest JSON'); }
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
  need(batch.version === 1 && batch.batch === BATCH, 'Unknown batch');
  need(COMMIT.test(batch.baselineHead) && COMMIT.test(batch.baselineTree), 'Invalid baseline revision/tree');
  need(io.tree(batch.baselineHead) === batch.baselineTree, 'Baseline tree mismatch');
  need(same(batch.initialWorkingTree, {}), 'This batch requires the recorded clean initial working tree');
  need(same(Object.keys(batch.records ?? {}).sort(), [...RECORDS].sort()), 'Expected exactly seven records');
  for (const path of RECORDS) {
    need(HEX.test(batch.records[path]), 'Invalid record digest');
    const bytes = io.read(path);
    need(bytes !== null && sha256(bytes) === batch.records[path], `Missing or changed record: ${path}`);
    const text = bytes.toString();
    need(WORDS.every(word => word.test(text)) && text.includes('pending whole-batch approval'), `Incomplete record: ${path}`);
  }
  need(same(Object.keys(batch.controlDigests ?? {}).sort(), [...CONTROLS].sort()), 'Missing verifier controls');
  for (const path of CONTROLS) need(sha256(io.read(path) ?? '') === batch.controlDigests[path], `Changed verifier control: ${path}`);
  need(same(Object.keys(batch.planDigests ?? {}).sort(), PLANS), 'Expected exactly sixteen implementation plans 04-02..04-17');
  need(same(Object.keys(batch.coverage ?? {}).sort(), PLANS), 'Incomplete plan coverage');
  const paths = new Set(NO_CHANGE);
  for (const id of PLANS) {
    const scope = batch.coverage[id];
    const original = io.read(`${PHASE}/${id}-PLAN.md`);
    need(HEX.test(batch.planDigests[id]) && original !== null && sha256(original) === batch.planDigests[id], `Changed plan contract: ${id}`);
    need(same(Object.keys(scope).sort(), planPaths(original.toString()).sort()), `Incomplete affected paths: ${id}`);
    for (const [path, records] of Object.entries(scope)) {
      safePath(path); paths.add(path);
      need(!NO_CHANGE.includes(path), `No-change path listed as affected: ${path}`);
      need(Array.isArray(records) && records.length > 0 && new Set(records).size === records.length, 'Invalid record coverage');
      for (const record of records) need(RECORDS.includes(record) && io.read(record).toString().includes(`\`${path}\``), `Uncovered path: ${path}`);
    }
  }
  need(same(Object.keys(batch.baselineFiles ?? {}).sort(), [...paths].sort()), 'Incomplete baseline files');
  for (const path of paths) {
    const value = batch.baselineFiles[path];
    need(value === null || HEX.test(value), `Invalid baseline digest: ${path}`);
    const initial = io.readAt(batch.baselineHead, path);
    need(value === (initial === null ? null : sha256(initial)), `Baseline file mismatch: ${path}`);
  }
  const coverage = batch.operationCoverage;
  need(coverage && Array.isArray(coverage.operations) && coverage.operations.length === 47
    && Array.isArray(coverage.sourceHandlers) && coverage.sourceHandlers.length === 38, 'Incomplete operation/source coverage');
  need(HEX.test(batch.operationCoverageDigest) && sha256(canonical(coverage)) === batch.operationCoverageDigest,
    'Changed operation coverage digest');
  need(same(parseManifest(io.read(RECORDS[0]).toString()), coverage), 'Operation coverage differs from exact review record');
  const operationKeys = new Set(), operationIds = new Set(), apiIds = new Set(), sourcePaths = new Set();
  for (const [index, op] of coverage.operations.entries()) {
    need(op && op.row === String(index + 1).padStart(2, '0') && ['GET', 'POST', 'PUT'].includes(op.method)
      && typeof op.path === 'string' && op.path.startsWith('/') && !op.path.includes('..')
      && typeof op.operationId === 'string' && op.operationId.length > 0
      && !operationIds.has(op.operationId) && !operationKeys.has(`${op.method}:${op.path}`), 'Invalid or duplicate operation coverage');
    operationKeys.add(`${op.method}:${op.path}`); operationIds.add(op.operationId);
    need(PLANS.includes(op.ownerPlan) && op.scope && typeof op.scope === 'object'
      && typeof op.projection === 'string' && op.projection.length > 0
      && Array.isArray(op.role) && op.role.length > 0 && op.query && op.parameters && op.response
      && Object.hasOwn(op, 'request') && typeof op.security === 'string', 'Incomplete operation coverage');
    for (const field of ['routeFiles', 'httpTests']) {
      need(Array.isArray(op[field]) && op[field].length > 0, 'Missing operation path/test coverage');
      for (const path of op[field]) { safePath(path); need(paths.has(path), 'Uncovered operation path/test coverage'); }
    }
    if (index < 43) {
      need(typeof op.functionAPI === 'string' && !apiIds.has(op.functionAPI)
        && op.security === 'idamboxKeycloakBearer' && op.role.every(role => ['Student', 'Tutor'].includes(role)),
      'Invalid protected operation coverage');
      apiIds.add(op.functionAPI);
    } else need(op.functionAPI === null && same(op.role, index < 46 ? ['public'] : ['admin'])
      && op.security === (index < 46 ? 'public security: []' : 'admin session + admin::lms.enrolment.approve'),
    'Invalid public/admin operation coverage');
  }
  for (const source of coverage.sourceHandlers) {
    safePath(source.path);
    need(source.path.startsWith('apps/web/src/app/api/') && source.path.endsWith('/route.ts')
      && !sourcePaths.has(source.path) && HEX.test(source.sha256) && typeof source.disposition === 'string'
      && source.disposition.length > 0 && Array.isArray(source.rows)
      && source.rows.every(row => coverage.operations.some(op => op.row === row)), 'Invalid source handler coverage');
    sourcePaths.add(source.path);
  }
  const a = batch.approval ?? {};
  if (mode === 'pending') {
    need(batch.reviewedRevision === 'PENDING_REVIEW_COMMIT' || COMMIT.test(batch.reviewedRevision), 'Invalid reviewed revision placeholder');
    need(same(a, { operator: 'pending', date: 'pending', decision: 'pending', wholeBatch: false, recordDigestsConfirmed: 'pending' }), 'Pending mode refuses synthetic or partial approval');
    need(Array.isArray(batch.progress) && batch.progress.length === 0, 'Pending batch cannot have implementation progress');
  } else {
    need(COMMIT.test(batch.reviewedRevision), 'Reviewed revision pending; approval cannot pass');
    need(a.decision === 'APPROVE' && attributed(a.operator) && date(a.date) && a.wholeBatch === true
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
  if (mode === 'implementation') need(PLANS.includes(plan), 'Unknown implementation plan');
  const expected = { ...batch.baselineFiles };
  // An approved amendment re-reviews the batch after progress exists; observations then chain
  // from the earlier reviewed revision, which must lie between the baseline and the current one.
  // Pending batches hold no progress, so only an approved batch has a base to check.
  const progressBase = mode === 'pending' ? batch.reviewedRevision : batch.progressBase ?? batch.reviewedRevision;
  if (mode !== 'pending') need(COMMIT.test(progressBase) && io.ancestor(batch.baselineHead, progressBase)
    && io.ancestor(progressBase, batch.reviewedRevision), 'Invalid progress base');
  let lastRevision = progressBase;
  let lastRank = 0;
  const covered = new Set([...NO_CHANGE, ...Object.values(batch.coverage).flatMap(scope => Object.keys(scope))]);
  const onSurface = path => covered.has(path) || SURFACE_FILES.includes(path) || SURFACE_PREFIXES.some(prefix => path.startsWith(prefix));
  const reviewed = (review, diffSha256) => review?.decision === 'compatible' && attributed(review.operator) && date(review.date)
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
    const changedPaths = patch.paths.filter(path => onSurface(path) || Object.hasOwn(expected, path)).sort();
    need(diffSha256 === sha256(patch.bytes) && changedPaths.length > 0 && files && same(changedPaths, Object.keys(files).sort()), 'Integration diff mismatch');
    need(reviewed(contractReview, diffSha256), 'Explicit integration review required');
    for (const path of changedPaths) {
      safePath(path);
      need(!NO_CHANGE.includes(path), `Protected no-change integration path: ${path}`);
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
    need(event.sequence === index + 1 && PLANS.includes(event.plan) && Number.isInteger(event.task) && event.task > 0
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
  const git = args => {
    // A failed git command's message would carry git stderr; report a fixed message instead.
    try { return execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { throw new Error('Git command failed'); }
  };
  const read = path => {
    safePath(path);
    const full = resolve(root, path);
    if (!existsSync(full)) return null;
    const inside = relative(realpathSync.native(root), realpathSync.native(full));
    need(!lstatSync(full).isSymbolicLink() && lstatSync(full).isFile() && inside.length > 0
      && !inside.startsWith('..') && !isAbsolute(inside), 'Refusing external/symbolic input');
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
  return { read, readAt,
    // Resolved on use, so a repository-less root can still be read (the symbolic-link test does that).
    get head() { return git(['rev-parse', 'HEAD']).toString().trim(); },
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
      || (args.length === 2 && args[0] === '--implementation' && /^04-\d{2}$/.test(args[1])),
    'Usage: --pending | --approved | --implementation 04-NN');
    const root = process.cwd();
    const io = repositoryIO(root);
    const manifest = io.read(MANIFEST);
    need(manifest !== null, 'Missing approval manifest');
    const batch = parseManifest(manifest.toString());
    console.log(JSON.stringify(verify(batch, io, args[0].slice(2), args[1])));
  } catch (error) {
    // Never print git stderr, file contents or environment values.
    console.error(`Contract batch refused: ${error.message}`);
    process.exitCode = 1;
  }
}
