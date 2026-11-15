/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/recognize.ts and config.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { randomUUID } from "node:crypto";
import type { requestJsonCompletion } from "../../csrm/openai-compatible-client";
import type { OmrConfigResult } from "../ai/authoring-config";
import { recognitionRunFromBatch, type RecognitionRunCodec } from "./run-proof";
import { deriveRecognitionFlags } from "./review-flags";
import { targetSummary } from "./target";
import {
  reviewFlagSeverityForCode, type OfflineExamTarget, type OmrOptionIndex, type RecognitionBatch, type RecognitionPage, type VlmCandidate,
} from "./types";

/** Reads one answer sheet. Only an image-capable provider can implement it; tests inject a fixture. */
export interface SheetRecognizer {
  readonly model: string;
  recognize(pageIndex: number, signal?: AbortSignal): Promise<VlmCandidate>;
}

/** The shared transport recognition would use. Its user prompt is text only (see the availability note below). */
export type OmrTransport = typeof requestJsonCompletion;

export type OmrAvailability =
  | { available: true; recognizer: SheetRecognizer }
  | { available: false; reason: "deterministic" | "settings-unavailable" | "no-image-input" };

/**
 * Decide whether sheets can be recognised. The deterministic provider cannot read images. A configured
 * openai-compatible provider goes through the shared compatible client, whose request carries a text-only user
 * prompt, so it cannot read images either until an image option is added to that client (an operator choice:
 * it means sending Student answer sheets to a provider, T-08-19). Every path therefore answers unavailable,
 * the import page offers manual entry, and no remote call is possible.
 */
export function omrAvailability(settings: OmrConfigResult, recognizer?: SheetRecognizer): OmrAvailability {
  if (settings.status === "unavailable") return { available: false, reason: "settings-unavailable" };
  if (recognizer) return { available: true, recognizer };
  if (settings.config.provider === "deterministic") return { available: false, reason: "deterministic" };
  return { available: false, reason: "no-image-input" };
}

function blankReview(target: OfflineExamTarget): RecognitionPage["review"] {
  return { studentNumber: "", include: true, idVerified: false,
    selectedOptionIndices: Object.fromEntries(target.questions.map(question => [String(question.order), [] as OmrOptionIndex[]])) };
}

async function recognisePage(target: OfflineExamTarget, pageIndex: number, recognizer: SheetRecognizer, signal?: AbortSignal): Promise<RecognitionPage> {
  let vlm: VlmCandidate;
  try { vlm = await recognizer.recognize(pageIndex, signal); }
  catch {
    return { pageIndex, vlm: null, cv: null, review: blankReview(target), reviewFlags: [{ code: "recognition-failed",
      severity: reviewFlagSeverityForCode("recognition-failed"), source: "server", message: "This sheet could not be read. Enter it by hand." }] };
  }
  const review = blankReview(target);
  if (vlm.studentNumber.length === 8 && vlm.studentNumber.every(digit => digit.digit !== null)) {
    review.studentNumber = vlm.studentNumber.map(digit => String(digit.digit)).join("");
  }
  for (const answer of vlm.answers) {
    const question = target.questions.find(row => row.order === answer.question);
    if (!question) continue;
    review.selectedOptionIndices[String(answer.question)] = [...new Set(answer.selectedOptionIndices)]
      .filter(index => index < question.options.length).sort((a, b) => a - b);
  }
  return { pageIndex, vlm, cv: null, review, reviewFlags: deriveRecognitionFlags(vlm, target) };
}

/**
 * Build the review batch for an uploaded PDF and sign its proof. Without a recogniser each page starts blank for
 * manual entry and carries no machine flags; the server still recomputes every confirm flag (review-flags.ts).
 */
export async function buildRecognitionBatch(input: {
  target: OfflineExamTarget; pageCount: number; availability: OmrAvailability; codec: RecognitionRunCodec;
  existingSubmissionCount: number; signal?: AbortSignal;
}): Promise<{ unavailable: boolean; batch: RecognitionBatch }> {
  const { target, pageCount, availability } = input;
  const pages: RecognitionPage[] = [];
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    if (input.signal?.aborted) throw Object.assign(new Error("Recognition was cancelled."), { status: 499 });
    pages.push(availability.available ? await recognisePage(target, pageIndex, availability.recognizer, input.signal)
      : { pageIndex, vlm: null, cv: null, review: blankReview(target), reviewFlags: [] });
  }
  const unsigned = { recognitionRunId: randomUUID(), target: targetSummary(target, input.existingSubmissionCount), pageCount,
    vlmConcurrency: availability.available ? 1 : 0, pages, targetFingerprint: target.fingerprint };
  return { unavailable: !availability.available, batch: { ...unsigned, recognitionRunProof: input.codec.encode(recognitionRunFromBatch(unsigned)) } };
}
