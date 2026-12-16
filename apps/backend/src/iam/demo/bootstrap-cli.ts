import path from "node:path";
import type { Core } from "@strapi/strapi";
import { administerSourceToken } from "../scim/token-service";
import { registerIdentitySource } from "../identity/source-registration";
import { markAdministrationBoot } from "../../bootstrap/boot-mode";
import { reconcileAssessmentRiskTypes } from "../../bootstrap/seed-assessment-workflow";

const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const STACKS = new Set(["local", "demo"]);
const NAME = /^[\p{L}][\p{L}' -]{0,99}$/u;
const EMAIL = /^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]+$/;
const USERNAME = /^[a-z0-9._-]{1,100}$/;

export const DEMO_IDENTITY_SOURCE = Object.freeze({
  name: "midPoint (demo)", username: "midpoint-demo-provisioning",
  email: "midpoint-demo-provisioning@idambox.test", displayName: "midPoint (demo) provisioning",
});

export type DemoPersona = {
  username: string; email: string; firstName: string; lastName: string; displayName: string; roles: string[];
};

/** Fails closed: this command is for a Demo environment or local stack, never development or an unnamed deployment. */
export function assertDemoStack(env: Record<string, string | undefined>): void {
  if (env.NODE_ENV !== "production" || !STACKS.has(env.IDAMBOX_STACK ?? "")) throw new Error("IAM_DEMO_STACK_REQUIRED");
  if (env.CSRM_DEV_IDENTITY === "true") throw new Error("IAM_DEMO_STACK_REQUIRED");
  if (env.IDAMBOX_KEYCLOAK_PROVISIONING !== "true" || env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION !== "true") {
    throw new Error("IAM_DEMO_KEYCLOAK_REQUIRED");
  }
}

/** The manifest is docker/showcase/personas.json on stdin. Only these fields cross; a password never does. */
export function parseDemoPersonas(text: string): DemoPersona[] {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("IAM_DEMO_MANIFEST_INVALID"); }
  const personas = (parsed as { personas?: unknown } | null)?.personas;
  if (!Array.isArray(personas) || personas.length === 0) throw new Error("IAM_DEMO_MANIFEST_INVALID");
  const seen = new Set<string>();
  return personas.map((persona: Partial<DemoPersona> | null) => {
    const { username, email, firstName, lastName, displayName, roles } = persona ?? {};
    if (typeof username !== "string" || !USERNAME.test(username) || typeof email !== "string" || !EMAIL.test(email)
      || typeof firstName !== "string" || !NAME.test(firstName) || typeof lastName !== "string" || !NAME.test(lastName)
      || typeof displayName !== "string" || !NAME.test(displayName) || !Array.isArray(roles)
      || roles.some(role => typeof role !== "string" || role.length === 0) || seen.has(username) || seen.has(email)) {
      throw new Error("IAM_DEMO_MANIFEST_INVALID");
    }
    seen.add(username).add(email);
    return { username, email, firstName, lastName, displayName, roles };
  });
}

async function roleDocumentIds(strapi: Core.Strapi, names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const name of names) {
    const roles = await strapi.documents(ROLE).findMany({ filters: { name: { $eq: name } }, limit: 2 });
    if (roles.length !== 1) throw new Error("IAM_DEMO_ROLE_NOT_FOUND");
    ids.push(roles[0].documentId);
  }
  return ids;
}

/** Idempotent. Provisioning adopts each persona's Keycloak account by email and writes externalSubject back. */
export async function applyDemoBootstrap(strapi: Core.Strapi, personas: DemoPersona[]) {
  await registerIdentitySource(strapi, DEMO_IDENTITY_SOURCE);
  let created = 0;
  for (const persona of personas) {
    const { roles, ...identity } = persona;
    const existing = await strapi.documents(USER).findMany({
      filters: { $or: [{ email: { $eq: persona.email } }, { username: { $eq: persona.username } }] }, limit: 2,
    });
    if (existing.length > 1) throw new Error("IAM_DEMO_PERSONA_CONFLICT");
    if (existing[0]?.accountStatus === "inactive") throw new Error("IAM_DEMO_PERSONA_INACTIVE");
    const roleIds = await roleDocumentIds(strapi, roles);
    const user = existing[0]
      ? existing[0].externalSubject ? existing[0]
        : await strapi.documents(USER).update({ documentId: existing[0].documentId, data: { ...identity, roles: roleIds } as never })
      : await strapi.documents(USER).create({
        data: { ...identity, accountStatus: "active", protected: false, grantsGeneration: 0, roles: roleIds } as never,
      });
    if (!existing[0]) created += 1;
    if (!user?.externalSubject) throw new Error("IAM_DEMO_PERSONA_UNLINKED");
  }
  return { personas: personas.length, created };
}

