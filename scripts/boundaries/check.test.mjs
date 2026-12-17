import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { compareWithList, findViolations } from './check.mjs';
import { rules } from './rules.mjs';

/** The rules that `files` break, in a scratch repository with the same layout. */
async function broken(files) {
  const baseDir = realpathSync(mkdtempSync(path.join(tmpdir(), 'boundaries-')));
  try {
    for (const [file, source] of Object.entries(files)) {
      mkdirSync(path.join(baseDir, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(baseDir, file), source);
    }
    const directories = [...new Set(Object.keys(files).map((file) => file.split('/')[0]))];
    return (await findViolations({ baseDir, directories, tsConfig: null })).map(({ rule }) => rule).sort();
  } finally {
    rmSync(baseDir, { recursive: true, force: true });
  }
}

const value = 'export const value = 1;\n';
const backend = 'apps/backend/src';

/** One forbidden import for each rule: the importing file, its source and the file it names. */
const forbidden = {
  'platform-imports-no-higher-layer': [`${backend}/platform/a.ts`, "import { value } from '../iam/b';\nconsole.log(value);\n", `${backend}/iam/b.ts`],
  'utils-imports-no-backend-code': [`${backend}/utils/a.ts`, "import { value } from '../platform/b';\nconsole.log(value);\n", `${backend}/platform/b.ts`],
  'identity-imports-only-platform': [`${backend}/keycloak/a.ts`, "import { value } from '../lms/b';\nconsole.log(value);\n", `${backend}/lms/b.ts`],
  'csrm-imports-no-higher-code': [`${backend}/csrm/a.ts`, "import { value } from '../api/csrm-risk/b';\nconsole.log(value);\n", `${backend}/api/csrm-risk/b.ts`],
  'lms-imports-no-higher-code': [`${backend}/lms/a.ts`, "import { value } from '../csrm/b';\nconsole.log(value);\n", `${backend}/csrm/b.ts`],
  'content-types-stay-in-their-product': [`${backend}/api/lms-class/a.ts`, "import { value } from '../csrm-risk/b';\nconsole.log(value);\n", `${backend}/api/csrm-risk/b.ts`],
  'applications-import-no-application': ['apps/lms/src/a.ts', "import { value } from '../../csrm/src/b';\nconsole.log(value);\n", 'apps/csrm/src/b.ts'],
  'packages-import-no-application': ['packages/shared/a.ts', "import { value } from '../../apps/lms/src/b';\nconsole.log(value);\n", 'apps/lms/src/b.ts'],
  'csrm-web-calls-strapi-through-services': ['apps/csrm/src/features/x/a.tsx', "import { value } from '../../lib/api/transport/server-client';\nconsole.log(value);\n", 'apps/csrm/src/lib/api/transport/server-client.ts'],
  'lms-web-calls-strapi-through-services': ['apps/lms/src/features/x/a.ts', "import { value } from '../../lib/api/server-client';\nconsole.log(value);\n", 'apps/lms/src/lib/api/server-client.ts'],
  'generated-client-stays-in-the-data-layer': ['apps/lms/src/features/x/a.tsx', "import type { value } from '../../lib/api/generated/schema';\nexport type A = typeof value;\n", 'apps/lms/src/lib/api/generated/schema.ts'],
  'no-cycles': ['apps/lms/src/a.ts', "import { value } from './b';\nexport const other = value;\n", 'apps/lms/src/b.ts', "import { other } from './a';\nexport const value = () => other;\n"],
};

test('every rule has a forbidden import here', () => {
  assert.deepEqual(Object.keys(forbidden).sort(), rules.map(({ name }) => name).sort());
});

for (const [name, [from, source, to, target = value]] of Object.entries(forbidden)) {
  test(`${name} refuses the import it names`, async () => {
    const found = await broken({ [from]: source, [to]: target });
    assert.ok(found.includes(name), `found: ${found.join(', ') || 'nothing'}`);
    assert.deepEqual([...new Set(found)], [name]);
  });
}

test('the allowed direction passes', async () => {
  assert.deepEqual(await broken({
    [`${backend}/utils/origins.ts`]: value,
    [`${backend}/platform/jobs.ts`]: "import { value as origin } from '../utils/origins';\nexport const value = origin;\n",
    [`${backend}/iam/users.ts`]: "import { value } from '../platform/jobs';\nimport { value as origin } from '../utils/origins';\nexport const users = value + origin;\n",
    [`${backend}/keycloak/token.ts`]: "import { users } from '../iam/users';\nexport const token = users;\n",
    [`${backend}/csrm/risk.ts`]: "import { token } from '../keycloak/token';\nexport const risk = token;\n",
    [`${backend}/lms/class.ts`]: "import { value } from '../platform/jobs';\nimport { value as origin } from '../utils/origins';\nexport const lesson = value + origin;\n",
    [`${backend}/api/csrm-risk/controller.ts`]: "import { risk } from '../../csrm/risk';\nconsole.log(risk);\n",
    'apps/lms/src/lib/api/server-client.ts': value,
    'apps/lms/src/features/x/x-service.ts': "import { value } from '../../lib/api/server-client';\nexport const read = value;\n",
    'apps/lms/src/features/x/view.tsx': "import type { value } from '../../lib/api/server-client';\nexport type Read = typeof value;\n",
  }), []);
});

test('an unlisted import is new, and an entry without its import is stale', () => {
  const kept = { rule: 'no-cycles', from: 'a.ts', to: 'b.ts' };
  const gone = { rule: 'no-cycles', from: 'c.ts', to: 'd.ts' };
  const added = { rule: 'no-cycles', from: 'e.ts', to: 'f.ts' };
  assert.deepEqual(compareWithList([kept, added], [kept, gone]), { added: ['no-cycles: e.ts -> f.ts'], stale: [gone] });
  assert.deepEqual(compareWithList([kept], [kept]), { added: [], stale: [] });
});
