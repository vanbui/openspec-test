const PAYLOAD_LIMIT = 65_536;
export const JOB_PAYLOAD_VERSION = 1;

/** Validate the storage envelope independently of each handler's domain schema. */
export function validateJobPayload(payload: unknown, version: number): unknown {
  if (version !== JOB_PAYLOAD_VERSION) throw new Error("JOB_PAYLOAD_VERSION_UNSUPPORTED");
  const seen = new Set<object>();
  function json(value: unknown): boolean {
    if (value === null || typeof value === "string" || typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value !== "object" || seen.has(value)) return false;
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
    seen.add(value);
    let valid = true;
    if (Array.isArray(value)) {
      if (value.length > PAYLOAD_LIMIT) return false;
      for (let index = 0; index < value.length; index++) {
        if (!Object.prototype.hasOwnProperty.call(value, index) || !json(value[index])) { valid = false; break; }
      }
    } else valid = Object.values(value).every(json);
    seen.delete(value);
    return valid;
  }
  try {
    if (!json(payload)) throw new Error();
    const encoded = JSON.stringify(payload);
    if (Buffer.byteLength(encoded, "utf8") > PAYLOAD_LIMIT) throw new Error();
    return JSON.parse(encoded) as unknown;
  } catch { throw new Error("JOB_PAYLOAD_INVALID"); }
}

/** Dispatch must supply its handler schema; validation failures never expose private content. */
export function parseJobPayload<T>(payload: unknown, version: number, parse: (value: unknown) => T): T {
  const bounded = validateJobPayload(payload, version);
  try { return parse(bounded); }
  catch { throw new Error("JOB_PAYLOAD_SCHEMA_INVALID"); }
}
