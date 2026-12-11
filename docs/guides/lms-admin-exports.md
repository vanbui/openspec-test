# LMS administrative exports

Open **Data → Export data**, choose a class and apply it, then choose an export kind and CSV or XLSX. Results also requires the class's academic period. Only an explicit Download action generates a file. A class must have a campus, subject level and academic period; missing references require setup review.

| Kind | Records | Ordering |
| --- | --- | --- |
| Roster | Current class members, with enrolment context where unambiguous | Student name, then student reference |
| Gradebook | Each member and each class writing homework or module test, including work not started | Student name/reference, due instant (missing last), work reference |
| Results | Submitted writing and module-test attempts in the selected class and period | Submission instant, student, work and attempt references |

CSV and XLSX have the same fixed columns, shown under **About this download**. CSV instants use ISO UTC timestamps ending in `Z`. XLSX uses numeric date cells with an explicit UTC format and a UTC note above the headings. Workbook sheets are Roster, Gradebook or Results. Leading spreadsheet formula signs are escaped as literal text; exports do not contain executable formulas or external workbook links.

Each selection permits at most **10,000 data rows**. Gradebook rows multiply members by class work; Results counts submitted attempts. A selection with 10,001 rows is refused in full: choose a smaller class or academic period. An empty selection produces headings only (plus the workbook UTC note). Written text cells must fit the existing 32,767-character spreadsheet cell limit, including any literal escape prefix. Files are never silently truncated.

Exports require an explicit Administrator role, the exact export operation grant and an enabled application. The server rechecks access, references and record scope on each attempt, including retry. A role that also has teaching access gains no additional export fields. Scores, publication instants and feedback appear only when released under the family-facing publication rules. Unreleased work keeps its status but has blank score and feedback fields. Submission bodies, private drafts, corrections, prompts and answer keys are excluded. Treat downloaded student names, identifiers and released results as private centre records: store and share them only in approved locations.

The server commits `DATA_EXPORTED` before sending file bytes. An audit failure produces no file. The event records generation and row count, not proof of browser delivery or a disk save. Files are generated on demand through an authenticated server action and the existing API, with private/no-store responses; there is no public download URL.

The transport is a bounded byte action. The server validates the upstream stream to completion before returning a complete byte array and safe metadata. Files are capped at **25 MiB (26,214,400 bytes)**, including when no content length is supplied. Empty, interrupted, short, length-mismatched or oversized bodies return no file and allow the same-request retry. The browser rechecks metadata and byte length before constructing a Blob and offering the named download. No stream crosses the action boundary.

Backend generation buffers the output, including the workbook. The application server retains chunks and the assembled byte array; action serialization and the browser's byte array and Blob add allocation overhead. The byte cap limits accepted file size, not total process memory or concurrency. Framework, network and proxy queues have separate costs. Production host and deployment-proxy observations must be recorded separately; no measured process-memory ceiling or constant-memory saving is claimed.

If receipt fails, no partial file is offered. **Retry download** retains the same request identity and selection; a server-accepted replay has one audit event and rechecks the current released projection. The pending identity is retained in this browser tab's session storage for recovery. Do not replace it with a new request merely because the response was lost. A refused selection requires review; an expired session requires sign-in.

**Cancel download** stops this page from saving the result, discards any late action result and keeps the same request identity and selection for retry. The browser cannot cancel an in-flight server action's upstream fetch: server-side generation, validation and buffering may continue after Cancel or departure. Cancellation never rolls back generation or its audit event. Leaving the page also abandons receipt. “Download prepared” means the browser was offered a complete file; check the browser's downloads to confirm its handling.
