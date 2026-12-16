import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { Core } from "@strapi/strapi";

const BUCKET = "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket";
const RETENTION_MS = 24 * 60 * 60 * 1000;
const CLEANUP_LIMIT = 100;
export const PUBLIC_READ_BUDGET = { dimension: "ip", routeGroup: "public-selection", limit: 60, windowMs: 60_000 } as const;
export const EXAM_TOKEN_BUDGET = { dimension: "exam-token", routeGroup: "exam", limit: 120, windowMs: 60_000 } as const;
export const EXAM_ADDRESS_BUDGET = { dimension: "exam-address", routeGroup: "exam", limit: 240, windowMs: 60_000 } as const;
export const PUBLIC_FORM_IP_BUDGET = { dimension: "ip", routeGroup: "public-form", limit: 5, windowMs: 15 * 60_000 } as const;
export const PUBLIC_FORM_CONTACT_BUDGET = { dimension: "contact", routeGroup: "public-form", limit: 3, windowMs: 60 * 60_000 } as const;
export const normalizePublicContact = (contact: string): string => contact.trim().toLowerCase();
export type LimiterHost = Pick<Core.Strapi, "db"> & { config?: Pick<Core.Strapi["config"], "get"> };
export type PublicRequest = {
  req?: { socket?: { remoteAddress?: string } };
  get: (name: string) => string;
  set: (name: string, value: string) => unknown;
};
type Options = { secret?: string; trustedPeers?: readonly string[]; now?: () => number };
type Budget = typeof PUBLIC_READ_BUDGET | typeof PUBLIC_FORM_IP_BUDGET | typeof PUBLIC_FORM_CONTACT_BUDGET | typeof EXAM_TOKEN_BUDGET | typeof EXAM_ADDRESS_BUDGET;

function refusal(status: number, message: string): never {
  throw Object.assign(new Error(message), { status, expose: true,
    name: status === 429 ? "RateLimitError" : "ServiceUnavailableError" });
}
function normalizeIp(value: string): string {
  if (!isIP(value) || value.includes("%")) throw new Error("LMS_PUBLIC_INVALID_PEER");
  if (isIP(value) === 4) return value;
  // URL canonicalizes equivalent IPv6 spellings, including mapped IPv4 addresses.
  const canonical = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  const mapped = canonical.match(/^::ffff:([a-f0-9]+):([a-f0-9]+)$/);
  if (!mapped) return canonical;
  const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
  return `${high >>> 8}.${high & 255}.${low >>> 8}.${low & 255}`;
}

