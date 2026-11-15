/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/recognition-run-store.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { MAX_OMR_BATCH_SHEETS } from "./pdf";
import {
  MAX_RECOGNITION_RUN_PROOF_LENGTH, MAX_REVIEW_FLAG_KEYS_PER_PAGE, REVIEW_FLAG_SEVERITY_BY_CODE, reviewFlagSeverityForCode,
  type RecognitionBatch, type ReviewFlag, type ReviewFlagCode,
} from "./types";

const VERSION = "lms-omr1";
const TTL_MS = 2 * 60 * 60 * 1000;
const CODES = Object.keys(REVIEW_FLAG_SEVERITY_BY_CODE).sort() as ReviewFlagCode[];
const CODE_INDEX = new Map(CODES.map((code, index) => [code, index]));

/**
 * The short-lived review projection the confirm gate checks: page indexes and flag identities only. The PDF,
 * recogniser candidates and Student IDs are never part of it, and nothing is stored before confirm.
 */
export interface RecognitionRun {
  recognitionRunId: string;
  targetDocumentId: string;
  targetFingerprint: string;
  pageCount: number;
  pages: { pageIndex: number; reviewFlags: ReviewFlag[] }[];
}

export function recognitionRunFromBatch(batch: Omit<RecognitionBatch, "recognitionRunProof">): RecognitionRun {
  return { recognitionRunId: batch.recognitionRunId, targetDocumentId: batch.target.documentId, targetFingerprint: batch.targetFingerprint,
    pageCount: batch.pageCount, pages: batch.pages.map(page => ({ pageIndex: page.pageIndex, reviewFlags: page.reviewFlags.map(flag => ({ ...flag })) })) };
}

type Payload = { v: string; r: string; t: string; f: string; n: number; p: { i: number; c: number[][] }[]; e: number };
const bounded = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;

export class RecognitionRunCodec {
  constructor(private readonly secret: string, private readonly clock: () => number = Date.now, private readonly ttlMs = TTL_MS) {
    if (!secret) throw new Error("LMS_OMR_PROOF_SECRET_MISSING");
  }

  private sign(encoded: string): string {
    return createHmac("sha256", this.secret).update(`${VERSION}.${encoded}`).digest("base64url");
  }

  encode(run: RecognitionRun): string {
    const payload: Payload = { v: VERSION, r: run.recognitionRunId, t: run.targetDocumentId, f: run.targetFingerprint, n: run.pageCount, e: this.clock() + this.ttlMs,
      p: run.pages.map(page => ({ i: page.pageIndex, c: page.reviewFlags.map(flag => {
        const index = CODE_INDEX.get(flag.code);
        if (index === undefined) throw new Error("LMS_OMR_PROOF_UNKNOWN_FLAG");
        return flag.question === undefined ? [index] : [index, flag.question];
      }) })) };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const token = `${VERSION}.${encoded}.${this.sign(encoded)}`;
    if (token.length > MAX_RECOGNITION_RUN_PROOF_LENGTH) throw new Error("LMS_OMR_PROOF_TOO_LARGE");
    return token;
  }

  /** Null for anything forged, expired, malformed or out of bounds. */
  decode(token: string): RecognitionRun | null {
    if (typeof token !== "string" || !token || token.length > MAX_RECOGNITION_RUN_PROOF_LENGTH) return null;
    const parts = token.split(".");
    if (parts.length !== 3 || parts[0] !== VERSION || !parts[1] || !parts[2]) return null;
    const expected = Buffer.from(this.sign(parts[1]), "base64url"), actual = Buffer.from(parts[2], "base64url");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    let payload: Partial<Payload>;
    try { payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Partial<Payload>; } catch { return null; }
    if (!payload || payload.v !== VERSION || !bounded(payload.r, 200) || !bounded(payload.t, 200) || !bounded(payload.f, 200)
      || !Number.isInteger(payload.n) || payload.n! < 1 || payload.n! > MAX_OMR_BATCH_SHEETS || typeof payload.e !== "number"
      || payload.e <= this.clock() || !Array.isArray(payload.p) || payload.p.length !== payload.n) return null;
    const seen = new Set<number>();
    const pages: RecognitionRun["pages"] = [];
    for (const page of payload.p) {
      if (!page || !Number.isInteger(page.i) || page.i < 0 || page.i >= payload.n! || seen.has(page.i) || !Array.isArray(page.c)
        || page.c.length > MAX_REVIEW_FLAG_KEYS_PER_PAGE) return null;
      const flags: ReviewFlag[] = [];
      for (const entry of page.c) {
        if (!Array.isArray(entry) || entry.length < 1 || entry.length > 2 || !Number.isInteger(entry[0]) || entry[0] < 0 || entry[0] >= CODES.length
          || (entry.length === 2 && (!Number.isInteger(entry[1]) || entry[1] < 1 || entry[1] > 60))) return null;
        const code = CODES[entry[0]];
        flags.push({ code, severity: reviewFlagSeverityForCode(code), source: "server", message: "A recognition review flag remains unresolved.",
          ...(entry.length === 2 ? { question: entry[1] } : {}) });
      }
      seen.add(page.i);
      pages.push({ pageIndex: page.i, reviewFlags: flags });
    }
    pages.sort((a, b) => a.pageIndex - b.pageIndex);
    return { recognitionRunId: payload.r, targetDocumentId: payload.t, targetFingerprint: payload.f, pageCount: payload.n!, pages };
  }
}

/** The admin session secret every backend instance shares; refuse to sign runs without it. */
export function recognitionRunCodec(host: Core.Strapi): RecognitionRunCodec {
  const secret = host.config.get("admin.auth.secret");
  if (typeof secret !== "string" || !secret) throw Object.assign(new Error("Offline exam import is not configured."), { status: 503 });
  return new RecognitionRunCodec(secret);
}
