import { existsSync } from "node:fs";
import path from "node:path";
import type { Core } from "@strapi/strapi";

/**
 * Fixture setup uses the running runtime's capability; requests and guard assertions remain untrusted.
 * A pre-Phase-21 runtime (the upgrade tests' snapshot build) has no membership guard and no capability,
 * so its fixture writes run as they did then.
 */
export function seedMemberships<T>(host: Core.Strapi, write: () => Promise<T>): Promise<T> {
  const modulePath = path.resolve(host.dirs.dist.root, "src/lms/enrolment/membership");
  if (!existsSync(`${modulePath}.js`)) return write();
  const membership = require(modulePath) as typeof import("../../src/lms/enrolment/membership");
  return membership.withSeedClassMemberships(host, write);
}
