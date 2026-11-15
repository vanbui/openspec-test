/* Ported by intent from the EdBright Portal source (apps/backend/src/api/offline-exam-import/contract.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { describe, it } from "node:test";
import { expect } from "./helpers/expect";

import { parseConfirmBody, sseFrame } from '../src/lms/omr/contract';

const valid = {
  testDocumentId: 'test-1',
  examDate: '2026-09-03',
  targetFingerprint: 'fingerprint-1',
  recognitionRunId: 'run-1',
  recognitionRunProof: 'proof-1',
  sheets: [
    {
      pageIndex: 0,
      studentNumber: '12345678',
      selectedOptionIndices: { '1': [0] },
      idVerified: true,
      include: true,
      acceptedFlagCodes: [],
    },
  ],
};

describe('offline exam import request contract', () => {
  it('rejects trusted fields at the browser boundary', () => {
    expect(parseConfirmBody(valid)).toMatchObject({ testDocumentId: 'test-1', sheets: [{ idVerified: true }] });
    expect(() => parseConfirmBody({ ...valid, score: 100 })).toThrow(/unsupported/);
    expect(() => parseConfirmBody({ ...valid, recognitionRunProof: '' })).toThrow(/recognitionRunProof/);
    expect(() => parseConfirmBody({ ...valid, sheets: [{ ...valid.sheets[0], submissionSource: 'omr' }] })).toThrow(
      /unsupported/,
    );
    expect(() => parseConfirmBody({ ...valid, sheets: [{ ...valid.sheets[0], excludeReason: '' }] })).not.toThrow();
  });

  it('classifies malformed request bodies as client errors', () => {
    expect(() => parseConfirmBody({})).toThrowError(expect.objectContaining({ code: 'request-shape', status: 400 }));
  });

  it('uses an explicit SSE event grammar', () => {
    expect(sseFrame({ type: 'started', pageCount: 1 } as { type: string })).toBe(
      'event: started\ndata: {"type":"started","pageCount":1}\n\n',
    );
  });
});
