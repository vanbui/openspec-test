import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PHASE = '.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner';
export const MANIFEST = 'docs/contract-gaps/lms-platform-packages-approval.md';
const COMMIT = /^[a-f0-9]{40}$/;
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function safePath(path) {
  if (typeof path !== 'string' || !path || /[\\:\x00-\x1f]/.test(path)
    || path.split('/').some(part => !part || part === '.' || part === '..' || part === '.git' || /^\.env(?:\.|$)/i.test(part))) {
    throw new Error('Unsafe or environment-file input refused');
  }
}
const need = (ok, reason) => { if (!ok) throw new Error(reason); };

// Only committed regular blobs are readable. There is deliberately no filesystem,
// process runner, network, environment lookup, or working-tree fallback in this IO.
// git listing operations inspect names/object ids without reading environment blobs.
export function repositoryIO(root, execute = execFileSync) {
  const git = args => execute('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const revision = rev => { need(COMMIT.test(rev), 'Invalid revision'); return rev; };
  const head = git(['rev-parse', '--verify', 'HEAD^{commit}']).toString().trim();
  revision(head);
  const entries = (rev, paths) => git(['ls-tree', '-r', '-z', revision(rev), '--', ...paths]).toString().split('\0').filter(Boolean);
  return {
    head,
    resolve: ref => {
      need(/^[a-f0-9]{8,40}$/.test(ref), 'Invalid revision reference');
      return revision(git(['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim());
    },
    tree: rev => git(['rev-parse', `${revision(rev)}^{tree}`]).toString().trim(),
    ancestor: (a, b) => { try { git(['merge-base', '--is-ancestor', revision(a), revision(b)]); return true; } catch { return false; } },
    readAt: (rev, path) => {
      safePath(path);
      const found = entries(rev, [path]);
      if (!found.length) return null;
      need(found.length === 1 && /^100(?:644|755) blob [a-f0-9]{40}\t/.test(found[0])
        && found[0].split('\t')[1] === path, 'Non-regular committed input refused');
      return git(['show', `${revision(rev)}:${path}`]);
    },
    inventory: (rev, paths) => {
      paths.forEach(safePath);
      return entries(rev, paths).sort().join('\n');
    },
  };
}

const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
export const ids = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`);
export const REQUIRED = [...ids('PKG', 8), ...ids('P2', 25)];
export function audit(model, io) {
  const results = [];
  const add = (id, status, reason) => results.push({ id, status, reason });
  const check = (id, action) => {
    try { action(); } catch { add(id, 'FAILED', 'Committed evidence missing, changed, unsafe or revision/tree invalid; review the pinned inventory.'); }
  };
  check('MODEL', () => {
    need(model.version === 1 && COMMIT.test(model.revision) && COMMIT.test(model.tree), 'Invalid model');
    need(io.tree(model.revision) === model.tree && io.ancestor(model.revision, io.head), 'Stale revision');
    need(Array.isArray(model.items) && new Set(model.items.map(x => x.id)).size === model.items.length, 'Duplicate items');
    need(REQUIRED.every(id => model.items.some(item => item.id === id)), 'Incomplete coverage');
    need(Object.keys(model.sources).length >= 35 && model.inventoryPaths.length > 0, 'Empty inventory');
    need(ids('02', 17).every(id => Object.hasOwn(model.sources, `${PHASE}/${id}-SUMMARY.md`)), 'Missing summary inventory');
    need(model.measurements.length >= 17 && model.measurements.every(entry => COMMIT.test(entry.revision)
      && COMMIT.test(entry.tree)), 'Incomplete measured revisions');
  });
  if (results.length) return results;
  // Snapshot pinning is conservative: even a new summary requires a deliberate
  // evidence review and a new model. Merely writing PASS into prose cannot clear it.
  for (const [path, digest] of Object.entries(model.sources)) check(`SOURCE:${path}`, () => {
    safePath(path);
    // The manifest grows by one observation per recorded task, so it is pinned append-only under CONTRACT.
    if (path === MANIFEST) return need(digest === 'append-only', 'Manifest must be pinned append-only');
    const bytes = io.readAt(io.head, path);
    need(bytes !== null && sha256(bytes) === digest, 'Missing or changed evidence');
  });
  check('SURFACE', () => {
    need(sha256(io.inventory(io.head, model.inventoryPaths)) === model.inventorySha256, 'Unreviewed committed drift');
  });
  for (const measurement of model.measurements) check(measurement.id, () => {
    need(io.resolve(measurement.ref) === measurement.revision
      && io.tree(measurement.revision) === measurement.tree
      && io.ancestor(measurement.revision, io.head), 'Invalid measured tree');
  });
  check('CONTRACT', () => {
    const text = io.readAt(io.head, MANIFEST)?.toString() ?? '';
    const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)];
    need(blocks.length === 1, 'Missing manifest');
    const batch = JSON.parse(blocks[0][1]);
    need(batch.approval?.decision === 'APPROVE' && batch.approval.wholeBatch === true
      && !/pending|session/i.test(batch.approval.operator), 'Missing approval');
    // Reviewed observations are a fixed prefix; later ones are appended, never rewritten.
    const { progress, ...frozen } = batch;
    need(io.ancestor(batch.reviewedRevision, io.head) && Number.isInteger(model.progressCount)
      && Array.isArray(progress) && progress.length >= model.progressCount
      && sha256(canonical(progress.slice(0, model.progressCount))) === model.progressSha256
      && sha256(canonical(frozen)) === model.manifestFrozenSha256, 'Unreviewed progress');
    for (const [path, digest] of Object.entries({ ...batch.records, ...batch.controlDigests })) {
      need(sha256(io.readAt(io.head, path) ?? '') === digest, 'Changed immutable approval input');
    }
    for (const [id, digest] of Object.entries(batch.planDigests)) {
      need(sha256(io.readAt(io.head, `${PHASE}/${id}-PLAN.md`) ?? '') === digest, 'Changed plan');
    }
    const user = 'apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json';
    need(sha256(io.readAt(io.head, user) ?? '') === batch.baselineFiles[user], 'IdamBoxUser changed');
    const old = 'apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json';
    need(io.readAt(io.head, old) === null && batch.progress.some(event => event.plan === '02-13'
      && event.files[old]?.after === null), 'Deletion not covered');
  });
  for (const item of model.items) {
    // ACCEPTED is an operator-accepted exception: listed with its operator and date, never a pass, not blocking.
    if (item.status === 'ACCEPTED' && !(typeof item.acceptedBy === 'string' && item.acceptedBy.trim()
      && !/pending|session|unknown|placeholder/i.test(item.acceptedBy) && /^\d{4}-\d{2}-\d{2}$/.test(item.acceptedOn ?? ''))) {
      add(item.id ?? 'MODEL', 'FAILED', 'Accepted exception without a named operator and date.');
      continue;
    }
    if (!['RECORDED', 'PENDING', 'FAILED', 'ACCEPTED'].includes(item.status) || !item.reason?.trim()
      || !Array.isArray(item.sources) || !item.sources.length || item.sources.some(path => !Object.hasOwn(model.sources, path))) {
      add(item.id ?? 'MODEL', 'FAILED', 'Invalid item status, reason or committed source mapping.');
      continue;
    }
    add(item.id, item.status, item.status === 'ACCEPTED' ? `${item.reason} (accepted by ${item.acceptedBy}, ${item.acceptedOn})` : item.reason);
  }
  return results;
}

/** Blocking lines only: PENDING and FAILED. */
export function report(results) {
  return results.filter(item => item.status === 'PENDING' || item.status === 'FAILED').map(item => `${item.id} ${item.status}: ${item.reason}`);
}

/** Operator-accepted exceptions, always printed and never counted as passes. */
export function accepted(results) {
  return results.filter(item => item.status === 'ACCEPTED').map(item => `${item.id} ACCEPTED: ${item.reason}`);
}

// Audited snapshot, not an operator approval or a runtime execution record.
// Regenerate only after reviewing changed committed sources and their dispositions.
export const MODEL = {
  "version": 1,
  "revision": "e29a06cf51b184546ba0669fc242e6155ba50e54",
  "tree": "75132dce1959b5a7b8b2a0d3466fb65ce05e668c",
  "sources": {
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md": "fbda3fd089e989c63596295f6155f015080f176450e49f4d4468a3b9323f51a8",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md": "1992dec290b464e397e9fdab2ffb40acd6d2c51defe796734c7c26af08cd9bfa",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md": "80fa4b7785e744115395802366b03ac83305b17f558b6d2f1a8e0fb89345b0ef",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md": "3ab51572d8e988caa049431f4d2856234553ea3f204a6e3dce2bddc1d395a2fa",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md": "4e411feac5a213af77e9204eebfb1b836a682a164f0b9df5871466250aa0ba53",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md": "b17d113629e04a535a34d2dcfb388cf8e9d0d04fb4723f19f5e3e6426be9209e",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md": "533cde6c908f2083cdc8671b484190089a9d2f23e21b1d0e8962c9dba044354c",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md": "6a468b9ef2efae426abdae473a80a0ed336aa0a85bcfb236b01de3f4a41fb77e",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md": "e09bfe5893f77e4a6d7592146baf0f8e3f55859390ccd059c73690b58bcad796",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md": "2c8f7778b8d30cddd41624131f29eedce070c8d8555adb4fbafa4fec309f01e3",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md": "685452bd59c40054d2fd55f1cf42a06e4aeb4c0ee075956b01ffab8bc7ab12b0",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md": "1986b03367e2e5e15a587365eff023e7159906e9a8770fd5dbb7c00c14dd7bee",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md": "d2a956536b92a37a9084a0b915e068fc2ac5b650b5e5ae6dfd3be1a5ceb00dc9",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md": "8bc14b501139433839394869d9cc1906918b22c0462aa938b6c69fb87192069c",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md": "12becea2b517cc9afee0697e0e364738630688245e556b8c0d78f00b67f7f120",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md": "46d2a5cb9546834a7842e14a916c3a3951aadd367ba33101230ea8789f686963",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md": "752f6dfb9af3c584459d761e35d359a29706fed934790f7aedaa6dd529d465c8",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/COVERAGE.md": "266e650a9b7898c0b003b434b855869119184d7d7f047e9d4a796e7c76648450",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VALIDATION.md": "9e4a5a9d8f642d38b63858f50a19613afefc554ad042c254fe116c41cd217f9c",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-MERGE-GATE.md": "4b519b1caf05ce5105dcb5dd21814765d6789520b6e59d062dca01ec6825f968",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-BASELINE.md": "e20753c7e993d9cae73ab12b0a52100b425b4ab0f91435876a26533a11be3c04",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-VISUAL-COMPARISON.md": "acf05ac6d32aa4ae362a6633bf80eb1e33a926e91d2646bd7f018a9bd029ca62",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-CONTEXT.md": "48da3e22fe9fdd4355b6f5a225576419d79d2bd01e2f4657b93f46a8b01ab9cc",
    "docs/contract-gaps/lms-platform-jobs.md": "32fc644446d0e10210f585b0953f9623339f1c43fa4c8c905a0282121e3aff5a",
    "docs/contract-gaps/lms-platform-keycloak-transition.md": "93a1b592dc806341982ab18e1ad4775ddd958f0b77c0e8c97d6c1dd1ab4e1256",
    "docs/contract-gaps/lms-platform-web-packages.md": "a2606198bf034ccf8623c6884a137c59db2832316ff92d720b719e1ee8b2ba8a",
    "docs/contract-gaps/lms-platform-delivery.md": "142807d1dac0bbeeb947445bd7d392afde1da82c7f481a089c7c72d9ca06295b",
    "docs/contract-gaps/lms-platform-packages-approval.md": "append-only",
    "docs/contract-gaps/lms-platform-packages-amendment-1.md": "893d1b7abb59add08cdd3ef73dea8855be193d5a250f69189daf8d26d80d6d73",
    "docs/contract-gaps/lms-platform-packages-amendment-2.md": "5e5f4056ab1d40793f416ab629ad656487ea96ef765c938d9d4da936d0ee850b",
    "docs/contract-gaps/lms-platform-packages-amendment-3.md": "a4c0a7a510230569a4122f1c71dafe5784610ce09bb38f0fd1291c0d84a343cb",
    "docs/contract-gaps/lms-platform-packages-amendment-4.md": "dd1c08a1b31544cc802843c4cf17a6dc0483f89913544dfc6fd27ee343879744",
    "docs/contract-gaps/lms-platform-packages-amendment-5.md": "32c6f6d94f66e244d3be499752ab2f0a317ea28b036e060669180dba0713a1d7",
    "docs/contract-gaps/lms-platform-packages-amendment-6.md": "4d1b823fcfd48b18195ad7377b253bca1e780dde782fa895f7be928e1b7c2c16",
    "docs/contract-gaps/lms-platform-packages-amendment-7.md": "e59a1c3fa3a5f5782dd3cc37256fe6a505bffa36ba966b754bbe595edda59548",
    "docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md": "011cd088d6b0be09b36d23d2427b5ff85769415e1aa36e10436c64e5f4a98c0f",
    "docs/migration/lms/PHASES.md": "093c30f6934dfa5978739ee73f31d77169e0d8508a3c59efcbbc3a0ac810d03c",
    ".planning/PROJECT.md": "7d3529391829719fe745720a8f51fe8439e9c307631fa5fda2c4a6e804ff7cd0",
    "apps/backend/README.md": "b4ea6cd9e67293f239fff3d7e964716a491ca5e47ce1e3302506bdd678cb2bd4",
    "packages/design-tokens/README.md": "fe9a2e0a8472384bdc9f93bfd1ea8edbd2998b49c3a0a4bd764f4eb721fba957",
    "scripts/lms/verify-phase2-contract-batch.mjs": "03049601ccacdf658d79033fd0678d571d01ea2e45fa6fadfd9ef844cb93c40f",
    "scripts/lms/verify-phase2-contract-batch.test.mjs": "1d3b7f0d6fec888089d474ce22fb772c3552045501d489029740664834f0fd52",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md": "1b1c58542332f90e33884eac63a23f7bc1935251a0d9201dbd05cf1824fa78ed",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md": "cbe1b1ca3f19a51f1e99ee8e261065967131e82c172c90e943c0f1b43f2f90e9",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-DEV-RESET.md": "578fdaaf6ade2924421681f0e791d2f56faa5bf66849ce750329a96d772bd872"
  },
  "inventoryPaths": [
    "apps/backend",
    "apps/csrm",
    "packages",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence"
  ],
  "inventorySha256": "77c56f437149a79f47789ab2ca6cbc76074078625bfac048660c7d868a63490a",
  "measurements": [
    {
      "id": "REV:0a484807",
      "ref": "0a484807",
      "revision": "0a4848079480e4653d770765a31d241de12ac925",
      "tree": "26887b0c6dede13f721dd257768eb18dc5ee9ce0"
    },
    {
      "id": "REV:53430695",
      "ref": "53430695",
      "revision": "53430695ffd142ca711733c7ce263ecc0f945150",
      "tree": "1cf68365d166cbf25f2e97370bb35651d5a7865f"
    },
    {
      "id": "REV:514b16dc",
      "ref": "514b16dc",
      "revision": "514b16dc368b089cb604f3b3bdd66e839f95d4e7",
      "tree": "49de4c2028b483cca2293bdf01ff31bc7128d010"
    },
    {
      "id": "REV:46107d1a",
      "ref": "46107d1a",
      "revision": "46107d1a3055a0799e4312faf39d29580dc529bd",
      "tree": "9fcfcc7372fe9cb5b66c9121700362c41b7df8e6"
    },
    {
      "id": "REV:472666ae",
      "ref": "472666ae",
      "revision": "472666ae501fe79d28c40f9241714c0bc1f2050e",
      "tree": "dffdaff2e4e33cac3afbcc042470b26b1c7afad0"
    },
    {
      "id": "REV:57e00544",
      "ref": "57e00544",
      "revision": "57e00544880b60c7e11c3f52102c218b798a9b35",
      "tree": "f1620a89170386deb355c53ad3020b52328861d5"
    },
    {
      "id": "REV:2f06f068",
      "ref": "2f06f068",
      "revision": "2f06f06898d5ee55e5010d70b08c52939c37a371",
      "tree": "c34698cb2386617ff864dcb5ad7d99ddd0088990"
    },
    {
      "id": "REV:8cea4508",
      "ref": "8cea4508",
      "revision": "8cea4508c4a7bd7e1a74a96ff6217c29ae9ceba2",
      "tree": "dd5ce9fa591f25b50b7be5938e1e20ff5015b36b"
    },
    {
      "id": "REV:bd4cec25",
      "ref": "bd4cec25",
      "revision": "bd4cec25c188e1a0b6c568ba944b94c262db9eaa",
      "tree": "c369e55dade06fd31bc3f4b955236c15a3bf77d7"
    },
    {
      "id": "REV:bf1308bc",
      "ref": "bf1308bc",
      "revision": "bf1308bc23adfacf8acc248d7e0add6cb6bad95b",
      "tree": "198e7b57bde63a9d8a92c2cb20a7fac3b038a4a4"
    },
    {
      "id": "REV:a1a907aa",
      "ref": "a1a907aa",
      "revision": "a1a907aaa20eb5538ce7fa9f93577c57713b0be3",
      "tree": "d304e3ca27c07ef53292cf866a9a68706144fc1b"
    },
    {
      "id": "REV:dbf86b76",
      "ref": "dbf86b76",
      "revision": "dbf86b764c58f586b69563a256925e31b12b2cc1",
      "tree": "af7c25fff6409246e7924cd0a26964799990adbb"
    },
    {
      "id": "REV:815f8852",
      "ref": "815f8852",
      "revision": "815f88522fd8fd109121b52f89d0471325aed70f",
      "tree": "7d2b1ba485a8bf783b95dff2513d80c8f02c5c47"
    },
    {
      "id": "REV:c62749ad",
      "ref": "c62749ad",
      "revision": "c62749adc6ac2639c29b628601b16f11763a8c64",
      "tree": "416fa31a6083a3e48e4fdc94ee4e5a9fc8f207b7"
    },
    {
      "id": "REV:d4b12416",
      "ref": "d4b12416",
      "revision": "d4b1241609ad141e647c624b770b93010cb1ee1f",
      "tree": "dca7644d623bc1e2cb8b471624697b09b261562a"
    },
    {
      "id": "REV:0d0e2989",
      "ref": "0d0e2989",
      "revision": "0d0e2989e713580f505e75dfd022f8ebddd19067",
      "tree": "a7df53ae31c2edd92dd07135be935d462ee904c1"
    },
    {
      "id": "REV:2e0b457b",
      "ref": "2e0b457b",
      "revision": "2e0b457b211fa31cb2cecd9cb5c142efd2652b86",
      "tree": "b67b46ec7b7954b25fe8516e5126da7fbd32bdae"
    },
    {
      "id": "REV:3968dfb7",
      "ref": "3968dfb7",
      "revision": "3968dfb78f555a4cb43fad2884bc0d441a476b38",
      "tree": "ba98f2f7f67e3d40d805ec61cb974dfb6792bd68"
    },
    {
      "id": "REV:9f8d214b",
      "ref": "9f8d214b",
      "revision": "9f8d214b0b32df030c342bad6268e1eb5a8acfac",
      "tree": "3dc547858986383ed85985a7872e752882333267"
    },
    {
      "id": "REV:e29a06cf",
      "ref": "e29a06cf",
      "revision": "e29a06cf51b184546ba0669fc242e6155ba50e54",
      "tree": "75132dce1959b5a7b8b2a0d3466fb65ce05e668c"
    }
  ],
  "items": [
    {
      "id": "PKG-01",
      "status": "RECORDED",
      "reason": "Workspace configuration and boundary/semantic checks recorded in 02-03/09; Orchestrator runs at 3968dfb7 (02-EVIDENCE.md, \"Orchestrator runs on 2026-10-25\") record every package build, typecheck, lint and test passing.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md"
      ]
    },
    {
      "id": "PKG-02",
      "status": "RECORDED",
      "reason": "Configured web-auth and CSRM adapters: 94/94 then 104/104 package tests; CSRM 6468/6468; 02-05 E2E 268 passed, 0 failed, 40 skipped.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md"
      ]
    },
    {
      "id": "PKG-03",
      "status": "RECORDED",
      "reason": "Generic strapi-client 36/36 and compile-only schema fixture; general bearer, azp isolation and guarded development bridge recorded in 02-07; merge correction restores 132 human routes.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md"
      ]
    },
    {
      "id": "PKG-04",
      "status": "ACCEPTED",
      "reason": "Design tokens and both themes are delivered with CSRM rendering unchanged within the accepted visual evidence; the EdBright contrast exceptions are deferred to Phase 5 criterion 6.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ],
      "acceptedBy": "vanbui",
      "acceptedOn": "2026-10-25"
    },
    {
      "id": "PKG-05",
      "status": "RECORDED",
      "reason": "Job schema/store/fences/runner/lifecycle and both-engine runtime results recorded in 02-10..14; exact runtime provenance remains pending (RUNTIME-PROVENANCE).",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md"
      ]
    },
    {
      "id": "PKG-06",
      "status": "RECORDED",
      "reason": "Job-only Keycloak replacement and the 17-file preservation map are recorded in 02-13/14; current-tree PostgreSQL proofs 326/326; one-time development reset completed (02-DEV-RESET.md).",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-DEV-RESET.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "PKG-07",
      "status": "RECORDED",
      "reason": "Shared injected mailer 7/7 and provider 10/10; 02-15 backend 3171 passed, 0 failed, 17 skipped; no live provider delivery claimed.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md"
      ]
    },
    {
      "id": "PKG-08",
      "status": "RECORDED",
      "reason": "Private namespace isolation and CSRM compatibility runtime proofs in 02-17; the backend README follows the storage rename under amendment 8.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md",
        "apps/backend/README.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "P2-01",
      "status": "RECORDED",
      "reason": "Whole-batch approval recorded by vanbui at 0a484807; later amendments 1..7 recorded separately.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md"
      ]
    },
    {
      "id": "P2-02",
      "status": "RECORDED",
      "reason": "Four records explicitly cover schema/JDL, outbox deletion, unchanged IdamBoxUser and shared contracts; manifest pins affected paths.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md"
      ]
    },
    {
      "id": "P2-03",
      "status": "RECORDED",
      "reason": "Operator vanbui confirmed on 2026-10-25 the reviews recorded as lms orchestrator session for observations 1-40 and the amendment 7 integration and correction, after spot-checking six reviewed changes (approval manifest, \"Operator confirmation of recorded reviews\"). Later observations need their own confirmation.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md",
        "docs/contract-gaps/lms-platform-packages-approval.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "P2-04",
      "status": "RECORDED",
      "reason": "Actual whole-batch approval exists; earlier pending statements are historical, not current approval.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md"
      ]
    },
    {
      "id": "P2-05",
      "status": "RECORDED",
      "reason": "This task writes only its three authorized paths; historical execution deviations remain in summaries and are not rewritten.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md"
      ]
    },
    {
      "id": "P2-06",
      "status": "RECORDED",
      "reason": "Strict configs, explicit exports, workspace links and negative boundary fixtures recorded in 02-03/04/06.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md"
      ]
    },
    {
      "id": "P2-07",
      "status": "RECORDED",
      "reason": "Configured auth, safe-return differential proof (200022 inputs, 0 differences), cookies/refresh and local proxy boundary recorded in 02-04/05.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md"
      ]
    },
    {
      "id": "P2-08",
      "status": "RECORDED",
      "reason": "Server-only generic schema client, injected per-request credentials and concurrent-user fixtures recorded in 02-06/07.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md"
      ]
    },
    {
      "id": "P2-09",
      "status": "RECORDED",
      "reason": "Superseding single bearer contract implemented in 02-07 and amendment-7 correction; SCIM remains source-authenticated and development guards retained.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md"
      ]
    },
    {
      "id": "P2-10",
      "status": "RECORDED",
      "reason": "Frozen before capture: 36 passed at 2e0b457b, before token inputs; partial earlier attempt does not count.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md"
      ]
    },
    {
      "id": "P2-11",
      "status": "RECORDED",
      "reason": "36-cell frozen matrix and preserved before/after artifacts recorded; no rebaseline or mask relaxation claimed.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md"
      ]
    },
    {
      "id": "P2-12",
      "status": "ACCEPTED",
      "reason": "The zero-tolerance visual comparison did not pass at 472666ae (seeded-date shift, one-level anti-aliasing; three list cells unexplained one-level corners). Explanations were accepted on 2026-10-23 and the evidence was accepted as final for ADR 0009 on 2026-10-25. A deterministic harness is required before the matrix is used again.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ],
      "acceptedBy": "vanbui",
      "acceptedOn": "2026-10-25"
    },
    {
      "id": "P2-13",
      "status": "RECORDED",
      "reason": "Explicit scoped themes, semantic names, fallback system font fixture and no source font assets recorded in 02-08/09; Phase 5 consumes theme selection.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md"
      ]
    },
    {
      "id": "P2-14",
      "status": "ACCEPTED",
      "reason": "Five EdBright source contrast pairs fail WCAG 2.2 AA (primary 2.98, success 3.54, warning 4.33, destructive 4.33 against 4.5; focus 1.54 against 3) and stay unchanged as recorded exceptions. Fixing them before any LMS screen ships is Phase 5 success criterion 6.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ],
      "acceptedBy": "vanbui",
      "acceptedOn": "2026-10-25"
    },
    {
      "id": "P2-15",
      "status": "RECORDED",
      "reason": "Approved 17-field internal job schema, validation and typed runner recorded in 02-10..12; no public job routes.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md"
      ]
    },
    {
      "id": "P2-16",
      "status": "RECORDED",
      "reason": "Both-engine claim, fence, retry, dead-letter, restart and shutdown results in 02-11/12/14, with current-tree PostgreSQL provenance from Orchestrator runs at 3968dfb7 (02-EVIDENCE.md, \"Orchestrator runs on 2026-10-25\"): 326/326, 0 skipped.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md"
      ]
    },
    {
      "id": "P2-17",
      "status": "RECORDED",
      "reason": "Application eligibility and IAM provisioning gate independence recorded in 02-11/12/14, with disabled attempts preserved.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md"
      ]
    },
    {
      "id": "P2-18",
      "status": "RECORDED",
      "reason": "One-time local development reset completed 2026-10-25 at 75aa6b00, directed by operator vanbui: fresh SQLite database seeded with no keycloak_sync_outboxes table, idambox_jobs present with 7 indexes; a disable wrote one pending iam/keycloak-sync job keyed by the user, cancelled on reactivation (02-DEV-RESET.md).",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-DEV-RESET.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "P2-19",
      "status": "RECORDED",
      "reason": "The 17-file assertion map, 02-14 scenarios, current-tree both-engine runtime provenance (326/326) and operator confirmation of the recorded reviews (2026-10-25) are recorded.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md",
        "docs/contract-gaps/lms-platform-packages-approval.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "P2-20",
      "status": "RECORDED",
      "reason": "Typed shared mailer and injected provider results recorded (7/7, 10/10); no real mail request is claimed.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md"
      ]
    },
    {
      "id": "P2-21",
      "status": "RECORDED",
      "reason": "The outright six-key storage rename is in every tracked file; under amendment 8 the backend README names IDAMBOX_PRIVATE_* (b1f85755, observation 41).",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md",
        "apps/backend/README.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "P2-22",
      "status": "RECORDED",
      "reason": "Private storage namespace/legacy compatibility, quarantine/authorization refusals and zero-byte foreign denial recorded in 02-16/17.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md"
      ]
    },
    {
      "id": "P2-23",
      "status": "ACCEPTED",
      "reason": "Per-plan full runs were reused for 02-03..06 and 02-08/09 and re-run after fixes for 02-13/14; the green full gates at 02-15 (c62749ad) and 02-17 (0d0e2989) are accepted as satisfying the per-plan requirement. Every later plan gets its own full run.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ],
      "acceptedBy": "vanbui",
      "acceptedOn": "2026-10-25"
    },
    {
      "id": "P2-24",
      "status": "RECORDED",
      "reason": "Summaries attest false tracked Keycloak defaults, injected providers and quiet-host unchanged Phase 8 budgets. Environment-file bytes are not independently inspected by this audit.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-02-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-05-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-15-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-16-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md"
      ]
    },
    {
      "id": "P2-25",
      "status": "RECORDED",
      "reason": "Every prerequisite for ADR 0008 and ADR 0009 is recorded or operator-accepted; 02-18 Task 2 applies the status change after --all reports no blocking item.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-01-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-17-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-OPERATOR-DECISIONS.md"
      ]
    },
    {
      "id": "PACKAGE-BUILDS",
      "status": "RECORDED",
      "reason": "Orchestrator runs at 3968dfb7 (02-EVIDENCE.md, \"Orchestrator runs on 2026-10-25\"): every package script passes: design-tokens lint and 7/7; eslint-config build, typecheck, lint, 64/64; strapi-client build, typecheck, lint, 36/36; web-auth build, typecheck, lint, 104/104; typescript-config has no scripts.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-03-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-04-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-06-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-08-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-09-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md"
      ]
    },
    {
      "id": "RUNTIME-PROVENANCE",
      "status": "RECORDED",
      "reason": "Orchestrator runs at 3968dfb7 (02-EVIDENCE.md, \"Orchestrator runs on 2026-10-25\"): the nine PostgreSQL-variant files ran on disposable PostgreSQL 16.13 with exact commands, revision and tree: 326 tests, 326 passed, 0 failed, 0 skipped. The separate 02-10..14 runs keep their original, command-less records.",
      "sources": [
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-10-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-11-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-12-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-13-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-14-SUMMARY.md",
        ".planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md"
      ]
    }
  ],
  "progressCount": 41,
  "progressSha256": "a8b8bfe409f448645b13a4e4394f23035d9011daadf275e7eed59c92b127a81d",
  "manifestFrozenSha256": "981c3e4ea3920fdab7378150637cc8ce3199190b5c7df56ad62cd8671cc7136a"
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    need(process.argv.length === 3 && process.argv[2] === '--all', 'Invalid arguments');
    const results = audit(MODEL, repositoryIO(process.cwd()));
    const lines = report(results);
    for (const line of [...lines, ...accepted(results)]) console.log(line);
    process.exitCode = lines.length ? 1 : 0;
  } catch {
    // Never echo arbitrary exceptions, git stderr, file contents or private values.
    console.error('AUDIT FAILED: Unable to validate committed evidence or arguments; expected --all.');
    process.exitCode = 1;
  }
}
