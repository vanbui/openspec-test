import type { Core } from "@strapi/strapi";
import { assertFixtureGate, assertLocalConfiguration } from "./gates";
import { fixtureReport, scenarioNames, type FixtureReport, type ScenarioName, type ScenarioReport } from "./report";
import { preflightScenario, executeScenario } from "./scenarios";
import { quietFixtureOperation } from "./local-transports";

const running = new WeakSet<object>();
const blockers = new Set(["FIXTURE_REJECTION_SERVICE_UNAVAILABLE", "FIXTURE_CAMPUS_REQUIRED", "FIXTURE_SEEDED_ACTOR_REQUIRED",
  "FIXTURE_CLASS_OWNERSHIP_REQUIRED", "FIXTURE_ADMIN_REQUIRED", "FIXTURE_ADMIN_PERMISSION_REQUIRED", "FIXTURE_ACTOR_ADMISSION_REFUSED",
  "FIXTURE_LOCAL_FEEDBACK_REQUIRED", "FIXTURE_FEEDBACK_SETTINGS_REQUIRED", "FIXTURE_UNRELATED_JOBS_PRESENT"]);

function failure(scenario: ScenarioName, error: unknown, transitioned: boolean): ScenarioReport {
  const code = error instanceof Error ? error.message : "";
  if (code === "FIXTURE_OWNERSHIP_CONFLICT") return { scenario, status: "conflict", code };
  if (blockers.has(code)) return { scenario, status: "blocked", code };
  return { scenario, status: transitioned ? "partial" : "blocked", code: "FIXTURE_TRANSITION_REQUIRES_REVIEW" };
}

/** Dedicated administration runtime only. Full selection is read/preflighted before the first mutation. */
export async function runFixtures(host: Core.Strapi, options: {
  adminId: number; scenarios: readonly ScenarioName[];
  output?: { read: () => Promise<string | null>; write: (link: string) => Promise<void> };
}): Promise<FixtureReport> {
  assertFixtureGate(); assertLocalConfiguration();
  if (!Number.isSafeInteger(options.adminId) || options.adminId <= 0 || options.scenarios.length === 0
    || new Set(options.scenarios).size !== options.scenarios.length || options.scenarios.some(value => !scenarioNames.includes(value))) {
    throw new Error("FIXTURE_USAGE");
  }
  if (running.has(host)) throw new Error("FIXTURE_ALREADY_RUNNING");
  running.add(host);
  try {
    return await quietFixtureOperation(async () => {
      const prepared = new Map<ScenarioName, Awaited<ReturnType<typeof preflightScenario>>>(), results = new Map<ScenarioName, ScenarioReport>();
      // Raw-output validation/recovery also precedes any scenario writes.
      await options.output?.read();
      for (const scenario of options.scenarios) {
        try { prepared.set(scenario, await preflightScenario(host, scenario, options.adminId)); }
        catch (error) { results.set(scenario, failure(scenario, error, false)); }
      }
      // A conflict aborts the entire selection; a missing capability can coexist with independent safe scenarios.
      if ([...results.values()].some(record => record.status === "conflict")) {
        return fixtureReport(options.scenarios.map(scenario => results.get(scenario)
          ?? { scenario, status: "blocked", code: "FIXTURE_SELECTION_CONFLICT" }));
      }
      for (const scenario of options.scenarios) {
        if (results.has(scenario)) continue;
        try {
          // Repeat namespace proof immediately before writes rather than trust a stale preflight.
          const current = await preflightScenario(host, scenario, options.adminId);
          results.set(scenario, await executeScenario(host, scenario, current, options.output));
        } catch (error) { results.set(scenario, failure(scenario, error, true)); }
      }
      return fixtureReport(options.scenarios.map(scenario => results.get(scenario)!));
    });
  } finally { running.delete(host); }
}
