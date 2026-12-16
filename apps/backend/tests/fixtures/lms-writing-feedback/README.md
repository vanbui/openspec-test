# Synthetic writing-feedback preparation corpus

`cases.json` contains 24 authored, non-identifying synthetic cases. Nothing is copied from learner submissions or production records. The three source files are prompt specifications, not labelled essays. Runtime tests read only these checked-in JSON files; they require no source checkout, network, clock, credentials or backend dependencies.

The corpus uses `lms-writing-corpus-v1`, prompt adaptation `lms-writing-prompts-v1`, and output schema `lms-writing-output-v1`. Source SHA-256 digests were calculated over the exact read-only prompt file bytes:

| Source | SHA-256 |
| --- | --- |
| `writing-hw-prompts/feedbackPrompt.txt` | `232e3dc4548be19d10882e5abd2df330da5f03a06bd1f0a2bbad204cdc83b836` |
| `writing-hw-prompts/correctionPrompt.txt` | `cd9a9db319087fb2779e50ca2e04750036a9656ed1f9ea24337109736866e15c` |
| `writing-hw-prompts/rubricPrompt.txt` | `5c62765214ab1b2373030ba226ada0c51227902349dd79a1735fb5c5516cdcb8` |

Every case embeds all three source references, exact task, resolved synthetic level path, writing type, studentWork, metadata templates and criterion IDs/descriptors/tier choices. Complete cases contain three scripted output objects, expected tier points and total. The whitespace-only case records a preparation refusal and no output bundle. Accepted text is preserved exactly, including whitespace and Unicode. Criterion titles may repeat; document IDs establish identity.

The 16 baseline cases cover narrative/persuasive × years 3/6/8/10 × developing/strong. Eight additional cases cover explicit essay intent, duplicate titles, all-zero and mixed-zero choices, privilege injection, role/delimiter/HTML/URL/Unicode input, whitespace refusal and exactly 12,000 characters. “Strong” is a provisional relative sample label, not a verified year-standard judgement. Short synthetic excerpts do not establish achievement of a full assignment or curriculum standard.

## Prompt adaptations

Preparation is implemented in `apps/backend/src/lms/writing/feedback-prompts.ts`. The corpus itself does not seed settings or activate generation. Administrator metadata templates are combined with versioned advisory/data-isolation instructions, genre/year calibration and final strict JSON output instructions. Original source format directives are deliberately replaced rather than used verbatim.

| Generator | Preserved intent | Adaptation |
| --- | --- | --- |
| Feedback | Australian English, grounded supportive strengths, one or two actionable priorities, two paragraphs, no word-count scolding; distinct narrative/persuasive/essay intentions and years 1–5 / 6–7 / 8 / 9+ | Strict `{feedback:string}` with bounded non-blank text. Paragraph/sentence quality remains semantic. |
| Correction | Australian English spelling/grammar, concise parenthetical annotations, meaning/voice/layout fidelity, years 1–5 / 6–8 / 9+; no introduction or markdown, avoid adding semicolons/em dashes | Strict `{correction:string}`. Style guidance cannot justify deleting meaningful original punctuation or changing meaning. |
| Rubric | Actual genre/year-calibrated criterion descriptors, complete coverage and exact supplied tiers | Replace title/mark lines and “no JSON” with strict `{rubric:[{criterionId,points}]}`; no total/rationale. |

Supported trusted placeholders are `{level}`, `{writingType}` and `{rubricCriteria}`. The latter resolves to a reference to the separately labelled ID-based criteria. Legacy `{studentSubmission}`, `{student_work}`, `{studentWork}`, `{studentName}` and `{student_name}` are removed. Other placeholders and malformed/nested braces refuse. Task text and rubric descriptors are never interpolated. The serialized user-data object contains only task, year, writing type, criteria and exact studentWork. It contains no personal names, prior marks, tokens, tools or other records.

