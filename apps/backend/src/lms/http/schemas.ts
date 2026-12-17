import contract from "./contract.generated.json";

/**
 * The LMS schemas and the inputs of every LMS operation, generated from docs/references/specification.json (ADR 0016).
 * To change them, change the specification and run `pnpm --filter @idambox/backend lms-contract:write`.
 */
export const LMS_SCHEMAS = contract.schemas;
export const LMS_INPUTS: Record<string, InputContract> = contract.inputs;

type Schema = {
  $ref?: string; type?: string | string[]; const?: unknown; enum?: unknown[];
  properties?: Record<string, Schema | undefined>; required?: string[]; additionalProperties?: boolean;
  items?: Schema; anyOf?: Schema[]; oneOf?: Schema[]; pattern?: string; format?: string;
  minimum?: number; maximum?: number; minLength?: number; maxLength?: number;
  maxItems?: number; uniqueItems?: boolean; default?: unknown;
};

const invalid = (path: string): never => {
  throw Object.assign(new Error(`Invalid LMS input: ${path}`), { status: 400, name: "ValidationError", expose: true });
};
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** Validates the reviewed schema subset without coercing body values or accepting unknown keys. */
export function validateLmsValue(schema: Schema, value: unknown, path = "input"): unknown {
  if (schema.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    const definitions: Record<string, Schema> = LMS_SCHEMAS;
    if (!own(definitions, name)) return invalid(path);
    return validateLmsValue(definitions[name], value, path);
  }
  const alternatives = schema.oneOf ?? schema.anyOf;
  if (alternatives) {
    const matches = alternatives.filter(candidate => {
      try { validateLmsValue(candidate, value, path); return true; } catch { return false; }
    });
    if (matches.length === 0 || (schema.oneOf && matches.length !== 1)) return invalid(path);
  }
  if (own(schema, "const") && value !== schema.const) return invalid(path);
  if (schema.enum && !schema.enum.includes(value)) return invalid(path);
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const matchesType = (type: string) => type === "null" ? value === null
    : type === "object" ? object(value) : type === "array" ? Array.isArray(value)
    : type === "integer" ? typeof value === "number" && Number.isSafeInteger(value)
    : type === "number" ? typeof value === "number" && Number.isFinite(value) : typeof value === type;
  if (types.length && !types.some(matchesType)) return invalid(path);
  if (typeof value === "string") {
    if ((schema.minLength !== undefined && value.length < schema.minLength)
      || (schema.maxLength !== undefined && value.length > schema.maxLength)
      || (schema.pattern && !new RegExp(schema.pattern).test(value))) return invalid(path);
    if (schema.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value)
      || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return invalid(path);
    if (schema.format === "date-time" && (value.length > 64
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
      || !Number.isFinite(Date.parse(value)))) return invalid(path);
    if (schema.format === "date-time") validateLmsValue({ type: "string", format: "date" }, value.slice(0, 10), path);
    if (schema.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return invalid(path);
  }
  if (typeof value === "number" && ((schema.minimum !== undefined && value < schema.minimum)
    || (schema.maximum !== undefined && value > schema.maximum))) return invalid(path);
  if (Array.isArray(value)) {
    if ((schema.maxItems !== undefined && value.length > schema.maxItems)
      || (schema.uniqueItems && new Set(value.map(item => JSON.stringify(item))).size !== value.length)) return invalid(path);
    return value.map((item, index) => schema.items ? validateLmsValue(schema.items, item, `${path}.${index}`) : item);
  }
  if (object(value)) {
    const properties = schema.properties ?? {};
    for (const key of schema.required ?? []) if (!own(value, key)) return invalid(`${path}.${key}`);
    if (schema.additionalProperties === false && Object.keys(value).some(key => !own(properties, key))) return invalid(path);
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, own(properties, key) && properties[key] ? validateLmsValue(properties[key], item, `${path}.${key}`) : item]));
  }
  return value;
}

type InputContract = { parameters: Record<string, Schema>; query: Schema; request: { name: string; schema: Schema } | null };

/** Call before admission-dependent work; returned query defaults never mutate caller input. */
export function validateLmsInput(operationId: string, input: { params?: unknown; query?: unknown; body?: unknown; querystring?: string }) {
  if (!own(LMS_INPUTS, operationId)) return invalid("operation");
  const contract = LMS_INPUTS[operationId];
  const params = validateLmsValue({ type: "object", additionalProperties: false,
    properties: contract.parameters, required: Object.keys(contract.parameters) }, input.params ?? {});
  if (!object(input.query ?? {})) return invalid("query");
  const query = { ...(input.query as Record<string, unknown> ?? {}) };
  if (input.querystring !== undefined) {
    const raw = new URLSearchParams(input.querystring);
    const keys = [...raw.keys()];
    if (new Set(keys).size !== keys.length || keys.some(key => !own(contract.query.properties ?? {}, key))
      || keys.length !== Object.keys(query).length || keys.some(key => query[key] !== raw.get(key))) return invalid("query");
  }
  for (const [key, definition] of Object.entries(contract.query.properties ?? {})) {
    if (!definition) continue;
    if (!own(query, key) && own(definition, "default")) query[key] = definition.default;
    if (definition.type === "boolean" && ["true", "false"].includes(query[key] as string)) query[key] = query[key] === "true";
    if (definition.type === "integer" && typeof query[key] === "string" && /^[1-9]\d*$/.test(query[key])) query[key] = Number(query[key]);
  }
  validateLmsValue(contract.query, query, "query");
  if (!contract.request && input.body !== undefined) return invalid("body");
  const body = contract.request ? validateLmsValue(contract.request.schema, input.body, "body") : undefined;
  return { params, query, body };
}

/** Append documentId to each domain ordering before scoped pagination. */
export function lmsStableOrder(order: ReadonlyArray<Record<string, "asc" | "desc">> = []) {
  return [...order.filter(item => !own(item, "documentId")), { documentId: "asc" as const }];
}
