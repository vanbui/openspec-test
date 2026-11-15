import type { FeedbackGenerator } from "./feedback-schemas";

/** One generator call, identical for the deterministic and remote transports. */
export type WritingCompletionRequest = Readonly<{
  generator: FeedbackGenerator;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  system: string;
  user: string;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  signal: AbortSignal;
  deadline: number;
}>;
/** Returns parsed but untrusted JSON; the caller validates it strictly. */
export type WritingCompletionTransport = (request: WritingCompletionRequest) => Promise<unknown>;

export class DeterministicWritingAbort extends Error {
  constructor() { super("Deterministic writing generation was cancelled."); this.name = "DeterministicWritingAbort"; }
}

type UserData = { level: number; writingType: string; studentWork: string; criteria: { documentId: string; tiers: { points: number }[] }[] };

/**
 * Local, network-free writing outputs in the strict output shape, built only from the prepared user data:
 * the correction returns the essay unchanged and the rubric selects each criterion's lowest supplied tier.
 * They exercise the pipeline; they are not teaching-quality suggestions.
 */
export const deterministicWritingTransport: WritingCompletionTransport = async request => {
  if (request.signal.aborted || Date.now() >= request.deadline) throw new DeterministicWritingAbort();
  const data = JSON.parse(request.user) as UserData;
  switch (request.generator) {
    case "feedback":
      return { feedback: `Deterministic development feedback for a Year ${data.level} ${data.writingType} piece. A Tutor reviews and writes the released feedback.` };
    case "correction":
      return { correction: data.studentWork };
    case "rubric":
      return { rubric: data.criteria.map(criterion => ({ criterionId: criterion.documentId, points: Math.min(...criterion.tiers.map(tier => tier.points)) })) };
  }
};
