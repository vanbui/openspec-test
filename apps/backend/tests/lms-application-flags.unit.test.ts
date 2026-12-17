import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { isCsrmAppEnabled } from "../src/csrm/config";
import csrmAppEnabled from "../src/policies/csrm-app-enabled";
import idamboxAppEnabled from "../src/policies/idambox-app-enabled";
import {
  ApplicationConfigError,
  assertApplicationRoutePolicies,
  collectApiRoutes,
  isApplicationEnabled,
  isApplicationUsable,
  readApplicationEnablement,
} from "../src/platform/application-config";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Plan 01-04 (docs/contract-gaps/lms-application-flags.md, P1-16, P1-17): one parser for the application flags, the
 * generic `global::idambox-app-enabled` gate, the unchanged CSRM wrapper, and content types that stay registered under
 * every flag combination (D-02).
 */

const CSRM_REFUSAL = "CSRM application behavior is disabled. Set IDAMBOX_APP_CSRM_ENABLED=true to enable CSRM routes.";
const FLAG_VARIABLES = ["IDAMBOX_APP_CSRM_ENABLED", "IDAMBOX_APP_LMS_ENABLED", "csrmAppIsEnabled"] as const;
const RENAMED = 'csrmAppIsEnabled was renamed to IDAMBOX_APP_CSRM_ENABLED; set IDAMBOX_APP_CSRM_ENABLED to "true" or "false" and remove csrmAppIsEnabled.';

function forbiddenRecorder() {
  const messages: string[] = [];
  return { messages, context: { forbidden: (message: string) => { messages.push(message); return false; } } };
}

