import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PHASE = '.planning/workstreams/lms/phases/05-apps-lms-shell';
export const MANIFEST = 'docs/contract-gaps/lms-shell-approval.md';
export const RECORDS = ['membership', 'edbright-contrast'].map(name => `docs/contract-gaps/lms-shell-${name}.md`);
export const CONTROLS = ['scripts/lms/verify-phase5-contract-batch.mjs', 'scripts/lms/verify-phase5-contract-batch.test.mjs'];
export const PLANS = Array.from({ length: 6 }, (_, i) => `05-0${i + 2}`);
export const PLAN_IDS = ['05-01', ...PLANS];
export const NO_CHANGE = [
  ...['idambox-user', 'application', 'role', 'function', 'function-api', 'idambox-job'].map(name => `apps/backend/src/api/${name}/content-types/${name}/schema.json`),
  'docs/references/idambox-csrm-role-function-api-catalogue.json',
  'apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json',
  'apps/backend/src/api/csrm-current-user/routes/access.ts',
  'packages/design-tokens/bproton.css', 'packages/design-tokens/semantic.css',
  'docs/contract-gaps/lms-endpoints-approval.md',
  'scripts/lms/verify-phase4-contract-batch.mjs', 'scripts/lms/verify-phase4-contract-batch.test.mjs',
];
export const REFERENCES = ['CONTEXT', 'UI-SPEC', 'RESEARCH', 'PLAN-INDEX', 'VALIDATION'].map(name => `${PHASE}/05-${name}.md`);
export const PREPARATION = [MANIFEST, ...RECORDS, ...CONTROLS];
const SUMMARIES = PLAN_IDS.map(id => `${PHASE}/${id}-SUMMARY.md`);
// Orchestrator workstream bookkeeping: progress/status text only, never a contract input or plan reference.
export const BOOKKEEPING = ['STATE', 'ROADMAP', 'REQUIREMENTS'].map(name => `.planning/workstreams/lms/${name}.md`);
// Phase verification reports written after implementation: reviews of the code, never contract inputs.
export const VERIFICATION_ARTEFACTS = ['UAT', 'VERIFICATION', 'REVIEW', 'SECURITY', 'UI-REVIEW'].map(name => `${PHASE}/05-${name}.md`);

/**
 * Every committed manifest version after the first approval keeps its decision and frozen content and only appends
 * progress, except that a new numbered amendment may re-bind the batch it names, and a pending batch may be approved.
 */
export function historyKept(previous, next) {
  const pa = previous.amendments ?? [], na = next.amendments ?? [];
  const keepsAmendments = same(na.slice(0, pa.length), pa);
  const appends = same((next.progress ?? []).slice(0, (previous.progress ?? []).length), previous.progress ?? []);
  const amended = na.length === pa.length + 1 && na.at(-1).priorBatchDigest === batchDigest(previous);
  const frozen = same(immutable(previous), immutable(next));
  const decisionKept = same(previous.approval, next.approval) && previous.reviewedRevision === next.reviewedRevision && previous.status === next.status;
  const approves = previous.status === 'PENDING' && next.status === 'APPROVED' && frozen;
  return keepsAmendments && appends && ((frozen && (decisionKept || approves)) || (amended && next.status === 'PENDING'));
}
const HEX = /^[a-f0-9]{64}$/, COMMIT = /^[a-f0-9]{40}$/;
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const same = (a, b) => canonical(a) === canonical(b);
function need(ok, message) { if (!ok) throw new Error(message); }
export function safePath(path) {
  need(typeof path === 'string' && path.length > 0 && !isAbsolute(path) && !/[:\\\x00-\x1f]/.test(path)
    && !path.split('/').some(p => !p || p === '.' || p === '..' || p.toLowerCase() === '.git'), 'Unsafe repository path');
}
export function parseManifest(text) {
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)];
  need(blocks.length === 1, 'Expected exactly one manifest JSON block');
  try { return JSON.parse(blocks[0][1]); } catch { throw new Error('Invalid manifest JSON'); }
}
export function planContract(text) {
  const section = text.match(/files_modified:\n([\s\S]*?)autonomous:/)?.[1];
  need(section, 'Missing plan inventory');
  const paths = [...section.matchAll(/^  - "([^"]+)"$/gm)].map(m => m[1]);
  const tasks = [...text.matchAll(/<task\s[^>]*>[\s\S]*?<\/task>/g)].map(m => {
    const paths = m[0].match(/<files>([^<]+)<\/files>/)?.[1]?.split(',').map(p => p.trim()) ?? [];
    return { paths, behaviorSha256: sha256(m[0]) };
  });
  need(paths.length && tasks.length, 'Empty plan contract');
  paths.forEach(safePath); tasks.flatMap(t => t.paths).forEach(safePath);
  need(new Set(paths).size === paths.length && same([...new Set(tasks.flatMap(t => t.paths))].sort(), [...paths].sort()), 'Task and plan inventories disagree');
  return { paths, tasks };
}
export const immutable = ({ approval, reviewedRevision, progress, status, ...batch }) => batch;
export const batchDigest = batch => sha256(canonical(immutable(batch)));
const digest = bytes => bytes === null ? null : sha256(bytes);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const attributed = value => typeof value === 'string' && value.trim().length > 0
  && !/pending|unknown|placeholder|synthetic|automatic|system|unattended/i.test(value);
