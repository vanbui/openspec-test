/*
 * The LMS schemas in the specification against the register, and the generated data that Strapi validates with against
 * the specification.
 */
import { lmsContract } from './generate-lms-contract.mjs';
import { digest, same } from './lms-sources.mjs';

export function schemaProblems({ register, specification, contract }) {
  const problems = [];
  const schemas = Object.entries(specification.components.schemas).filter(([name]) => name.startsWith('Lms'));
  for (const [name, schema] of schemas) {
    if (!register.schemas[name]) problems.push(`${name} is published but not approved`);
    else if (digest(schema) !== register.schemas[name]) problems.push(`${name} differs from its approved schema`);
  }
  for (const name of Object.keys(register.schemas)) if (!specification.components.schemas[name]) problems.push(`${name} is approved but not published`);
  let generated = null;
  try { generated = lmsContract(specification); } catch (error) { problems.push(`The validation data can't be generated: ${error.message}`); }
  if (generated && !same(generated, contract)) problems.push('contract.generated.json is out of date. Run `pnpm --filter @idambox/backend lms-contract:write`');
  return problems;
}
