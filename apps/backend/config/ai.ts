import type { Core } from "@strapi/strapi";

const config = ({ env }: Core.Config.Shared.ConfigParams) => ({
  provider: env("CSRM_AI_PROVIDER", "deterministic"),
  providerLabel: env("CSRM_AI_PROVIDER_LABEL", "openai-compatible"),
  structuredOutputMode: env.bool("CSRM_AI_STRUCTURED_OUTPUT", true),
  requestTimeoutMs: env.int("CSRM_AI_REQUEST_TIMEOUT_MS", 60000),
  reasoningEffort: env("CSRM_AI_REASONING_EFFORT", ""),
  completionTranscriptDiagnostics: env.bool("CSRM_AI_COMPLETION_TRANSCRIPT_DIAGNOSTICS", false),
  dataClassificationCeiling: env("CSRM_AI_DATA_CLASSIFICATION_CEILING", ""),
  assessmentDraft: {
    baseURL: env("CSRM_AI_ASSESSMENT_BASE_URL"),
    apiKey: env("CSRM_AI_ASSESSMENT_API_KEY", ""),
    model: env("CSRM_AI_ASSESSMENT_MODEL"),
    maxOutputTokens: env.int("CSRM_AI_ASSESSMENT_MAX_OUTPUT_TOKENS", 8000),
  },
  questionnaireGeneration: {
    baseURL: env("CSRM_AI_QUESTIONNAIRE_BASE_URL"),
    apiKey: env("CSRM_AI_QUESTIONNAIRE_API_KEY", ""),
    model: env("CSRM_AI_QUESTIONNAIRE_MODEL"),
    maxOutputTokens: env.int("CSRM_AI_QUESTIONNAIRE_MAX_OUTPUT_TOKENS", 16000),
  },
  docx: {
    provider: env("LMS_AI_DOCX_PROVIDER"),
    model: env("LMS_AI_DOCX_MODEL"),
    temperature: env("LMS_AI_DOCX_TEMPERATURE"),
    requestTimeoutMs: env("LMS_AI_DOCX_TIMEOUT_MS"),
    baseURL: env("LMS_AI_DOCX_BASE_URL"),
    apiKey: env("LMS_AI_DOCX_API_KEY"),
  },
  // LMS offline exam (OMR) recognition: raw values parsed strictly by src/lms/ai/authoring-config.ts (parseOmrConfig).
  omr: {
    provider: env("LMS_AI_OMR_PROVIDER"),
    model: env("LMS_AI_OMR_MODEL"),
    temperature: env("LMS_AI_OMR_TEMPERATURE"),
    requestTimeoutMs: env("LMS_AI_OMR_TIMEOUT_MS"),
    baseURL: env("LMS_AI_OMR_BASE_URL"),
    apiKey: env("LMS_AI_OMR_API_KEY"),
  },
  // LMS writing feedback: raw writing-only values, parsed strictly by src/lms/writing/feedback-config.ts.
  // No CSRM_AI_* value is read as a fallback, and an invalid value makes writing feedback unavailable.
  writingFeedback: {
    provider: env("LMS_AI_WRITING_PROVIDER"),
    baseURL: env("LMS_AI_WRITING_BASE_URL"),
    apiKey: env("LMS_AI_WRITING_API_KEY"),
    contextWindowTokens: env("LMS_AI_WRITING_CONTEXT_WINDOW_TOKENS"),
    requestTimeoutMs: env("LMS_AI_WRITING_REQUEST_TIMEOUT_MS"),
    maxStudentChars: env("LMS_AI_WRITING_MAX_STUDENT_CHARS"),
    maxAssembledPromptChars: env("LMS_AI_WRITING_MAX_ASSEMBLED_PROMPT_CHARS"),
    maxFeedbackChars: env("LMS_AI_WRITING_MAX_FEEDBACK_CHARS"),
    maxCorrectionChars: env("LMS_AI_WRITING_MAX_CORRECTION_CHARS"),
    maxCriteria: env("LMS_AI_WRITING_MAX_CRITERIA"),
    maxResponseBytes: env("LMS_AI_WRITING_MAX_RESPONSE_BYTES"),
    feedback: {
      model: env("LMS_AI_WRITING_FEEDBACK_MODEL"),
      temperature: env("LMS_AI_WRITING_FEEDBACK_TEMPERATURE"),
      maxOutputTokens: env("LMS_AI_WRITING_FEEDBACK_MAX_OUTPUT_TOKENS"),
    },
    correction: {
      model: env("LMS_AI_WRITING_CORRECTION_MODEL"),
      temperature: env("LMS_AI_WRITING_CORRECTION_TEMPERATURE"),
      maxOutputTokens: env("LMS_AI_WRITING_CORRECTION_MAX_OUTPUT_TOKENS"),
    },
    rubric: {
      model: env("LMS_AI_WRITING_RUBRIC_MODEL"),
      temperature: env("LMS_AI_WRITING_RUBRIC_TEMPERATURE"),
      maxOutputTokens: env("LMS_AI_WRITING_RUBRIC_MAX_OUTPUT_TOKENS"),
    },
  },
});

export default config;
