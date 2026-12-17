import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";

import { runEnrolmentUserCreate } from "../src/iam/identity/write-context";
import { identityWriteHooks, registerIdentityWriteHooks, type IdentityWriteHooks } from "../src/iam/identity/write-hooks";

const host = (creates: unknown[] = []) => ({ documents: () => ({ create: async (input: unknown) => { creates.push(input); return input; } }) }) as unknown as Core.Strapi;
const hooks = (data: Record<string, unknown>): IdentityWriteHooks => ({ aroundUserWrite: async (_strapi, _id, work) => work(), aroundRoleWrite: async (_strapi, _uid, _id, work) => work(), takeEnrolmentUserCreate: async () => data });

test("an identity write without registered product hooks is refused", async () => {
  const creates: unknown[] = [];
  const strapi = host(creates);
  assert.throws(() => identityWriteHooks(strapi), { message: "IAM_IDENTITY_WRITE_HOOKS_MISSING" });
  await assert.rejects(runEnrolmentUserCreate(strapi), { message: "IAM_IDENTITY_WRITE_HOOKS_MISSING" });
  assert.deepEqual(creates, []);
});

test("each instance takes one registration, which its writes use", async () => {
  const creates: unknown[] = [];
  const strapi = host(creates);
  registerIdentityWriteHooks(strapi, hooks({ username: "lead@example.test" }));
  assert.throws(() => registerIdentityWriteHooks(strapi, hooks({})), { message: "IAM_IDENTITY_WRITE_HOOKS_DUPLICATE" });
  await runEnrolmentUserCreate(strapi);
  assert.deepEqual(creates, [{ data: { username: "lead@example.test" } }]);
  assert.throws(() => identityWriteHooks(host()), { message: "IAM_IDENTITY_WRITE_HOOKS_MISSING" });
});