async function withFlags<T>(flags: Partial<Record<(typeof FLAG_VARIABLES)[number], string>>, action: () => Promise<T> | T): Promise<T> {
  const prior = new Map(FLAG_VARIABLES.map((name) => [name, process.env[name]] as const));
  for (const name of FLAG_VARIABLES) {
    if (flags[name] === undefined) delete process.env[name];
    else process.env[name] = flags[name];
  }
  try {
    return await action();
  } finally {
    for (const [name, value] of prior) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

test("IDAMBOX_APP_CSRM_ENABLED alone decides CSRM, and CSRM defaults off", () => {
  assert.equal(readApplicationEnablement({ IDAMBOX_APP_CSRM_ENABLED: "true" }).enabled.csrm, true);
  assert.equal(readApplicationEnablement({ IDAMBOX_APP_CSRM_ENABLED: "false" }).enabled.csrm, false);
  assert.equal(readApplicationEnablement({}).enabled.csrm, false);
  assert.deepEqual(readApplicationEnablement({ IDAMBOX_APP_CSRM_ENABLED: "true" }).warnings, []);
});

test("the retired csrmAppIsEnabled stops the boot naming its replacement, whatever its value", () => {
  for (const environment of [
    { csrmAppIsEnabled: "true" },
    { csrmAppIsEnabled: "false" },
    { csrmAppIsEnabled: "" },
    { csrmAppIsEnabled: "true", IDAMBOX_APP_CSRM_ENABLED: "true" },
    { csrmAppIsEnabled: "false", IDAMBOX_APP_CSRM_ENABLED: "true" },
  ]) {
    assert.throws(
      () => readApplicationEnablement(environment),
      (error: unknown) => error instanceof ApplicationConfigError && error.message === RENAMED,
      `RETIRED_${JSON.stringify(environment)}`,
    );
  }
});

test("LMS defaults off, iam is always enabled, and unknown applications are refused", () => {
  const defaults = readApplicationEnablement({});
  assert.deepEqual({ ...defaults.enabled }, { csrm: false, lms: false, iam: true });
  assert.equal(readApplicationEnablement({ IDAMBOX_APP_LMS_ENABLED: "true" }).enabled.lms, true);
  assert.equal(readApplicationEnablement({ IDAMBOX_APP_LMS_ENABLED: "false" }).enabled.lms, false);
  for (const unknown of ["CSRM", "lms ", "scim", "", undefined, null, 1]) {
    assert.equal(isApplicationEnabled(unknown, { IDAMBOX_APP_LMS_ENABLED: "true", IDAMBOX_APP_CSRM_ENABLED: "true" }), false, `UNKNOWN_${String(unknown)}`);
  }
});

test("an empty or malformed explicit flag is a configuration error naming the variable, never enabling", () => {
  for (const variable of ["IDAMBOX_APP_CSRM_ENABLED", "IDAMBOX_APP_LMS_ENABLED"]) {
    for (const value of ["", " ", "TRUE", "1", "yes", "on", "true ", "False"]) {
      assert.throws(
        () => readApplicationEnablement({ [variable]: value }),
        (error: unknown) => error instanceof ApplicationConfigError
          && error.message === `${variable} must be exactly "true" or "false" when set.`,
        `MALFORMED_${variable}_${JSON.stringify(value)}`,
      );
    }
  }
});

test("an application is usable for grants only when enabled and its persisted Application row is active", () => {
  const environment = { IDAMBOX_APP_LMS_ENABLED: "true", IDAMBOX_APP_CSRM_ENABLED: "true" };
  assert.equal(isApplicationUsable("lms", "active", environment), true);
  assert.equal(isApplicationUsable("csrm", "active", environment), true);
  assert.equal(isApplicationUsable("iam", "active", {}), true);
  for (const status of ["inactive", "retired", "", null, undefined]) {
    assert.equal(isApplicationUsable("lms", status, environment), false, `STATUS_${String(status)}`);
    assert.equal(isApplicationUsable("iam", status, environment), false, `IAM_STATUS_${String(status)}`);
  }
  assert.equal(isApplicationUsable("lms", "active", {}), false, "DISABLED_LMS_USABLE");
  assert.equal(isApplicationUsable("unknown", "active", environment), false);
});

test("the CSRM wrapper and isCsrmAppEnabled follow IDAMBOX_APP_CSRM_ENABLED with the exact refusal message", async () => {
  await withFlags({ IDAMBOX_APP_CSRM_ENABLED: "true" }, () => {
    assert.equal(isCsrmAppEnabled(), true);
    assert.equal(csrmAppEnabled(forbiddenRecorder().context), true);
  });
  await withFlags({}, () => {
    const recorder = forbiddenRecorder();
    assert.equal(isCsrmAppEnabled(), false);
    assert.equal(csrmAppEnabled(recorder.context), false);
    assert.deepEqual(recorder.messages, [CSRM_REFUSAL]);
    assert.equal(csrmAppEnabled({}), false);
  });
  await withFlags({ IDAMBOX_APP_CSRM_ENABLED: "false" }, () => {
    const recorder = forbiddenRecorder();
    assert.equal(csrmAppEnabled(recorder.context), false);
    assert.deepEqual(recorder.messages, [CSRM_REFUSAL]);
  });
  await withFlags({ IDAMBOX_APP_CSRM_ENABLED: "maybe" }, () => {
    assert.equal(isCsrmAppEnabled(), false, "MALFORMED_FLAG_ENABLED_CSRM");
  });
  await withFlags({ csrmAppIsEnabled: "true" }, () => {
    const recorder = forbiddenRecorder();
    assert.equal(isCsrmAppEnabled(), false, "RETIRED_NAME_ENABLED_CSRM");
    assert.equal(csrmAppEnabled(recorder.context), false);
    assert.deepEqual(recorder.messages, [CSRM_REFUSAL]);
  });
});

test("the generic gate admits an enabled application and refuses a disabled, unknown or reserved one", async () => {
  await withFlags({ IDAMBOX_APP_CSRM_ENABLED: "true" }, () => {
    assert.equal(idamboxAppEnabled(forbiddenRecorder().context, { application: "csrm" }), true);
    assert.equal(idamboxAppEnabled(forbiddenRecorder().context, { application: "iam" }), true);

    const lms = forbiddenRecorder();
    assert.equal(idamboxAppEnabled(lms.context, { application: "lms" }), false, "DISABLED_LMS_ROUTE_ADMITTED");
    assert.deepEqual(lms.messages, ["LMS application behavior is disabled."]);

    for (const config of [undefined, {}, { application: "scim" }, { application: "requested" }]) {
      const recorder = forbiddenRecorder();
      assert.equal(idamboxAppEnabled(recorder.context, config), false, `ADMITTED_${JSON.stringify(config)}`);
      assert.equal(recorder.messages.length, 1);
    }
  });
  await withFlags({ IDAMBOX_APP_LMS_ENABLED: "true" }, () => {
    assert.equal(idamboxAppEnabled(forbiddenRecorder().context, { application: "lms" }), true);
    assert.equal(idamboxAppEnabled(forbiddenRecorder().context, { application: "csrm" }), false);
  });
  await withFlags({ IDAMBOX_APP_LMS_ENABLED: "on" }, () => {
    assert.equal(idamboxAppEnabled(forbiddenRecorder().context, { application: "lms" }), false, "MALFORMED_FLAG_ADMITTED");
  });
});

test("A-WR-02: with LMS off every exam path, canonical or not, answers the uniform 404", async () => {
  await withFlags({}, () => {
    for (const [method, path] of [["GET", "/api/v1/lms/exam/session"], ["GET", "/api/v1/lms/exam/session/"],
      ["get", "/api/v1/lms/exam/SESSION"], ["POST", "/API/v1/lms/exam/attempt/submit//"], ["PUT", "/api/v1/lms/exam/attempt/"]]) {
      const recorder = forbiddenRecorder();
      assert.throws(() => idamboxAppEnabled({ ...recorder.context, request: { method, path } } as never, { application: "lms" }),
        (error: { status?: number; message?: string }) => error.status === 404 && error.message === "Exam link unavailable.", `${method} ${path}`);
      assert.deepEqual(recorder.messages, []);
    }
    const other = forbiddenRecorder();
    assert.equal(idamboxAppEnabled({ ...other.context, request: { method: "GET", path: "/api/v1/lms/classes" } } as never, { application: "lms" }), false);
    assert.deepEqual(other.messages, ["LMS application behavior is disabled."]);
  });
});

test("route registration refuses an unknown application, a bare policy name and a misplaced reserved value", () => {
  const route = (method: string, routePath: string, application: unknown) => ({
    method, path: routePath, config: { policies: [{ name: "global::idambox-app-enabled", config: { application } }] },
  });
  assertApplicationRoutePolicies([
    route("GET", "/v1/lms/test-only", "lms"),
    route("POST", "/v1/test-only", "csrm"),
    route("GET", "/v1/me/access", "requested"),
    { method: "GET", path: "/v1/other", config: { policies: ["global::csrm-app-enabled", "global::csrm-authorization"] } },
    { method: "GET", path: "/v1/none" },
  ]);
  for (const bad of [
    route("GET", "/v1/lms/test-only", "unknown"),
    route("GET", "/v1/lms/test-only", undefined),
    route("GET", "/v1/lms/test-only", "requested"),
    route("POST", "/v1/me/access", "requested"),
    { method: "GET", path: "/v1/bare", config: { policies: ["global::idambox-app-enabled"] } },
  ]) {
    assert.throws(() => assertApplicationRoutePolicies([bad]), ApplicationConfigError, `REGISTERED_${JSON.stringify(bad)}`);
  }
});

test("collectApiRoutes reads both router module shapes", () => {
  const routes = collectApiRoutes({
    a: { routes: { core: { routes: [{ method: "GET", path: "/a" }] }, custom: [{ method: "POST", path: "/b" }] as never } },
    b: {},
  });
  assert.deepEqual(routes.map((entry) => entry.path), ["/a", "/b"]);
});

type RunningStrapi = {
  contentTypes: Record<string, unknown>;
  get: (name: string) => { get: (uid: string) => unknown };
  destroy: () => Promise<void>;
};

const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "lms-application-flags");

test("production content types stay registered and the generic gate is mounted under every flag combination", async () => {
  const bootVariables = [
    "APP_KEYS", "ADMIN_JWT_SECRET", "API_TOKEN_SALT", "TRANSFER_TOKEN_SALT", "ENCRYPTION_KEY", "JWT_SECRET",
    "DATABASE_CLIENT", "DATABASE_FILENAME", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CORE", "IDAMBOX_SEED_IAM",
    "STRAPI_DISABLE_UPDATE_NOTIFICATION", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION",
  ];
  const prior = new Map(bootVariables.map((name) => [name, process.env[name]] as const));
  await mkdir(databaseDir, { recursive: true });
  const databaseFilename = path.join(databaseDir, `flags-${process.pid}.sqlite`);
  Object.assign(process.env, {
    APP_KEYS: "application-flags-1,application-flags-2",
    ADMIN_JWT_SECRET: "application-flags-admin",
    API_TOKEN_SALT: "application-flags-api",
    TRANSFER_TOKEN_SALT: "application-flags-transfer",
    ENCRYPTION_KEY: "application-flags-encryption",
    JWT_SECRET: "application-flags-jwt",
    DATABASE_CLIENT: "sqlite",
    DATABASE_FILENAME: path.relative(appDir, databaseFilename),
    IDAMBOX_SEED_CSRM: "false",
    IDAMBOX_SEED_CORE: "false",
    IDAMBOX_SEED_IAM: "false",
    STRAPI_DISABLE_UPDATE_NOTIFICATION: "true",
    STRAPI_ADMIN_AUTO_OPEN: "false",
    IDAMBOX_KEYCLOAK_PROVISIONING: "false",
    IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
  });

  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => { load: () => Promise<RunningStrapi> };
  };
  try {
    await rm(databaseFilename, { force: true });
    const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
    const boot = async () => {
      const created = strapiPackage.createStrapi(compiled) as unknown as { load: () => Promise<RunningStrapi>; cron: { destroy: () => void } };
      // A refused boot has already scheduled Strapi's telemetry job, whose timer would keep this process alive.
      try { return await created.load(); }
      finally { created.cron.destroy(); }
    };

    const registrations: string[][] = [];
    for (const flags of [
      {},
      { IDAMBOX_APP_CSRM_ENABLED: "true" },
      { IDAMBOX_APP_CSRM_ENABLED: "false", IDAMBOX_APP_LMS_ENABLED: "true" },
      { IDAMBOX_APP_CSRM_ENABLED: "true", IDAMBOX_APP_LMS_ENABLED: "false" },
    ]) {
      await withFlags(flags, async () => {
        const strapi = await boot();
        try {
          registrations.push(Object.keys(strapi.contentTypes).filter((uid) => uid.startsWith("api::")).sort());
          const gate = strapi.get("policies").get("global::idambox-app-enabled") as typeof idamboxAppEnabled | undefined;
          assert.equal(typeof gate, "function", "GENERIC_GATE_NOT_MOUNTED");
          const recorder = forbiddenRecorder();
          assert.equal(gate!(recorder.context, { application: "lms" }), flags.IDAMBOX_APP_LMS_ENABLED === "true", `LMS_GATE_${JSON.stringify(flags)}`);
          assert.equal(typeof strapi.get("policies").get("global::csrm-app-enabled"), "function");
          // register() validates what collectApiRoutes reads from strapi.apis; prove that shape reaches the real routes.
          const mounted = collectApiRoutes((strapi as unknown as { apis: Parameters<typeof collectApiRoutes>[0] }).apis);
          assert.ok(mounted.some((route) => route.method === "GET" && route.path === "/v1/me/access"), "API_ROUTES_NOT_COLLECTED");
        } finally {
          await strapi.destroy();
        }
      });
    }
    assert.ok(registrations[0].length > 0 && registrations[0].includes("api::role.role"));
    for (const registration of registrations.slice(1)) assert.deepEqual(registration, registrations[0], "REGISTRATION_DEPENDS_ON_FLAGS");

    await withFlags({ IDAMBOX_APP_CSRM_ENABLED: "true", IDAMBOX_APP_LMS_ENABLED: "yes" }, async () => {
      await assert.rejects(boot(), /IDAMBOX_APP_LMS_ENABLED must be exactly/, "MALFORMED_FLAG_BOOTED");
    });
    await withFlags({ csrmAppIsEnabled: "true" }, async () => {
      await assert.rejects(boot(), /csrmAppIsEnabled was renamed to IDAMBOX_APP_CSRM_ENABLED/, "RETIRED_FLAG_BOOTED");
    });
  } finally {
    await rm(databaseFilename, { force: true });
    for (const [name, value] of prior) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
