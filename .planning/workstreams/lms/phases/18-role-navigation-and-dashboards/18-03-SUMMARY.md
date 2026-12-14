# 18-03 Summary — Student Results page

**Requirements:** NAV-01 (Results). **Success criterion:** SC1 (results).

## What changed

- `features/work/results-model.ts` (new): `selectResults` lists released writing (`releasedAt` in the past) and own submitted tests, newest first, with no feedback, correction or answer text; `cameBack` takes the last 14 days, up to five.
- `app/(protected)/results/page.tsx` (new): reads the same complete own inventory as To do (one read, request-cached), pages at 25 (`?page=`), says when a source failed and claims no empty state then, and is the uniform 404 for a reader without Student work. Writing opens `/homework/{id}`, tests `/tests/{id}/result`.
- `lib/auth/return-to.ts`, `proxy-refresh.ts`: `/results`, `/students`, `/teaching/tests` (and `/todo`, which was missing) are protected paths with bounded returns; Students keeps only `followUp=1`, never a typed name.
- Route inventory and the Student accessibility matrix gain `/results` (populated, empty, error).