/** Issues the first token, or rotates a stale one. A production image has no compiler for scim:token's boot. */
export async function issueDemoScimToken(strapi: Core.Strapi): Promise<string> {
  const result = await administerSourceToken(strapi, DEMO_IDENTITY_SOURCE.name);
  if (!("token" in result)) throw new Error("IAM_DEMO_TOKEN_NOT_ISSUED");
  return result.token;
}

/** The CSRM reference catalogue a Demo assessment needs: the Risk Types AI proposals are made for. Idempotent. */
export async function applyDemoReferenceData(strapi: Core.Strapi) {
  try {
    return { riskTypes: await reconcileAssessmentRiskTypes(strapi) };
  } catch (error) {
    // The control library comes with the image's CSRM seed (IDAMBOX_SEED_CSRM), so say which part is missing.
    if (error instanceof Error && /controls were not found/.test(error.message)) throw new Error("IAM_DEMO_CONTROLS_MISSING");
    throw error;
  }
}

export const DEMO_STRAPI_ADMINISTRATOR = Object.freeze({ firstname: "IdamBox", lastname: "Administrator", email: "strapi-admin@idambox.test" });

type AdminUserService = {
  exists: () => Promise<boolean>;
  createFirstAdmin: (attributes: { firstname: string; lastname: string; email: string; password: string }) => Promise<unknown>;
};

/** The password is the one line on stdin, and must satisfy Strapi's own rule for an administrator's password. */
export function parseAdministratorPassword(text: string): string {
  const password = text.replace(/\r?\n$/, "");
  if (!/^[\x21-\x7e]{16,72}$/.test(password) || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("IAM_DEMO_ADMIN_PASSWORD_INVALID");
  }
  return password;
}

/**
 * Creates the first Strapi administrator, so /admin/register-admin never waits for a stranger. Idempotent: with any
 * administrator present it changes nothing, so a password changed in the panel stays.
 */
export async function ensureStrapiAdministrator(strapi: Core.Strapi, password: string): Promise<{ created: boolean }> {
  const users = strapi.service("admin::user") as unknown as AdminUserService;
  if (await users.exists()) return { created: false };
  await users.createFirstAdmin({ ...DEMO_STRAPI_ADMINISTRATOR, password });
  return { created: true };
}

const COMMANDS = new Set(["strapi-admin", "personas", "reference-data", "scim-token"]);

async function readStdin(): Promise<string> {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

export async function main() {
  // Strapi logs to stdout while booting. Keep stdout for the one result line, as scim:token does.
  const output = process.stdout.write.bind(process.stdout);
  process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
  try {
    assertDemoStack(process.env);
    const command = process.argv[2];
    if (!COMMANDS.has(command ?? "")) throw new Error("IAM_DEMO_USAGE");
    const personas = command === "personas" ? parseDemoPersonas(await readStdin()) : [];
    const password = command === "strapi-admin" ? parseAdministratorPassword(await readStdin()) : "";
    // Seeds, fixtures and workers would race the running server's database; the command needs none of them.
    markAdministrationBoot();
    const runtime: typeof import("@strapi/strapi") = require("@strapi/strapi");
    const strapi = await runtime.createStrapi({ appDir: process.cwd(), distDir: path.join(process.cwd(), "dist") }).load();
    const result = command === "strapi-admin" ? JSON.stringify(await ensureStrapiAdministrator(strapi, password))
      : command === "personas" ? JSON.stringify(await applyDemoBootstrap(strapi, personas))
      : command === "reference-data" ? JSON.stringify(await applyDemoReferenceData(strapi)) : await issueDemoScimToken(strapi);
    await new Promise<void>((resolve, reject) => { output(`${result}\n`, error => error ? reject(error) : resolve()); });
  } catch (error) {
    process.exitCode = 1;
    const code = error instanceof Error && /^IAM_[A-Z_]+$/.test(error.message) ? error.message : "IAM_DEMO_UNEXPECTED";
    process.stderr.write(`Demo bootstrap failed (${code}).\n`);
  }
  // Every write above has committed. strapi.destroy() can abort a pool an after-commit read still holds, which
  // ends the process on an unhandled rejection, so this short-lived command leaves without it.
  process.exit();
}
if (require.main === module) void main();