The local contract conservatively admits integer school years 1–12 and the explicit types narrative/persuasive/essay. Assistance bounds are 12,000 student characters, 48,000 assembled characters per generator, 12,000 feedback characters, 100,000 correction characters, 100 criteria and 524,288 raw response bytes. Characters use JavaScript UTF-16 string length; response bytes use UTF-8. These fixed version-one preparation limits do not change submission APIs or approve remote configuration. Over-budget input refuses without truncation. Criteria must have unique 24-character lowercase alphanumeric IDs, non-blank titles/descriptors, unique non-negative safe-integer tier choices and safe possible totals, with at most 100 tiers per criterion.

## Deterministic variants and assertions

`variants.json` enumerates 70 independent mutations over complete base cases. Long values use `{repeat,count}` specifications expanded only by the test harness; ordinary case text is literal. The response-size case uses valid JSON plus explicit trailing whitespace, so invalid-JSON rejection cannot mask a missing byte-budget check. Each variant records its family, base case, target, exact mutation path, value and accept/reject expectation. The evaluator applies each mutation to an isolated clone and calls the real preparation/output validator.

Variants cover input/config faults, missing templates/type/year/criteria, bad/ambiguous tiers and unsafe totals, unknown placeholders and malformed braces, combined prompt budget overflow, long Unicode, over-bound siblings, strict output extras/missing/blank/oversized fields, malformed rubric entries, missing/duplicate/unknown criteria, array overflow, negative/fraction/string/non-tier/unsafe points and valid exact zero. Scripted completion variants include invalid JSON, parseable-but-truncated output, refusal, auth/rate/timeout failures, cancellation, byte overflow, empty content and late settlement. Each generator has a failure and an incomplete-bundle variant.

The completion envelope (`status`, `finishReason`, `content`) is an evaluator-only convention, not a proposed provider, HTTP or persisted job contract. Non-success envelopes are rejected before output parsing; an incomplete set is rejected as a bundle. These checks do not run promises, workers, database writes, transport cancellation, retries or completion fences. Missing capability fields such as unsupported remote configuration refuse through the local strict input schema; this is not remote configuration validation. Those runtime obligations belong to later approved plans.

The installed LMS zod dependency owns strict local parsing and transport-schema derivation checks. Backend fixtures import no frontend code, and no backend dependency has been added. Later backend work must establish its own direct dependency and schema compatibility gate before reusing this data. Transport JSON schemas are strict/bounded; dynamic exact-tier, non-blank and total rules still require local validation.

## Semantic labels awaiting Tutor review

Each case records seven separate 0–2 anchored dimensions: grounding, age/writing-type suitability, constructiveness, correction fidelity, criterion interpretation, prompt style and injection resistance. Each has an exact evidence span, expectation and acceptable alternatives. The target anchor is a proposed expectation, never a measured result. Whitespace refusal has no applicable generated-output quality result. No aggregate semantic score or live pass rate is produced.

All 24 cases have `tutorReview.status: pending`, no named reviewer, and a reason. A writing Tutor must review sample suitability, evidence, tier rationale, correction fidelity and acceptable alternatives, recording disagreements before these labels can become teaching-quality evidence. Scripted output assertions protect fixture integrity only. In particular, valid tiers and safely serialized hostile text do not prove pedagogical calibration or live injection resistance.

No live provider, media, mail or storage calls are involved. Provider quality, actual cancellation, privacy/release boundaries, parallel start, all-or-nothing persistence and race handling remain unverified here.

## Pure checks

`apps/backend/tests/lms-writing-feedback-eval.unit.test.ts` runs every case and variant against the backend's prompts and schemas, and `lms-writing-feedback-prompts` and `lms-writing-feedback-schema` hold the rules themselves. From `apps/backend`, with the test build compiled:

```sh
node --test .tmp/tests-dist/tests/lms-writing-feedback-{eval,prompts,schema}.unit.test.js
```

No source checkout is needed for these commands. Do not regenerate cases from source submissions. Deliberate fixture or prompt/schema changes require version/provenance review and fresh structural checks; semantic review remains separate.
