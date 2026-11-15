import path from "node:path";
import type { Core } from "@strapi/strapi";

/**
 * Since 07-14 a normal boot with LMS enabled starts the shared job worker. Tests that drive the runner by hand stop
 * that instance's worker first, through the booted instance's own compiled lifecycle (workers are module-scoped).
 */
export async function stopBackgroundJobWorker(strapi: Core.Strapi): Promise<void> {
  const lifecycle = require(path.join(strapi.dirs.dist.root, "src/platform/jobs/lifecycle.js")) as typeof import("../../src/platform/jobs/lifecycle");
  await lifecycle.stopJobWorker(strapi);
}