export const pendingApproval = () => ({ operator: null, date: null, decision: null, wholeBatch: false,
  batchDigestConfirmed: null, recordDigestsConfirmed: null, controlDigestsConfirmed: null, planDigestsConfirmed: null });

// Read-only adapters permit prospective approval and progress testing entirely in memory.
export function verify(batch, io, mode, plan) {
  need(['pending', 'approved', 'implementation'].includes(mode), 'Unknown mode');
  need(batch.version === 1 && batch.batch === 'lms-phase5-05-01', 'Unknown batch');
  need(COMMIT.test(batch.baselineHead) && COMMIT.test(batch.baselineTree)
    && io.tree(batch.baselineHead) === batch.baselineTree, 'Invalid baseline revision/tree');
  need(io.ancestor(batch.baselineHead, io.head), 'Baseline outside current ancestry');
  need(same(batch.initialWorkingTree, {}), 'Initial tree must be clean');
  need(same(Object.keys(batch.records ?? {}).sort(), [...RECORDS].sort()), 'Incomplete record set');
  need(same(Object.keys(batch.controlDigests ?? {}).sort(), [...CONTROLS].sort()), 'Incomplete control set');
  need(same(Object.keys(batch.planDigests ?? {}).sort(), PLAN_IDS), 'Incomplete plan set');
  need(same(Object.keys(batch.referenceDigests ?? {}).sort(), [...REFERENCES].sort()), 'Incomplete reference set');
  for (const [path, expected] of Object.entries({ ...batch.records, ...batch.controlDigests, ...batch.referenceDigests })) {
    need(HEX.test(expected) && digest(io.read(path)) === expected, `Changed review input: ${path}`);
  }
  // An amendment re-binds named plans to new reviewed bytes. Each one names the batch digest of the
  // manifest at the revision the operator last reviewed, so it cannot be applied to anything else.
  const amendments = batch.amendments ?? [];
  need(Array.isArray(amendments), 'Invalid amendments');
  const amended = new Set();
  for (const [index, a] of amendments.entries()) {
    need(a && a.number === index + 1 && HEX.test(a.priorBatchDigest) && COMMIT.test(a.priorReviewedRevision)
      && Array.isArray(a.plans) && a.plans.length > 0 && a.plans.every(id => PLANS.includes(id))
      && new Set(a.plans).size === a.plans.length && typeof a.reason === 'string' && a.reason.trim().length >= 20, 'Invalid amendment');
    need(io.ancestor(batch.baselineHead, a.priorReviewedRevision) && io.ancestor(a.priorReviewedRevision, io.head)
      && (index === 0 || (amendments[index - 1].priorReviewedRevision !== a.priorReviewedRevision
        && io.ancestor(amendments[index - 1].priorReviewedRevision, a.priorReviewedRevision))), 'Amendment outside reviewed ancestry');
    const prior = io.readAt(a.priorReviewedRevision, MANIFEST);
    need(prior !== null && batchDigest(parseManifest(prior.toString())) === a.priorBatchDigest, 'Amendment does not bind the prior reviewed batch');
    a.plans.forEach(id => amended.add(id));
  }
  const amendedPlanPaths = [...amended].map(id => `${PHASE}/${id}-PLAN.md`);
  // An integration accepts operator-merged upstream commits as reviewed work (amendment 10): the exact
  // diff from..to, every file bound by its before/after digest, applied after a fixed observation count.
  const integrations = batch.integrations ?? [];
  need(Array.isArray(integrations), 'Invalid integrations');
  const guarded = new Set([...NO_CHANGE, ...PREPARATION, ...REFERENCES, ...PLAN_IDS.map(id => `${PHASE}/${id}-PLAN.md`)]);
  for (const [index, g] of integrations.entries()) {
    const previous = integrations[index - 1];
    need(g && g.number === index + 1 && COMMIT.test(g.from) && COMMIT.test(g.to) && g.from !== g.to
      && Number.isInteger(g.afterProgress) && g.afterProgress >= (previous?.afterProgress ?? 0) && g.afterProgress <= (batch.progress?.length ?? 0)
      && attributed(g.operator) && date(g.date) && typeof g.reason === 'string' && g.reason.trim().length >= 20, 'Invalid integration');
    need(io.ancestor(batch.baselineHead, g.from) && io.ancestor(g.from, g.to) && io.ancestor(g.to, io.head)
      && (!previous || io.ancestor(previous.to, g.from)), 'Integration outside current ancestry');
    const files = g.files;
    need(files && typeof files === 'object' && same(Object.keys(files).sort(), [...new Set(io.between(g.from, g.to))].sort())
      && Object.keys(files).length > 0 && g.filesSha256 === sha256(canonical(files)), 'Integration does not bind the exact commit diff');
    for (const [path, change] of Object.entries(files)) {
      safePath(path);
      need(!guarded.has(path), 'Integration touches a protected or review input');
      need(change?.before === digest(io.readAt(g.from, path)) && change?.after === digest(io.readAt(g.to, path))
        && change.before !== change.after, 'Integration file digest mismatch');
    }
  }
  const contracts = {};
  for (const id of PLAN_IDS) {
    const path = `${PHASE}/${id}-PLAN.md`, bytes = io.read(path);
    need(HEX.test(batch.planDigests[id]) && digest(bytes) === batch.planDigests[id]
      && (amended.has(id) || digest(io.readAt(batch.baselineHead, path)) === batch.planDigests[id]), `Changed plan contract: ${id}`);
    contracts[id] = planContract(bytes.toString());
  }
  need(same(Object.keys(batch.coverage ?? {}).sort(), PLANS), 'Incomplete coverage');
  for (const id of PLANS) {
    const coverage = batch.coverage[id];
    need(same(coverage.tasks, contracts[id].tasks), `Changed task behavior/scope: ${id}`);
    need(same(Object.keys(coverage.paths).sort(), [...contracts[id].paths].sort()), `Incomplete affected paths: ${id}`);
    for (const [path, records] of Object.entries(coverage.paths)) {
      safePath(path);
      need(!NO_CHANGE.includes(path), 'Protected path proposed for implementation');
      need(Array.isArray(records) && records.length && new Set(records).size === records.length, 'Invalid path coverage');
      for (const record of records) need(RECORDS.includes(record) && io.read(record).toString().includes(`\`${path}\``), `Uncovered path: ${path}`);
    }
  }
  need(HEX.test(batch.operationCoverageDigest) && sha256(canonical(batch.operationCoverage)) === batch.operationCoverageDigest
    && same(parseManifest(io.read(RECORDS[0]).toString()), batch.operationCoverage), 'Operation coverage mismatch');
  need(same(parseManifest(io.read(RECORDS[1]).toString()), batch.tokenProposal), 'Token proposal mismatch');
  const expectedPaths = [...new Set([...NO_CHANGE, ...PLANS.flatMap(id => contracts[id].paths)])].sort();
  need(same(Object.keys(batch.baselineFiles ?? {}).sort(), expectedPaths), 'Incomplete baseline surface');
  for (const path of expectedPaths) need((batch.baselineFiles[path] === null || HEX.test(batch.baselineFiles[path]))
    && digest(io.readAt(batch.baselineHead, path)) === batch.baselineFiles[path], `Baseline file mismatch: ${path}`);
  need(Array.isArray(batch.progress), 'Invalid progress');
  // Committed history cannot be rewritten either: walk every version from the first approval (WR-07).
  const history = io.manifestHistory();
  need(Array.isArray(history), 'Manifest history unavailable');
  const firstApproved = history.findIndex(version => version.status === 'APPROVED');
  if (firstApproved >= 0) for (let index = firstApproved + 1; index < history.length; index++) {
    need(historyKept(history[index - 1], history[index]), 'Rewritten committed batch history');
  }
  const recorded = io.readAt(io.head, MANIFEST);
  if (mode === 'pending') {
    // A pending amendment keeps the committed observations exactly; a first review has none.
    const kept = amendments.length > 0 && recorded !== null && same(batch.progress, parseManifest(recorded.toString()).progress);
    need(batch.status === 'PENDING' && batch.reviewedRevision === null && same(batch.approval, pendingApproval())
      && (amendments.length > 0 ? kept : batch.progress.length === 0), 'Pending mode refuses partial or synthetic approval/progress');
  } else {
    const a = batch.approval;
    need(batch.status === 'APPROVED' && COMMIT.test(batch.reviewedRevision)
      && io.ancestor(batch.baselineHead, batch.reviewedRevision) && io.ancestor(batch.reviewedRevision, io.head)
      && (amendments.length === 0 || (batch.reviewedRevision !== amendments.at(-1).priorReviewedRevision
        && io.ancestor(amendments.at(-1).priorReviewedRevision, batch.reviewedRevision))), 'Reviewed revision or approval pending');
    need(a?.decision === 'APPROVE' && a.wholeBatch === true && attributed(a.operator) && date(a.date)
      && a.batchDigestConfirmed === batchDigest(batch) && same(a.recordDigestsConfirmed, batch.records)
      && same(a.controlDigestsConfirmed, batch.controlDigests) && same(a.planDigestsConfirmed, batch.planDigests), 'Missing attributable whole-batch digest agreement');
    // Once recorded at HEAD, decision and frozen content cannot be rewritten by progress updates.
    if (recorded !== null) {
      const prior = parseManifest(recorded.toString());
      need(same(immutable(prior), immutable(batch)) && same(prior.approval, batch.approval)
        && prior.reviewedRevision === batch.reviewedRevision
        && same(batch.progress.slice(0, prior.progress.length), prior.progress), 'Rewritten recorded batch/decision/progress');
    }
  }
  const expected = { ...batch.baselineFiles };
  // Observations made before an amendment carry the digest that was approved when they were recorded.
  const digests = new Set([batchDigest(batch), ...amendments.map(a => a.priorBatchDigest)]);
  let cursorPlan = 0, cursorTask = 1;
  // Integrated files must follow the tree the observations left; bookkeeping and summaries are free text.
  const integrate = count => {
    for (const g of integrations.filter(entry => entry.afterProgress === count)) {
      for (const [path, change] of Object.entries(g.files)) {
        if (!SUMMARIES.includes(path) && !BOOKKEEPING.includes(path)) {
          const current = Object.hasOwn(expected, path) ? expected[path] : digest(io.readAt(batch.baselineHead, path));
          need(current === change.before, 'Integration does not follow the observed tree');
        }
        expected[path] = change.after;
      }
    }
  };
  for (const [index, event] of batch.progress.entries()) {
    integrate(index);
    need(event.sequence === index + 1 && event.owner === 'orchestrator' && PLANS.includes(event.plan)
      && event.plan === PLANS[cursorPlan] && event.task === cursorTask
      && ['completed', 'in-progress'].includes(event.status), 'Nonserial or unauthorized progress');
    need(COMMIT.test(event.baselineHead) && event.baselineHead === batch.baselineHead && HEX.test(event.batchDigest)
      && digests.has(event.batchDigest), 'Progress provenance mismatch');
    const files = event.files;
    need(files && Object.keys(files).length > 0 && event.diffSha256 === sha256(canonical(files)), 'Observed change digest mismatch');
    const review = event.contractReview;
    need(review?.decision === 'compatible' && attributed(review.operator) && date(review.date)
      && typeof review.acceptedBehavior === 'string' && review.acceptedBehavior.trim().length >= 20
      && review.diffSha256 === event.diffSha256, 'Explicit behavior review required');
    for (const [path, observation] of Object.entries(files)) {
      safePath(path);
      need(contracts[event.plan].tasks[event.task - 1].paths.includes(path) && !NO_CHANGE.includes(path), 'Progress outside task scope');
      need(observation.before === expected[path] && (observation.after === null || HEX.test(observation.after))
        && observation.before !== observation.after, 'Unexplained overlapping observation');
      expected[path] = observation.after;
    }
    if (event.status === 'completed') {
      cursorTask++;
      if (cursorTask > contracts[event.plan].tasks.length) { cursorPlan++; cursorTask = 1; }
    }
  }
  integrate(batch.progress.length);
  if (mode === 'implementation') {
    need(PLANS.includes(plan), 'Unknown implementation plan');
    need(plan === PLANS[cursorPlan], 'Predecessor incomplete or future-plan progress');
  }
  // All tracked modifications/deletions and all nonignored new files are judged; no prefix loophole.
  for (const path of new Set([...io.changed(batch.baselineHead), ...expectedPaths])) {
    safePath(path);
    // Amended plans are bound above by their reviewed digests instead of the baseline bytes.
    if (PREPARATION.includes(path) || SUMMARIES.includes(path) || BOOKKEEPING.includes(path) || VERIFICATION_ARTEFACTS.includes(path) || amendedPlanPaths.includes(path)) continue;
    const wanted = Object.hasOwn(expected, path) ? expected[path] : digest(io.readAt(batch.baselineHead, path));
    need(digest(io.read(path)) === wanted, `Unlisted or unexplained working-tree drift: ${path}`);
  }
  return { mode, records: RECORDS.length, progress: batch.progress.length,
    nextPlan: PLANS[cursorPlan] ?? null, nextTask: PLANS[cursorPlan] ? cursorTask : null,
    status: mode === 'pending' ? 'pending approval; no implementation authorized' : 'digest agreement and observed working tree verified' };
}

