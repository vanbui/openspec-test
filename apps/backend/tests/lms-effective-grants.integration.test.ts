import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { bootDisposableStrapi } from "./helpers/lms-disposable-database";

/*
 * Plan 01-06 (ADR 0007, P1-18): grants load for one application from the database, not by filtering a global Role
 * tree. A person with Roles in csrm and lms gets only the selected application's explicit Roles, its birthright Role,
 * and only that application's Functions, even when a link to another application's Function exists in the data. A
 * disabled, unknown or inactive application yields no grants. A registered source service keeps its iam grant only.
 */

type Doc = { id: number; documentId: string; [key: string]: unknown };
type RunningStrapi = {
  documents: (uid: string) => {
    findMany: (input?: Record<string, unknown>) => Promise<Doc[]>;
    create: (input: { data: Record<string, unknown> }) => Promise<Doc>;
    update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc>;
  };
  db: {
    query: (uid: string) => { findMany: (input?: Record<string, unknown>) => Promise<Doc[]>; findOne: (input: Record<string, unknown>) => Promise<Doc | null>; update: (input: Record<string, unknown>) => Promise<unknown> };
    metadata: { get: (uid: string) => any };
    getConnection: (table: string) => any;
  };
  destroy: () => Promise<void>;
};
type RoleList = Array<{ name?: string; birthright?: boolean; functions?: Array<{ name?: string; functionApis?: Array<{ url?: string }> }> }>;
type Grants = { explicitRoles: RoleList; requestorRoles: RoleList; registeredSourceService: boolean } | null;

const backendDir = path.resolve(__dirname, "..", "..", "..");
const ROLE = "api::role.role";
const FUNCTION = "api::function.function";
const APPLICATION = "api::application.application";
const USER = "api::idambox-user.idambox-user";

const names = (roles: Array<{ name?: string }> = []) => roles.map((role) => role.name).sort();
const urls = (grants: Grants) => [...new Set([...(grants?.explicitRoles ?? []), ...(grants?.requestorRoles ?? [])]
  .flatMap((role) => role.functions ?? []).flatMap((fn) => fn.functionApis ?? []).map((api) => api.url))].sort();

