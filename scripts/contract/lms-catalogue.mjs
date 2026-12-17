/*
 * The LMS access catalogue against the register: Roles and Functions are as approved, each approved operation has its one
 * FunctionAPI under its Function, and a Function and its Roles name each other.
 */
import { digest, keyOf, same } from './lms-sources.mjs';

const sorted = (values) => [...values].sort();

export function catalogueProblems({ register, catalogue }) {
  const problems = [];
  const fail = (problem) => { problems.push(problem); };
  const roles = new Map(catalogue.roles.map((role) => [role.id, role]));
  const functions = new Map(catalogue.functions.map((entry) => [entry.id, entry]));

  for (const [kind, entries] of [['roles', catalogue.roles], ['functions', catalogue.functions], ['functionApis', catalogue.functionApis]]) {
    if (new Set(entries.map((entry) => entry.id)).size !== entries.length) fail(`The catalogue has an id twice in ${kind}`);
  }
  for (const [kind, entries] of [['roles', roles], ['functions', functions]]) {
    if (!same(sorted(entries.keys()), sorted(Object.keys(register[kind])))) fail(`The catalogue's ${kind} are not the approved ones`);
    for (const [id, entry] of entries) if (register[kind][id] && digest(entry) !== register[kind][id]) fail(`${id} differs from its approval`);
  }
  for (const entry of functions.values()) {
    const holders = catalogue.roles.filter((role) => role.functionIds.includes(entry.id)).map((role) => role.id);
    if (!same(sorted(holders), sorted(entry.roleIds))) fail(`${entry.id} and its Roles don't name each other`);
    const apis = catalogue.functionApis.filter((api) => api.functionId === entry.id).map((api) => api.id);
    if (!same(sorted(apis), sorted(entry.functionApiIds))) fail(`${entry.id} and its FunctionAPIs don't name each other`);
  }

  const granted = register.operations.filter((operation) => operation.functionAPI);
  if (catalogue.functionApis.length !== granted.length + register.secondGrants.length) fail('The catalogue has a FunctionAPI that is not approved');
  for (const operation of granted) {
    const api = catalogue.functionApis.find((entry) => entry.id === operation.functionAPI);
    if (!api || api.url !== keyOf(operation) || api.functionId !== operation.functionId) fail(`${operation.operationId} must have the FunctionAPI ${operation.functionAPI}`);
    const allowed = sorted((functions.get(operation.functionId)?.roleIds ?? []).map((id) => roles.get(id)?.name));
    const second = register.secondGrants.filter((grant) => grant.url === keyOf(operation)).flatMap((grant) => functions.get(grant.functionId)?.roleIds ?? []).map((id) => roles.get(id)?.name);
    const expected = sorted([...operation.roles, ...(operation.alsoServes ?? [])]);
    if (operation.access === 'grant' && !same(sorted(new Set([...allowed, ...second])), expected)) fail(`${operation.operationId} is granted to other Roles than approved`);
  }
  for (const grant of register.secondGrants) {
    if (!same(catalogue.functionApis.find((entry) => entry.id === grant.id), grant)) fail(`The second grant ${grant.id} differs from its approval`);
  }
  for (const operation of register.operations) {
    if (!operation.functionAPI && catalogue.functionApis.some((api) => api.url === keyOf(operation))) fail(`${operation.operationId} is public and must have no FunctionAPI`);
  }
  return problems;
}
