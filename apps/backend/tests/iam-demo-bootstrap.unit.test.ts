import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { applyDemoBootstrap, assertDemoStack, DEMO_IDENTITY_SOURCE, DEMO_STRAPI_ADMINISTRATOR, ensureStrapiAdministrator,
  parseAdministratorPassword, parseDemoPersonas } from "../src/iam/demo/bootstrap-cli";
import * as sourceRegistration from "../src/iam/identity/source-registration";

const ready = { NODE_ENV: "production", IDAMBOX_STACK: "local", IDAMBOX_KEYCLOAK_PROVISIONING: "true", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "true" };
const persona = { username: "sam.reyes", email: "sam.reyes@idambox.test", firstName: "Sam", lastName: "Reyes", displayName: "Sam Reyes", roles: [] as string[] };
const analyst = { ...persona, username: "bob.doe", email: "bob.doe@idambox.com", firstName: "Bob", lastName: "Doe", displayName: "Bob Doe", roles: ["Security Analyst"] };

test("runs only in a production build of a named stack with Keycloak on", () => {
  assert.doesNotThrow(() => assertDemoStack(ready));
  assert.doesNotThrow(() => assertDemoStack({ ...ready, IDAMBOX_STACK: "demo" }));
  for (const change of [{ IDAMBOX_STACK: undefined }, { IDAMBOX_STACK: "production" }, { IDAMBOX_STACK: "" },
    { NODE_ENV: "development" }, { CSRM_DEV_IDENTITY: "true" }, { IDAMBOX_KEYCLOAK_PROVISIONING: "false" },
    { IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: undefined }]) {
    assert.throws(() => assertDemoStack({ ...ready, ...change }), /IAM_DEMO_/);
  }
});

test("the manifest carries only validated identity fields", () => {
  const parsed = parseDemoPersonas(JSON.stringify({ personas: [{ ...persona, password: "never-crosses", keycloakId: "x" }] }));
  assert.deepEqual(parsed, [persona]);
  for (const text of ["", "null", "{}", '{"personas":[]}', '{"personas":[null]}',
    JSON.stringify({ personas: [{ ...persona, email: "not an email" }] }),
    JSON.stringify({ personas: [{ ...persona, roles: "Security Analyst" }] }),
    JSON.stringify({ personas: [{ ...persona, roles: [""] }] }),
    JSON.stringify({ personas: [persona, persona] })]) {
    assert.throws(() => parseDemoPersonas(text), /IAM_DEMO_MANIFEST_INVALID/);
  }
});

type Row = { documentId: string; email: string; username: string; externalSubject?: string | null; roles?: string[]; accountStatus?: string };

function fakeStrapi(users: Row[], options: { link?: boolean; roles?: Record<string, number> } = {}) {
  const writes: { action: string; data: Record<string, unknown> }[] = [];
  const documents = (uid: string) => {
    if (uid === "api::role.role") {
      return { findMany: async ({ filters }: { filters: { name: { $eq: string } } }) =>
        Array.from({ length: options.roles?.[filters.name.$eq] ?? 1 }, (_, index) => ({ documentId: `role-${index}` })) };
    }
    return {
      findMany: async ({ filters }: { filters: { $or: [{ email: { $eq: string } }, { username: { $eq: string } }] } }) =>
        users.filter(user => user.email === filters.$or[0].email.$eq || user.username === filters.$or[1].username.$eq),
      create: async ({ data }: { data: Row }) => {
        writes.push({ action: "create", data: data as unknown as Record<string, unknown> });
        const row = { ...data, documentId: `user-${users.length}`, externalSubject: options.link === false ? null : "subject" };
        users.push(row);
        return row;
      },
      update: async ({ documentId, data }: { documentId: string; data: Row }) => {
        writes.push({ action: "update", data: data as unknown as Record<string, unknown> });
        const row = users.find(user => user.documentId === documentId)!;
        return Object.assign(row, data, { externalSubject: options.link === false ? null : "subject" });
      },
    };
  };
  return { strapi: { documents } as unknown as Core.Strapi, writes };
}