test("grants load per application from the database, isolated from the other application's Roles and Functions", async () => {
  const booted = await bootDisposableStrapi<RunningStrapi>(backendDir, "effective_grants", {
    IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", IDAMBOX_APP_CSRM_ENABLED: "true", IDAMBOX_APP_LMS_ENABLED: "true",
  });
  const savedLms = process.env.IDAMBOX_APP_LMS_ENABLED;
  try {
    const strapi = booted.strapi;
    const { loadEffectiveGrants } = require(path.join(backendDir, "dist", "src", "platform", "effective-grants")) as {
      loadEffectiveGrants: (strapi: unknown, identity: { documentId: string }, application: string) => Promise<Grants>;
    };
    const applications = Object.fromEntries((await strapi.db.query(APPLICATION).findMany()).map((row) => [row.slug as string, row]));
    const [bob] = await strapi.documents(USER).findMany({ filters: { email: { $eq: "bob.doe@idambox.com" } }, populate: { roles: true } });
    const csrmBefore = await loadEffectiveGrants(strapi, bob, "csrm");
    assert.deepEqual(names(csrmBefore?.explicitRoles), ["Security Analyst"]);
    assert.deepEqual(names(csrmBefore?.requestorRoles), ["Requestor"]);
    const csrmUrls = urls(csrmBefore);
    assert.ok(csrmUrls.length > 10 && csrmUrls.every((url) => url?.includes("/api/") && !url.includes("/lms/")));

    // LMS Roles with their own Functions, and many extra LMS catalogue rows.
    const lms = applications.lms;
    const api = (url: string) => strapi.documents("api::function-api.function-api").create({ data: { name: url, url } });
    const tutorFunctions: string[] = [];
    for (let index = 0; index < 25; index++) {
      tutorFunctions.push((await strapi.documents(FUNCTION).create({ data: {
        name: `LMS probe ${index}`, application: lms.documentId, functionApis: [(await api(`GET:/api/v1/lms/probe-${index}`)).documentId],
      } })).documentId);
    }
    const studentFunction = await strapi.documents(FUNCTION).create({ data: {
      name: "LMS student probe", application: lms.documentId, functionApis: [(await api("GET:/api/v1/lms/student-probe")).documentId],
    } });
    const tutor = await strapi.documents(ROLE).create({ data: { name: "LMS tutor probe", application: lms.documentId, birthright: false, functions: tutorFunctions } });
    await strapi.documents(ROLE).create({ data: { name: "LMS student probe", application: lms.documentId, birthright: true, functions: [studentFunction.documentId] } });
    await strapi.documents(USER).update({ documentId: bob.documentId, data: { roles: [...(bob.roles as Doc[]).map((role) => role.documentId), tutor.documentId] } });

    // A link to another application's Function the write invariants would refuse, written underneath them.
    const [csrmFunction] = await strapi.documents(FUNCTION).findMany({ filters: { application: { slug: "csrm" } }, populate: { functionApis: true }, limit: 1 });
    const link = strapi.db.metadata.get(ROLE).attributes.functions.joinTable;
    const tutorRow = await strapi.db.query(ROLE).findOne({ where: { documentId: tutor.documentId } });
    const csrmFunctionRow = await strapi.db.query(FUNCTION).findOne({ where: { documentId: csrmFunction.documentId } });
    await strapi.db.getConnection(link.name).insert({ [link.joinColumn.name]: tutorRow!.id, [link.inverseJoinColumn.name]: csrmFunctionRow!.id });

    const csrmAfter = await loadEffectiveGrants(strapi, bob, "csrm");
    assert.deepEqual(names(csrmAfter?.explicitRoles), ["Security Analyst"], "LMS_ROLE_IN_CSRM_GRANTS");
    assert.deepEqual(names(csrmAfter?.requestorRoles), ["Requestor"], "LMS_BIRTHRIGHT_IN_CSRM_GRANTS");
    assert.deepEqual(urls(csrmAfter), csrmUrls, "CSRM_GRANTS_CHANGED_BY_LMS_ROWS");

    const lmsGrants = await loadEffectiveGrants(strapi, bob, "lms");
    assert.deepEqual(names(lmsGrants?.explicitRoles), ["LMS tutor probe"]);
    assert.deepEqual(names(lmsGrants?.requestorRoles), ["LMS student probe"]);
    const lmsUrls = urls(lmsGrants);
    assert.equal(lmsUrls.length, 26);
    assert.ok(lmsUrls.every((url) => url?.startsWith("GET:/api/v1/lms/")), "FOREIGN_FUNCTION_POPULATED");
    assert.ok(!(lmsGrants?.explicitRoles[0].functions ?? []).some((fn) => fn.name === csrmFunction.name), "CROSS_APPLICATION_LINK_LOADED");

    assert.equal(lmsGrants?.explicitRoles[0].birthright, false, "explicit Role carries its non-birthright evidence");
    assert.equal(lmsGrants?.requestorRoles[0].birthright, true, "birthright evidence is separate from explicit admission");

    // Disabled, unknown and inactive applications yield no grants; the person still resolves.
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    const disabled = await loadEffectiveGrants(strapi, bob, "lms");
    assert.deepEqual([disabled?.explicitRoles, disabled?.requestorRoles], [[], []]);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    const unknown = await loadEffectiveGrants(strapi, bob, "idambox-compliance");
    assert.deepEqual([unknown?.explicitRoles, unknown?.requestorRoles], [[], []]);
    await strapi.db.query(APPLICATION).update({ where: { id: lms.id }, data: { applicationStatus: "inactive" } });
    const inactive = await loadEffectiveGrants(strapi, bob, "lms");
    assert.deepEqual([inactive?.explicitRoles, inactive?.requestorRoles], [[], []]);
    await strapi.db.query(APPLICATION).update({ where: { id: lms.id }, data: { applicationStatus: "active" } });

    // A registered source service: its iam grant only, never a birthright, nothing in csrm.
    const { registerIdentitySource } = require(path.join(backendDir, "dist", "src", "iam", "identity", "source-registration"));
    const source = await registerIdentitySource(strapi, { name: "Grants source", username: "grants-source", email: "grants-source@grants.test", displayName: "Grants source" });
    const service = { documentId: source.serviceUser.documentId as string };
    const iamGrants = await loadEffectiveGrants(strapi, service, "iam");
    assert.equal(iamGrants?.registeredSourceService, true);
    assert.deepEqual([names(iamGrants?.explicitRoles), iamGrants?.requestorRoles], [["Identity Provisioning"], []]);
    const serviceCsrm = await loadEffectiveGrants(strapi, service, "csrm");
    assert.deepEqual([serviceCsrm?.explicitRoles, serviceCsrm?.requestorRoles], [[], []], "SERVICE_RECEIVED_CSRM_GRANTS");

    // An inactive person is not resolved at all.
    await strapi.documents(USER).update({ documentId: bob.documentId, data: { accountStatus: "inactive" } });
    assert.equal(await loadEffectiveGrants(strapi, bob, "csrm"), null);
  } finally {
    if (savedLms === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
    else process.env.IDAMBOX_APP_LMS_ENABLED = savedLms;
    await booted.close();
  }
});
