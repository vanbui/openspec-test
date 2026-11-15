import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { defineJobHandler, type JobHandlerContext, type RegisteredJobHandler } from "../../platform/jobs/registry";
import { parseWritingFeedbackConfig, WRITING_HANDLER_ATTEMPT_MS, type WritingFeedbackConfig } from "./feedback-config";
import { runWritingFeedbackAttempt, type AttemptDependencies, type AttemptObservation } from "./feedback-generation";
import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadParser, type WritingFeedbackPayload } from "./feedback-payload";

/**
 * The lms/writing-feedback job handler (approved runner record). It is defined here and is safe to register, but no
 * startup path registers it yet; request admission and registration arrive with the request plan. Eligibility fails
 * closed: LMS enabled, a valid frozen writing configuration that fits the runner budget, and the advisory guards
 * installed on this instance. Eligibility never calls a provider, reads templates or enqueues.
 */
export type WritingHandlerDependencies = AttemptDependencies & {
  /** Overrides the frozen configuration (tests); otherwise read once from `ai.writingFeedback`. */
  config?: WritingFeedbackConfig;
};

const ADVISORY_GUARD = Symbol.for("idambox.lms.advisory-relation-guard");

/** The advisory relation guard is installed by LMS model registration on this instance. */
export function writingAdvisoryGuardsInstalled(strapi: Core.Strapi): boolean {
  const manager = strapi.db?.entityManager as unknown as Record<string | symbol, unknown> | undefined;
  return manager?.[ADVISORY_GUARD] === true;
}

/** The writing configuration as the handler freezes it; the request path reads the same immutable source. */
export function readWritingFeedbackConfig(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env): WritingFeedbackConfig | null {
  return frozenConfig(strapi, environment);
}

function frozenConfig(strapi: Core.Strapi, environment: Record<string, string | undefined>): WritingFeedbackConfig | null {
  try {
    const raw = (strapi.config.get("ai") as { writingFeedback?: unknown } | undefined)?.writingFeedback;
    const result = parseWritingFeedbackConfig(raw, readJobRunnerConfig(environment));
    return result.status === "available" ? result.config : null;
  } catch {
    return null;
  }
}

/** Sanitized default observation: outcome, failure category and duration only. */
function logObservation(strapi: Core.Strapi) {
  return (observation: AttemptObservation) => {
    strapi.log?.info?.(`lms.writing-feedback attempt outcome=${observation.outcome}${observation.category ? ` category=${observation.category}` : ""} durationMs=${observation.durationMs}`);
  };
}

export function createWritingFeedbackHandler(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: WritingHandlerDependencies = {}): RegisteredJobHandler {
  const config = dependencies.config ?? frozenConfig(strapi, environment);
  return defineJobHandler<WritingFeedbackPayload>({
    ...WRITING_FEEDBACK_JOB,
    attemptMs: WRITING_HANDLER_ATTEMPT_MS,
    schema: writingFeedbackPayloadParser,
    eligible: () => isApplicationEnabled("lms", environment) && config !== null && writingAdvisoryGuardsInstalled(strapi),
    handle: async (payload: WritingFeedbackPayload, context: JobHandlerContext) => {
      const { job, signal, deadline } = context;
      if (!config) throw new Error("LMS_WRITING_FEEDBACK_INELIGIBLE");
      // The database job must be exactly this payload's work, owned by the original requesting actor.
      if (job.application !== WRITING_FEEDBACK_JOB.application || job.type !== WRITING_FEEDBACK_JOB.type
        || job.dedupeKey !== writingFeedbackDedupeKey(payload) || job.userDocumentId !== payload.actorDocumentId
        || typeof job.leaseOwner !== "string" || !job.leaseOwner) throw new Error("LMS_WRITING_FEEDBACK_JOB_MISMATCH");
      const authority = { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner };
      await runWritingFeedbackAttempt(strapi, { authority, payload, config, signal, deadline },
        { observe: logObservation(strapi), ...dependencies });
    },
  });
}
