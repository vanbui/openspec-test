# LMS accessible alternatives for recordings, homework videos and scanned PDFs

Status: open, not approved; nothing implemented
Operator approval: none requested yet; decision needed before Phase 9 UAT
Raised: 2026-11-13, Phase 6 plan 06-09
Affected workstreams: lms (model and contract are LMS-only; the shared backend would carry the change)

## Problem and existing-contract proof

The Student can open class recordings, homework videos and PDF materials (STU-08). The approved contract carries no accessible alternative for any of them:

- `LmsClassRecording` and `LmsHomeworkVideo` have a title, description, upload date and status, provider id, thumbnail and duration. The playback result adds only `playbackUrl` and `videoDuration`. There are no caption tracks, no transcript and no audio description.
- `LmsMaterial` has a title, description and a private PDF. A scanned PDF has no text layer and there is no field for an equivalent text version.

The source application has the same omission, so this is not a migration regression. It is a gap against the WCAG 2.2 AA target in the engineering rules (1.2.2 captions for prerecorded video, 1.2.3 / 1.2.5 audio description or media alternative, 1.1.1 for image-only documents).

## Current behaviour (no contract change)

- Every video shows: "An accessible version is not available for this video yet. Ask your tutor for an accessible version." The native player is keyboard operable; no alternative is invented.
- A PDF without a text layer shows blocking guidance to ask the tutor, instead of presenting an empty text layer as accessible.
- Automated accessibility checks treat the missing captions as an expected, separately recorded outcome, not as a pass.

## Options for the operator

1. Accept for v1.0 as a documented limitation with the tutor-request route above, and record it in the UAT notes.
2. Additive model change: optional `captions` (WebVTT private file), `transcript` (text) on both video types, and optional `accessibleText` on materials; expose them read-only to enrolled Students and add Tutor upload in the Tutor phase. Needs JDL, content-type, `specification.json` and served-operation updates, hence this record.
3. Use the video provider's own text tracks. Needs a provider API read for tracks and a content-policy allowance for the track host; no model change, but depends on Tutors captioning at the provider.

No option is selected. Until one is approved the application keeps the current behaviour and adds no fields.
