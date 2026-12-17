import type { Core } from "@strapi/strapi";

import { markAdministrationBoot } from "../platform/boot-mode";
import { ApplicationSlugMigrationError, reverseApplicationSlugs } from "./migrate-application-slugs";

/*
 * `pnpm --dir apps/backend application-slugs:reverse -- --confirm`: record 8's rollback, run before starting the release
 * that preceded the canonical slugs. It boots without a listener in administration mode (no seeds or workers), whose
 * own bootstrap leaves the canonical slugs as they are, then maps them back to idambox-*. Same collision rules.
 */
type Backend = { load(): Promise<Core.Strapi>; destroy(): Promise<void> };
type Runtime = Pick<typeof import("@strapi/strapi"), "compileStrapi" | "createStrapi">;

export async function runApplicationSlugsCli(args: string[], runtime: Runtime, appDir: string,
  output: (line: string) => void): Promise<number> {
  const values = args[0] === "--" ? args.slice(1) : args;
  if (values.length !== 1 || values[0] !== "--confirm") {
    output("Usage: application-slugs:reverse -- --confirm\n");
    return 1;
  }
  markAdministrationBoot();
  let backend: Backend | undefined;
  try {
    const compiled = await runtime.compileStrapi({ appDir });
    backend = runtime.createStrapi({ appDir, distDir: compiled.distDir }) as unknown as Backend;
    const strapi = await backend.load();
    const plan = await reverseApplicationSlugs(strapi);
    output(plan.steps.length
      ? `Application slugs reversed: ${plan.steps.map((step) => `${step.from} -> ${step.to}`).join(", ")}.\n`
      : "Application slugs already use the previous release's values; nothing changed.\n");
    return 0;
  } catch (error) {
    output(error instanceof ApplicationSlugMigrationError
      ? `Application slug reverse refused: ${error.message}\n`
      : "Application slug reverse failed; nothing was committed.\n");
    return 1;
  } finally {
    await backend?.destroy().catch(() => undefined);
  }
}

if (require.main === module) {
  void runApplicationSlugsCli(process.argv.slice(2), require("@strapi/strapi"), process.cwd(), (line) => process.stdout.write(line))
    .then((status) => { process.exitCode = status; }, () => { process.exitCode = 1; });
}
