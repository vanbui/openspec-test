import type { Core } from "@strapi/strapi";
import { registerAuthoringBoundary, registerAuthoringRoutes } from "../authoring/routes";
import { registerOmrRoutes } from "../omr/routes";
import { registerLmsAdminPathBoundary } from "./boundary";
import { isApplicationEnabled } from "../../platform/application-config";

export const LMS_ADMIN_ACTIONS = Object.freeze([
  "admin::lms.online-test.author", "admin::lms.online-test.import", "admin::lms.offline-exam.import",
  "admin::lms.test-assignment.manage", "admin::lms.exam-link.send", "admin::lms.enrolment.approve",
  // lms-phase-19 item 8 (decision 2 option A).
  "admin::lms.sessions.generate", "admin::lms.sessions.change",
  // lms-phase-20-families-consent item 12.
  "admin::lms.families.manage", "admin::lms.learner-history.read",
]);
const actions = [
  { uid: "lms.online-test.author", displayName: "Author LMS online tests" },
  { uid: "lms.online-test.import", displayName: "Import LMS online tests from DOCX" },
  { uid: "lms.offline-exam.import", displayName: "Import LMS offline exam sheets" },
].map(action => ({ ...action, pluginName: "admin", section: "plugins", subCategory: "LMS" }));
const registrations = new WeakMap<Core.Strapi, Promise<{ error?: unknown }>>();

export function startLmsAdminExtensionActions(host: Core.Strapi): void {
  registerAuthoringBoundary(host);
  registerLmsAdminPathBoundary(host);
  if (!isApplicationEnabled("lms")) return;
  registrations.set(host, Promise.resolve(host.service("admin::permission").actionProvider.registerMany(actions))
    .then(() => ({}), (error: unknown) => ({ error })));
}

type FeatureContext = {
  state: { session?: { id: string }; userAbility?: { can: (action: string) => boolean } };
  querystring?: string; body?: unknown;
};

export function lmsFeatures(ctx: FeatureContext): void {
  if (!isApplicationEnabled("lms")) throw Object.assign(new Error("Not found"), { status: 404 });
  if (!ctx.state.session?.id) throw Object.assign(new Error("An authenticated admin session is required."), { status: 401 });
  const granted = LMS_ADMIN_ACTIONS.filter(action => ctx.state.userAbility?.can(action) === true);
  if (!granted.length) throw Object.assign(new Error("Forbidden"), { status: 403 });
  if (ctx.querystring) throw Object.assign(new Error("Invalid request"), { status: 400 });
  ctx.body = { data: { enabled: true, actions: granted } };
}

export async function registerLmsAdminExtensionRoutes(host: Core.Strapi): Promise<void> {
  if (!isApplicationEnabled("lms")) return;
  const registration = await registrations.get(host);
  if (registration?.error) throw registration.error;
  registerAuthoringRoutes(host);
  registerOmrRoutes(host);
  host.server.routes({ type: "admin", prefix: "/lms", routes: [{
    method: "GET", path: "/features", handler: lmsFeatures,
    config: { policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      "admin::isAuthenticatedAdmin",
      // The framework policy combines actions with AND. The handler enforces the required OR and filters the response.
      { name: "admin::hasPermissions", config: { actions: [] } },
    ], auth: { scope: [] } },
  }] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
