/*
 * Checks the LMS contract: what was approved (lms-register.json) against what is published, installed and granted. To change
 * an operation or a schema, get the change approved in docs/contract-gaps/, change the specification and the code, and
 * then run this with --accept. It writes the new digests to the register; every other field is written by hand.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogueProblems } from './lms-catalogue.mjs';
import { operationProblems } from './lms-operations.mjs';
import { schemaProblems } from './lms-schemas.mjs';
import { digest, published, readSources } from './lms-sources.mjs';

const registerFile = new URL('./lms-register.json', import.meta.url);

export const contractProblems = (sources) => [...operationProblems(sources), ...catalogueProblems(sources), ...schemaProblems(sources)];

/** The register with the digests of what is there now. */
export function accepted({ register, specification, catalogue }) {
  const digests = (entries) => Object.fromEntries(entries.map(([name, value]) => [name, digest(value)]));
  return { ...register,
    operations: register.operations.map((operation) => ({ ...operation, contract: digest(published(specification, operation)) })),
    roles: digests(catalogue.roles.map((role) => [role.id, role])),
    functions: digests(catalogue.functions.map((entry) => [entry.id, entry])),
    schemas: digests(Object.entries(specification.components.schemas).filter(([name]) => name.startsWith('Lms'))) };
}

/** One entry on each line, so a change shows as the lines it changes. */
export function serialiseRegister(register) {
  const lines = (entries, [open, close]) => `${open}\n${entries.map((entry) => `    ${entry}`).join(',\n')}\n  ${close}`;
  const parts = Object.entries(register).map(([name, value]) => `  ${JSON.stringify(name)}: ${Array.isArray(value)
    ? lines(value.map((entry) => JSON.stringify(entry)), '[]')
    : lines(Object.entries(value).map(([key, entry]) => `${JSON.stringify(key)}: ${JSON.stringify(entry)}`), '{}')}`);
  return `{\n${parts.join(',\n')}\n}\n`;
}

function run(args) {
  if (args.some((argument) => argument !== '--accept')) throw new Error('Usage: node scripts/contract/check-lms-contract.mjs [--accept]');
  let sources = readSources();
  if (args.includes('--accept')) {
    writeFileSync(registerFile, serialiseRegister(accepted(sources)));
    sources = { ...sources, register: JSON.parse(readFileSync(registerFile, 'utf8')) };
  }
  const problems = contractProblems(sources);
  if (problems.length === 0) {
    console.log(`The LMS contract holds: ${sources.register.operations.length} operations, ${Object.keys(sources.register.schemas).length} schemas.`);
    return;
  }
  console.error(`The LMS contract has ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2));
