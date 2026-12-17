/*
 * Checks every import in the applications and packages against rules.mjs. Run it with `pnpm boundaries`.
 *
 * known-violations.json lists the imports that broke a rule before the rule existed. It may only get shorter: an import
 * that is not listed fails, and so does an entry whose import is gone. `pnpm boundaries --prune` removes those entries.
 * Nothing adds one: moving a file whose entry stays means editing its paths by hand.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { cruise } from 'dependency-cruiser';
import extractTSConfig from 'dependency-cruiser/config-utl/extract-ts-config';

import { rules } from './rules.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const listFile = new URL('known-violations.json', import.meta.url);

/** Each group is read with its own tsconfig.json, which resolves its path aliases. */
const groups = [
  { directories: ['apps/backend/src'], tsConfig: 'apps/backend/tsconfig.json' },
  { directories: ['apps/csrm/app', 'apps/csrm/src'], tsConfig: 'apps/csrm/tsconfig.json' },
  { directories: ['apps/lms/src'], tsConfig: 'apps/lms/tsconfig.json' },
  { directories: ['packages'], tsConfig: null },
];

/** The imports under `directories` that break a rule, as sorted `{ rule, from, to }` with paths relative to `baseDir`. */
export async function findViolations({ baseDir, directories, tsConfig }) {
  const result = await cruise(
    directories,
    {
      baseDir,
      validate: true,
      ruleSet: { forbidden: rules },
      // Type-only imports count: a type is as much a dependency on another layer as a value.
      tsPreCompilationDeps: 'specify',
      // The admin panel is a separate browser bundle that Strapi builds; the rest is build output.
      exclude: { path: '(?:^|/)(?:dist|\\.next|\\.tmp)/|^apps/backend/src/admin/' },
      doNotFollow: { path: 'node_modules' },
      ...(tsConfig ? { tsConfig: { fileName: tsConfig } } : {}),
    },
    {},
    tsConfig ? { tsConfig: extractTSConfig(`${baseDir}/${tsConfig}`) } : {},
  );
  return result.output.summary.violations.map(({ rule, from, to }) => ({ rule: rule.name, from, to }));
}

const line = ({ rule, from, to }) => `${rule}: ${from} -> ${to}`;

/** Compares the imports found with the list: what is new, and which entries no longer match an import. */
export function compareWithList(found, list) {
  const foundLines = new Set(found.map(line));
  const listed = new Set(list.map(line));
  return {
    added: [...foundLines].filter((entry) => !listed.has(entry)).sort(),
    stale: list.filter((entry) => !foundLines.has(line(entry))),
  };
}

async function run(args) {
  const prune = args.includes('--prune');
  if (args.some((argument) => argument !== '--prune')) throw new Error('Usage: pnpm boundaries [--prune]');
  const list = JSON.parse(readFileSync(listFile, 'utf8'));
  const found = [];
  for (const group of groups) found.push(...await findViolations({ baseDir: repository.replace(/\/$/, ''), ...group }));
  const { added, stale } = compareWithList(found, list);

  // One entry a line, so a change to the list reads as the imports it adds or removes.
  const write = (entries) => writeFileSync(listFile, `[\n${entries.map((entry) => ` ${JSON.stringify(entry)}`).join(',\n')}\n]\n`);
  if (prune && stale.length > 0) {
    const gone = new Set(stale.map(line));
    write(list.filter((entry) => !gone.has(line(entry))));
    console.log(`Removed ${stale.length} entries whose import is gone.`);
  } else if (stale.length > 0) {
    console.error(`${stale.length} listed violations are gone. Run \`pnpm boundaries --prune\` and commit the shorter list:`);
    for (const entry of stale) console.error(`  ${line(entry)}`);
  }
  if (added.length > 0) {
    console.error(`${added.length} imports break a rule:`);
    for (const entry of added) console.error(`  ${entry}`);
    for (const name of new Set(added.map((entry) => entry.slice(0, entry.indexOf(':'))))) {
      console.error(`${name}: ${rules.find((rule) => rule.name === name).comment}`);
    }
  }
  if (added.length > 0 || (stale.length > 0 && !prune)) process.exitCode = 1;
  else console.log(`Import rules hold. ${list.length - (prune ? stale.length : 0)} known violations remain.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv.slice(2));
