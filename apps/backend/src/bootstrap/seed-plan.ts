import type { Core } from "@strapi/strapi";
import { developmentIdentityEnabled } from "../platform/development-identity-enabled";

/** The stacks docker/showcase/showcase.mjs runs: production images that still carry UAT sample data. */
const UAT_STACKS = new Set(["local", "demo"]);

/**
 * UAT sample data never loads under NODE_ENV=production, except in the local showcase and the Demo environment
 * (IDAMBOX_STACK local or demo), which run the production images for UAT.
 */
export function uatSeedAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" || UAT_STACKS.has(env.IDAMBOX_STACK ?? "");
}

/**
 * The CSRM workflow fixtures (requests, questionnaires, assessments, risks, the extra fixture people) on top of the
 * CSRM sample data. They need exactly IDAMBOX_SEED_CSRM=true and then either the development identity, as under
 * `pnpm dev` and every browser suite, or exactly IDAMBOX_SEED_CSRM_UAT=true where UAT data is allowed (the showcase
 * and Demo stacks, which sign in through Keycloak).
 */
export function csrmUatFixturesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.IDAMBOX_SEED_CSRM !== "true") return false;
  return developmentIdentityEnabled() || (env.IDAMBOX_SEED_CSRM_UAT === "true" && uatSeedAllowed(env));
}

/**
 * Opt-in on top of the LMS development people: exactly IDAMBOX_SEED_LMS=true and IDAMBOX_SEED_LMS_UAT=true, where UAT
 * data is allowed. Test boots set only IDAMBOX_SEED_LMS, so their fixtures are unchanged.
 */
export function lmsUatScenarioEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.IDAMBOX_SEED_LMS === "true" && env.IDAMBOX_SEED_LMS_UAT === "true" && uatSeedAllowed(env);
}

type PlanEntry = { name: string; enabled: boolean; loads: string; skipped: string };

/** What each seed loads with this environment, and why a seed that is off stays off. */
export function describeSeedPlan(env: NodeJS.ProcessEnv = process.env): string[] {
  const on = (key: string) => env[key] === "true";
  const flag = (key: string) => `${key}=${env[key] ?? "(unset)"}`;
  const csrmFixtures = developmentIdentityEnabled() ? "the development identity is on"
    : on("IDAMBOX_SEED_CSRM_UAT") ? (uatSeedAllowed(env) ? "IDAMBOX_SEED_CSRM_UAT=true" : "")
      : "";
  const entries: PlanEntry[] = [
    { name: "core", enabled: on("IDAMBOX_SEED_CORE"), loads: "the IdamBox Applications (IAM, Compliance, Automation, Crypto Manager, LMS and CSRM)", skipped: flag("IDAMBOX_SEED_CORE") },
    { name: "CSRM sample data", enabled: on("IDAMBOX_SEED_CSRM"),
      loads: "the control library, the CSRM capability catalogue (Roles, Functions, FunctionAPIs), Jane Doe (Requestor), Bob Doe (Security Analyst), the Customer portal information system and the Customer records asset",
      skipped: flag("IDAMBOX_SEED_CSRM") },
    { name: "IAM development Identity Source", enabled: env.NODE_ENV === "development" && on("IDAMBOX_SEED_IAM"),
      loads: "the midPoint (dev) Identity Source", skipped: `${flag("IDAMBOX_SEED_IAM")} with NODE_ENV=${env.NODE_ENV ?? "(unset)"}` },
    { name: "CSRM UAT fixtures", enabled: csrmUatFixturesEnabled(env),
      loads: `Riley Chen, Maya Requestor and Sam Analyst, and Jane's and Bob's requests, files, questionnaires, assessments, analyst insights and risk register records, the management metrics records and the request lists (${csrmFixtures})`,
      skipped: !on("IDAMBOX_SEED_CSRM") ? flag("IDAMBOX_SEED_CSRM")
        : on("IDAMBOX_SEED_CSRM_UAT") ? `NODE_ENV=production outside the showcase and Demo stacks (IDAMBOX_STACK=${env.IDAMBOX_STACK ?? "(unset)"})`
          : `${flag("IDAMBOX_SEED_CSRM_UAT")} and the development identity is off` },
    { name: "LMS catalogue and reference data", enabled: on("IDAMBOX_SEED_LMS"),
      loads: "the LMS Application, Roles, Functions and FunctionAPIs, levels, subjects, academic reference data and the knowledge-point catalogue",
      skipped: flag("IDAMBOX_SEED_LMS") },
    { name: "LMS development people", enabled: on("IDAMBOX_SEED_LMS"),
      loads: "lms.student.one, lms.student.two, lms.tutor and lms.tutor.analyst, and LMS Development Class A (English Grade 3) and Class B (Maths Grade 3) for 2026 Term 1",
      skipped: flag("IDAMBOX_SEED_LMS") },
    { name: "LMS UAT scenario", enabled: lmsUatScenarioEnabled(env),
      loads: "a submitted Class A narrative for lms.tutor with its criteria and writing AI settings, a module test and an entrance test, and a Class A announcement and PDF material",
      skipped: !on("IDAMBOX_SEED_LMS") ? flag("IDAMBOX_SEED_LMS")
        : on("IDAMBOX_SEED_LMS_UAT") ? `NODE_ENV=production outside the showcase and Demo stacks (IDAMBOX_STACK=${env.IDAMBOX_STACK ?? "(unset)"})`
          : flag("IDAMBOX_SEED_LMS_UAT") },
  ];
  return entries.map(({ name, enabled, loads, skipped }) => enabled ? `idambox.seed: ${name}: loading ${loads}.` : `idambox.seed: ${name}: skipped (${skipped}).`);
}

export function logSeedPlan(strapi: Core.Strapi, env: NodeJS.ProcessEnv = process.env): void {
  for (const line of describeSeedPlan(env)) strapi.log.info(line);
}