test("registers the source, creates a missing persona and writes nothing on a second run", async (t) => {
  const registered = t.mock.method(sourceRegistration, "registerIdentitySource", async () => ({}));
  const users: Row[] = [];
  const { strapi, writes } = fakeStrapi(users);
  assert.deepEqual(await applyDemoBootstrap(strapi, [persona]), { personas: 1, created: 1 });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data.accountStatus, "active");
  assert.equal(writes[0].data.protected, false);
  assert.equal("password" in writes[0].data, false);
  assert.equal("externalSubject" in writes[0].data, false);
  assert.deepEqual(await applyDemoBootstrap(strapi, [persona]), { personas: 1, created: 0 });
  assert.equal(writes.length, 1);
  assert.deepEqual(registered.mock.calls[0].arguments[1], DEMO_IDENTITY_SOURCE);
});

test("a seeded persona without a subject is written again so provisioning links it", async (t) => {
  t.mock.method(sourceRegistration, "registerIdentitySource", async () => ({}));
  const { strapi, writes } = fakeStrapi([{ documentId: "seeded", email: analyst.email, username: analyst.username }]);
  await applyDemoBootstrap(strapi, [analyst]);
  assert.equal(writes[0].action, "update");
  assert.deepEqual(writes[0].data.roles, ["role-0"]);
});

test("refuses an unlinked persona, an unknown or ambiguous Role and two matching users", async (t) => {
  t.mock.method(sourceRegistration, "registerIdentitySource", async () => ({}));
  await assert.rejects(applyDemoBootstrap(fakeStrapi([], { link: false }).strapi, [persona]), /IAM_DEMO_PERSONA_UNLINKED/);
  await assert.rejects(applyDemoBootstrap(fakeStrapi([{ documentId: "gone", email: persona.email, username: persona.username,
    externalSubject: "subject", accountStatus: "inactive" }]).strapi, [persona]), /IAM_DEMO_PERSONA_INACTIVE/);
  await assert.rejects(applyDemoBootstrap(fakeStrapi([], { roles: { "Security Analyst": 0 } }).strapi, [analyst]), /IAM_DEMO_ROLE_NOT_FOUND/);
  await assert.rejects(applyDemoBootstrap(fakeStrapi([], { roles: { "Security Analyst": 2 } }).strapi, [analyst]), /IAM_DEMO_ROLE_NOT_FOUND/);
  await assert.rejects(applyDemoBootstrap(fakeStrapi([
    { documentId: "a", email: persona.email, username: "other" }, { documentId: "b", email: "other@idambox.test", username: persona.username },
  ]).strapi, [persona]), /IAM_DEMO_PERSONA_CONFLICT/);
});

test("creates the first Strapi administrator once, and leaves an existing one alone", async () => {
  const created: unknown[] = [];
  const strapi = { service: (uid: string) => {
    assert.equal(uid, "admin::user");
    return { exists: async () => created.length > 0, createFirstAdmin: async (attributes: unknown) => { created.push(attributes); } };
  } } as unknown as Core.Strapi;
  assert.deepEqual(await ensureStrapiAdministrator(strapi, "Qz7abcdefghijklmnop"), { created: true });
  assert.deepEqual(await ensureStrapiAdministrator(strapi, "Other7abcdefghijklmnop"), { created: false });
  assert.deepEqual(created, [{ ...DEMO_STRAPI_ADMINISTRATOR, password: "Qz7abcdefghijklmnop" }]);
});

test("the administrator's password is one strong line", () => {
  assert.equal(parseAdministratorPassword("Qz7abcdefghijklmnop\n"), "Qz7abcdefghijklmnop");
  for (const text of ["", "\n", "Qz7short", "qz7abcdefghijklmnop", "QZ7ABCDEFGHIJKLMNOP", "Qzabcdefghijklmnopq", "Qz7abcdefgh ijklmnop", "Qz7abcdefghijklmnop\nsecond", `Qz7${"a".repeat(80)}`]) {
    assert.throws(() => parseAdministratorPassword(text), /IAM_DEMO_ADMIN_PASSWORD_INVALID/);
  }
});