export function repositoryIO(root) {
  const base = resolve(root);
  need(realpathSync.native(base) === base, 'Symbolic repository root');
  const git = args => {
    try { return execFileSync('git', args, { cwd: base, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }); }
    catch { throw new Error('Read-only revision lookup failed'); }
  };
  const read = path => {
    safePath(path);
    let full = base;
    const parts = path.split('/');
    for (const [index, part] of parts.entries()) {
      full = join(full, part);
      let stat;
      try { stat = lstatSync(full); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
      need(!stat.isSymbolicLink() && (index === parts.length - 1 ? stat.isFile() : stat.isDirectory()), 'Refusing symbolic/non-file input');
    }
    const inside = relative(base, realpathSync.native(full));
    need(inside && !inside.startsWith('..') && !isAbsolute(inside), 'External input');
    return readFileSync(full);
  };
  const readAt = (rev, path) => {
    need(COMMIT.test(rev), 'Invalid revision'); safePath(path);
    const listing = git(['ls-tree', '-z', rev, '--', path]).toString();
    if (!listing) return null;
    need(/^100(?:644|755) /.test(listing), 'Refusing non-file revision');
    return git(['show', `${rev}:${path}`]);
  };
  const names = args => git(args).toString().split('\0').filter(Boolean);
  return { read, readAt,
    get head() { return git(['rev-parse', 'HEAD']).toString().trim(); },
    tree: rev => { need(COMMIT.test(rev), 'Invalid revision'); return git(['rev-parse', `${rev}^{tree}`]).toString().trim(); },
    ancestor: (a, b) => { need(COMMIT.test(a) && COMMIT.test(b), 'Invalid ancestry revision');
      try { git(['merge-base', '--is-ancestor', a, b]); return true; } catch { return false; } },
    changed: rev => { need(COMMIT.test(rev), 'Invalid diff revision'); return [
      ...names(['diff', '--name-only', '--no-ext-diff', '--no-renames', '-z', rev, '--']),
      ...names(['ls-files', '--others', '--exclude-standard', '-z']),
    ]; },
    manifestHistory: () => names(['log', '--format=%H%x00', '--reverse', '--', MANIFEST]).map(commit => commit.trim()).filter(Boolean)
      .map(commit => parseManifest(readAt(commit, MANIFEST).toString())),
    between: (from, to) => { need(COMMIT.test(from) && COMMIT.test(to), 'Invalid diff revision');
      return names(['diff', '--name-only', '--no-ext-diff', '--no-renames', '-z', from, to, '--']); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    need((args.length === 1 && ['--pending', '--approved'].includes(args[0]))
      || (args.length === 2 && args[0] === '--implementation' && PLANS.includes(args[1])),
    'Usage: --pending | --approved | --implementation 05-NN');
    const io = repositoryIO(process.cwd());
    const bytes = io.read(MANIFEST);
    need(bytes !== null, 'Missing approval manifest');
    console.log(JSON.stringify(verify(parseManifest(bytes.toString()), io, args[0].slice(2), args[1])));
  } catch (error) {
    // Fixed diagnostics avoid echoing revision stderr or contract contents.
    console.error(`Contract batch refused: ${error.message}`);
    process.exitCode = 1;
  }
}