/** Server-owned configuration; only digests, counters and UTC window timestamps reach storage. */
export function createPublicLimiter(host: LimiterHost, options: Options = {}) {
  const environment = process.env.NODE_ENV;
  const secret = options.secret ?? host.config?.get<string>("lms.publicRateLimitSecret") ?? process.env.LMS_PUBLIC_RATE_LIMIT_SECRET
    ?? (["test", "development"].includes(environment ?? "") ? "lms-public-development-only" : undefined);
  if (!secret?.trim()) throw new Error("LMS_PUBLIC_RATE_LIMIT_SECRET is required outside test/development");
  const configured = options.trustedPeers ?? host.config?.get<string[]>("lms.publicTrustedPeers")
    ?? (process.env.LMS_PUBLIC_TRUSTED_PEERS?.split(",").map(value => value.trim()).filter(Boolean) ?? []);
  // No CIDR, hostnames, wildcard, or implicit proxy trust.
  const trusted = new Set(configured.map(normalizeIp));
  const now = options.now ?? Date.now;
  const ipFor = (ctx: PublicRequest) => {
    const peer = normalizeIp(ctx.req?.socket?.remoteAddress ?? "");
    if (!trusted.has(peer)) return peer;
    const forwarded = ctx.get("X-Forwarded-For").trim();
    if (!forwarded) return peer;
    // Multiple hops are ambiguous. Never trust the leftmost address of a chain.
    if (forwarded.includes(",")) throw new Error("LMS_PUBLIC_AMBIGUOUS_FORWARDED_PEER");
    return normalizeIp(forwarded);
  };
  const claim = async (ctx: PublicRequest, budgets: readonly { budget: Budget; value: string }[]) => {
    const instant = now();
    try {
      if (!Number.isSafeInteger(instant)) throw new Error("LMS_PUBLIC_INVALID_CLOCK");
      const meta = host.db.metadata.get(BUCKET);
      const column = (name: string) => {
        const attribute = meta.attributes[name];
        if (!attribute || !("columnName" in attribute) || !attribute.columnName) throw new Error("LMS_PUBLIC_BUCKET_METADATA");
        return attribute.columnName;
      };
      const key = column("bucketKey"), count = column("count"), expires = column("expiresAt"), start = column("windowStart"), id = column("id");
      for (let attempt = 0; ; attempt++) {
        try {
          await host.db.connection.transaction(async trx => {
            const table = () => host.db.getConnection(meta.tableName).transacting(trx);
            const postgres = host.db.dialect.client === "postgres";
            if (!postgres && host.db.dialect.client !== "sqlite") throw new Error("LMS_PUBLIC_UNSUPPORTED_DATABASE");
            // SQLite's first statement is a write: acquire the writer lock before any read/insert race.
            // Bounded cleanup: each claim deletes at most one batch of buckets past expiresAt + 24h, so a large
            // expired backlog drains over later claims instead of refusing ordinary requests.
            const cutoff = new Date(instant - RETENTION_MS).toISOString();
            const expired = table().select(id).where(expires, "<", cutoff).orderBy(id).limit(CLEANUP_LIMIT);
            // Rows another claim is already removing are its own: never wait for them.
            await table().whereIn(id, postgres ? expired.forUpdate().skipLocked() : expired).delete();
            for (const { budget, value } of budgets) {
              const windowStart = new Date(Math.floor(instant / budget.windowMs) * budget.windowMs).toISOString();
              const windowEnd = Date.parse(windowStart) + budget.windowMs;
              const bucketKey = createHmac("sha256", secret).update(JSON.stringify([
                budget.dimension, value, budget.routeGroup, windowStart,
              ])).digest("hex");
              // Only claims on the same bucket wait for each other, the missing-row case included, with or without the
              // separately installed unique key. Budgets are claimed in one order, so two claims can't deadlock.
              if (postgres) await trx.raw("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", [bucketKey]);
              const rows = await table().where(key, bucketKey).select(id, count).limit(2);
              if (rows.length > 1) throw new Error("LMS_PUBLIC_DUPLICATE_BUCKET");
              if (rows.length === 0) {
                await table().insert({ [key]: bucketKey, [count]: 1, [start]: windowStart, [expires]: new Date(windowEnd).toISOString() });
              } else {
                if (!Number.isSafeInteger(rows[0][count]) || rows[0][count] < 0) throw new Error("LMS_PUBLIC_INVALID_COUNTER");
                const updated = await table().where(id, rows[0][id]).where(count, "<", budget.limit).increment(count, 1);
                if (updated !== 1) {
                  ctx.set("Retry-After", String(Math.max(1, Math.ceil((windowEnd - instant) / 1000))));
                  refusal(429, "Too many public LMS requests.");
                }
              }
            }
          });
          return;
        } catch (error) {
          const code = (error as { code?: string }).code;
          // A unique race aborts a PostgreSQL transaction; retry in a fresh transaction, never in the failed one.
          if (attempt >= 4 || !["23505", "40001", "40P01", "SQLITE_BUSY", "SQLITE_BUSY_SNAPSHOT", "SQLITE_CONSTRAINT_UNIQUE"].includes(code ?? "")) throw error;
          await new Promise(resolve => setTimeout(resolve, 5 * (attempt + 1)));
        }
      }
    } catch (error) {
      if ((error as { status?: number }).status === 429) throw error;
      refusal(503, "Public LMS request limiting is unavailable.");
    }
  };
  const withPeer = async (ctx: PublicRequest, form: boolean, contact?: string) => {
    let ip: string;
    try { ip = ipFor(ctx); } catch { return refusal(503, "Public LMS request limiting is unavailable."); }
    return claim(ctx, form ? [
      { budget: PUBLIC_FORM_IP_BUDGET, value: ip },
      { budget: PUBLIC_FORM_CONTACT_BUDGET, value: normalizePublicContact(contact!) },
    ] : [{ budget: PUBLIC_READ_BUDGET, value: ip }]);
  };
  return {
    claimExam: async (ctx: PublicRequest, tokenHash: string) => {
      let ip: string;
      try { ip = ipFor(ctx); } catch { return refusal(503, "Public LMS request limiting is unavailable."); }
      return claim(ctx, [
        { budget: EXAM_TOKEN_BUDGET, value: `exam-token:${tokenHash}` },
        { budget: EXAM_ADDRESS_BUDGET, value: `exam-address:${ip}` },
      ]);
    },
    claimRead: (ctx: PublicRequest) => withPeer(ctx, false),
    claimForm: (ctx: PublicRequest, contact: string) => withPeer(ctx, true, contact),
  };
}
